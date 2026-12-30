from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from django.db import IntegrityError, connection, transaction

from apps.accounts.models import User
from apps.bookings.models import Booking

pytestmark = pytest.mark.django_db


def book(client, session):
    return client.post("/api/bookings/", {"session": session.id})


def test_booking_confirms_and_reveals_meeting_link(client_for, user, make_session):
    session = make_session(price=300)
    response = book(client_for(user), session)
    assert response.status_code == 201
    assert response.data["status"] == "confirmed"
    assert response.data["amount"] == "300.00"
    assert response.data["meeting_url"] == "https://meet.example.com/secret"


def test_booking_requires_login(client_for, make_session):
    assert book(client_for(), make_session()).status_code == 401


def test_duplicate_booking_is_refused(client_for, user, make_session):
    client, session = client_for(user), make_session()
    book(client, session)
    response = book(client, session)
    assert response.status_code == 409
    assert response.data["error"]["code"] == "already_booked"
    assert Booking.objects.count() == 1


def test_database_itself_refuses_duplicates(user, make_session, make_booking):
    session = make_session()
    make_booking(user, session)
    with pytest.raises(IntegrityError), transaction.atomic():
        make_booking(user, session)


@pytest.mark.parametrize(
    ("fields", "status", "code"),
    [
        ({"status": "closed"}, 409, "session_closed"),
        ({"status": "draft"}, 404, "not_found"),
        ({"starts_in": -timedelta(minutes=5)}, 409, "session_started"),
    ],
)
def test_unavailable_sessions_cannot_be_booked(
    client_for, user, make_session, fields, status, code
):
    response = book(client_for(user), make_session(**fields))
    assert (response.status_code, response.data["error"]["code"]) == (status, code)


def test_sold_out_until_someone_cancels(client_for, user, make_user, make_session):
    session = make_session(capacity=1)
    first, second = client_for(user), client_for(make_user("Ravi"))
    booking_id = book(first, session).data["id"]
    assert book(second, session).data["error"]["code"] == "sold_out"
    first.patch(f"/api/bookings/{booking_id}/cancel/")
    assert book(second, session).status_code == 201


def test_creator_can_book_others_but_not_own_session(client_for, creator, make_user, make_session):
    session = make_session()
    assert book(client_for(creator), session).data["error"]["code"] == "own_session"
    other = make_user("Mira", role=User.Role.CREATOR)
    assert book(client_for(other), session).status_code == 201


def test_invalid_booking_input(client_for, user):
    client = client_for(user)
    assert client.post("/api/bookings/", {}).status_code == 400
    assert client.post("/api/bookings/", {"session": "abc"}).status_code == 400
    assert client.post("/api/bookings/", {"session": 12345}).status_code == 404


def test_cancel_rules(client_for, user, make_session, make_booking):
    client = client_for(user)
    session = make_session()
    booking = make_booking(user, session)
    url = f"/api/bookings/{booking.id}/cancel/"
    cancelled = client.patch(url)
    assert cancelled.data["status"] == "cancelled" and cancelled.data["meeting_url"] == ""
    assert client.patch(url).data["error"]["code"] == "already_cancelled"
    assert book(client, session).status_code == 201  # Can book again.

    started = make_booking(user, make_session(starts_in=-timedelta(minutes=5)))
    response = client.patch(f"/api/bookings/{started.id}/cancel/")
    assert response.data["error"]["code"] == "too_late_to_cancel"


def test_bookings_are_private(client_for, user, make_user, make_session, make_booking):
    booking = make_booking(user, make_session())
    stranger = client_for(make_user("Ravi"))
    assert stranger.get("/api/bookings/").data["count"] == 0
    assert stranger.get(f"/api/bookings/{booking.id}/").status_code == 404
    assert stranger.patch(f"/api/bookings/{booking.id}/cancel/").status_code == 404
    booking.refresh_from_db()
    assert booking.status == "confirmed"


def test_active_and_past_scopes(client_for, user, make_session, make_booking):
    active = make_booking(user, make_session())
    done = make_booking(user, make_session(starts_in=-timedelta(days=1)))
    cancelled = make_booking(user, make_session(), status="cancelled")
    client = client_for(user)

    def scope(name):
        results = client.get(f"/api/bookings/?scope={name}").data["results"]
        return {item["id"]: item["status"] for item in results}

    assert scope("active") == {active.id: "confirmed"}
    assert scope("past") == {done.id: "completed", cancelled.id: "cancelled"}


def test_creator_overview_covers_only_own_sessions(
    client_for, creator, user, make_user, make_session, make_booking
):
    make_booking(user, make_session())
    make_booking(user, make_session(starts_in=-timedelta(days=1)))
    rival = make_user("Rival", role=User.Role.CREATOR)
    make_booking(user, make_session(creator=rival))

    client = client_for(creator)
    stats = client.get("/api/creator/dashboard/").data
    assert (stats["total_sessions"], stats["total_bookings"], stats["upcoming_bookings"]) == (
        2,
        2,
        1,
    )
    listed = client.get("/api/creator/bookings/").data
    assert listed["count"] == 2
    assert listed["results"][0]["attendee"]["email"] == user.email


def test_deleting_a_session_cancels_upcoming_bookings_and_keeps_history(
    client_for, creator, user, make_session, make_booking
):
    upcoming, past = make_session(), make_session(starts_in=-timedelta(days=1))
    make_booking(user, upcoming)
    make_booking(user, past)
    for session in (upcoming, past):
        assert client_for(creator).delete(f"/api/sessions/{session.id}/").status_code == 204
    results = client_for(user).get("/api/bookings/").data["results"]
    assert {b["session"]["id"]: b["status"] for b in results} == {
        upcoming.id: "cancelled",
        past.id: "completed",
    }


def _race(clients, session):
    def attempt(client):
        try:
            return book(client, session).status_code
        finally:
            connection.close()

    with ThreadPoolExecutor(len(clients)) as pool:
        return sorted(pool.map(attempt, clients))


@pytest.mark.django_db(transaction=True)
def test_last_seat_is_sold_only_once(client_for, make_user, make_session):
    session = make_session(capacity=1)
    clients = [client_for(make_user(f"Racer{n}")) for n in range(6)]
    assert _race(clients, session) == [201] + [409] * 5


@pytest.mark.django_db(transaction=True)
def test_double_click_creates_one_booking(client_for, user, make_session):
    session = make_session()
    assert _race([client_for(user) for _ in range(4)], session) == [201, 409, 409, 409]
