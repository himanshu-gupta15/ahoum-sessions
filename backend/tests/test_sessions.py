from datetime import timedelta

import pytest
from django.utils import timezone

from apps.accounts.models import User
from apps.catalog.models import Session

pytestmark = pytest.mark.django_db


def ids(response):
    return [item["id"] for item in response.data["results"]]


# --- Public catalog ----------------------------------------------------------


def test_catalog_is_public_and_hides_draft_past_and_deleted(client_for, make_session):
    visible = make_session()
    closed = make_session(status="closed", starts_in=timedelta(days=3))
    make_session(status="draft")
    make_session(starts_in=-timedelta(days=1))
    make_session(deleted_at=timezone.now())
    response = client_for().get("/api/sessions/")
    assert ids(response) == [visible.id, closed.id]
    assert "meeting_url" not in response.data["results"][0]
    assert "email" not in response.data["results"][0]["creator"]


def test_search_filter_order_and_pagination(client_for, make_session):
    client = client_for()
    yoga = make_session(title="Hatha basics", category="yoga", price=500)
    breath = make_session(price=100)
    assert ids(client.get("/api/sessions/?search=hatha kabir")) == [yoga.id]
    assert ids(client.get("/api/sessions/?category=yoga")) == [yoga.id]
    assert ids(client.get("/api/sessions/?max_price=200")) == [breath.id]
    assert ids(client.get("/api/sessions/?ordering=-price")) == [yoga.id, breath.id]
    page = client.get("/api/sessions/?page_size=1")
    assert page.data["count"] == 2 and len(ids(page)) == 1
    assert client.get("/api/sessions/?category=nope").status_code == 400
    assert client.get("/api/sessions/?page=99").status_code == 404


@pytest.mark.parametrize("ordering", ["", "price"])
def test_pages_do_not_overlap_when_sort_values_are_equal(client_for, make_session, ordering):
    starts_at = timezone.now() + timedelta(days=2)
    expected = [make_session(starts_at=starts_at).id for _ in range(7)]
    client = client_for()
    seen = []
    for page in (1, 2, 3, 4):
        query = {"page_size": 2, "page": page, "ordering": ordering}
        seen += ids(client.get("/api/sessions/", query))
    assert seen == expected


def test_availability_and_seats(client_for, make_session, make_booking, user):
    full = make_session(capacity=1)
    make_booking(user, full)
    make_session(starts_in=timedelta(days=9))
    client = client_for()
    detail = client.get(f"/api/sessions/{full.id}/").data
    assert (detail["availability"], detail["seats_left"]) == ("sold_out", 0)
    assert full.id not in ids(client.get("/api/sessions/?available=true"))


def test_detail_shows_own_booking_only(client_for, make_session, make_booking, user, make_user):
    session = make_session()
    booking = make_booking(user, session)
    url = f"/api/sessions/{session.id}/"
    assert client_for(user).get(url).data["my_booking_id"] == booking.id
    assert client_for(make_user("Ravi")).get(url).data["my_booking_id"] is None
    assert client_for().get(url).data["my_booking_id"] is None


def test_unknown_session_uses_the_error_envelope(client_for):
    response = client_for().get("/api/sessions/999/")
    assert response.status_code == 404
    assert response.data["error"]["code"] == "not_found"


# --- Creator CRUD ------------------------------------------------------------


def test_creator_full_crud(client_for, creator, session_payload):
    client = client_for(creator)
    created = client.post("/api/sessions/", session_payload)
    assert created.status_code == 201
    assert created.data["creator"]["id"] == creator.id
    url = f"/api/sessions/{created.data['id']}/"

    assert client.patch(url, {"title": "Sunset yoga"}).data["title"] == "Sunset yoga"
    assert client.put(url, {**session_payload, "capacity": 3}).data["capacity"] == 3
    assert client.patch(url, {"status": "closed"}).data["availability"] == "closed"

    assert client.delete(url).status_code == 204
    assert client.get(url).status_code == 404
    assert ids(client.get("/api/creator/sessions/")) == []


def test_ends_at_follows_start_and_duration(client_for, creator, make_session):
    session = make_session()
    client_for(creator).patch(f"/api/sessions/{session.id}/", {"duration_minutes": 90})
    session.refresh_from_db()
    assert session.ends_at - session.starts_at == timedelta(minutes=90)


def test_cover_upload_and_removal(client_for, creator, session_payload, image_file):
    client = client_for(creator)
    created = client.post(
        "/api/sessions/", {**session_payload, "cover_image": image_file()}, format="multipart"
    )
    assert created.status_code == 201
    assert created.data["cover_image"].endswith(".webp")
    url = f"/api/sessions/{created.data['id']}/"
    assert client.patch(url, {"title": "Still has it"}).data["cover_image"]
    assert client.patch(url, {"cover_image": None}).data["cover_image"] is None


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("title", "Yo"),
        ("description", "Too short"),
        ("category", "cooking"),
        ("price", "-1"),
        ("duration_minutes", 0),
        ("capacity", 0),
        ("starts_at", "2020-01-01T10:00:00Z"),
        ("meeting_url", "javascript:alert(1)"),
    ],
)
def test_invalid_input_is_reported_per_field(client_for, creator, session_payload, field, value):
    response = client_for(creator).post("/api/sessions/", {**session_payload, field: value})
    assert response.status_code == 400
    assert list(response.data["error"]["details"]) == [field]


def test_capacity_cannot_drop_below_booked_seats(
    client_for, creator, make_session, make_booking, user, make_user
):
    session = make_session()
    make_booking(user, session)
    make_booking(make_user("Ravi"), session)
    url = f"/api/sessions/{session.id}/"
    assert client_for(creator).patch(url, {"capacity": 1}).status_code == 400
    assert client_for(creator).patch(url, {"capacity": 2}).status_code == 200


# --- Roles and ownership -----------------------------------------------------


def test_only_creators_can_create(client_for, user, session_payload):
    assert client_for().post("/api/sessions/", session_payload).status_code == 401
    response = client_for(user).post("/api/sessions/", session_payload)
    assert response.status_code == 403
    assert response.data["error"]["code"] == "creator_required"
    assert not Session.objects.exists()


@pytest.mark.parametrize("path", ["dashboard", "sessions", "bookings"])
def test_creator_area_is_closed_to_users(client_for, user, path):
    assert client_for().get(f"/api/creator/{path}/").status_code == 401
    assert client_for(user).get(f"/api/creator/{path}/").status_code == 403


def test_creator_cannot_touch_another_creators_session(
    client_for, make_user, make_session, session_payload
):
    session = make_session()
    client = client_for(make_user("Rival", role=User.Role.CREATOR))
    url = f"/api/sessions/{session.id}/"
    assert client.patch(url, {"title": "Mine now"}).status_code == 403
    assert client.put(url, session_payload).status_code == 403
    assert client.delete(url).status_code == 403
    assert ids(client.get("/api/creator/sessions/")) == []
    session.refresh_from_db()
    assert session.title == "Evening breathwork" and session.deleted_at is None


def test_creator_field_cannot_be_spoofed(client_for, creator, user, session_payload):
    response = client_for(creator).post("/api/sessions/", {**session_payload, "creator": user.id})
    assert response.data["creator"]["id"] == creator.id


def test_drafts_are_visible_only_to_their_owner(client_for, creator, user, make_session):
    url = f"/api/sessions/{make_session(status='draft').id}/"
    assert client_for(creator).get(url).status_code == 200
    assert client_for(user).get(url).status_code == 404
    assert client_for().get(url).status_code == 404


def test_private_fields_are_readable_only_by_the_owner(
    client_for, creator, make_user, make_session
):
    session = make_session()
    url = f"/api/creator/sessions/{session.id}/"
    assert client_for(creator).get(url).data["meeting_url"] == session.meeting_url
    assert client_for(make_user("Rival", role=User.Role.CREATOR)).get(url).status_code == 404
    assert "meeting_url" not in client_for(creator).get(f"/api/sessions/{session.id}/").data
