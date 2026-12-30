import hashlib
import hmac
import json
from datetime import timedelta

import pytest
import responses
from django.core.management import call_command
from django.utils import timezone

from apps.bookings.models import Booking
from apps.payments.models import Payment

# on_commit hooks send refunds, so these tests need real commits.
pytestmark = pytest.mark.django_db(transaction=True)
API = "https://api.razorpay.com/v1"


@pytest.fixture(autouse=True)
def razorpay(settings):
    settings.RAZORPAY_API_URL = API
    settings.RAZORPAY_KEY_ID = "rzp_test_key"
    settings.RAZORPAY_KEY_SECRET = "secret"
    settings.RAZORPAY_WEBHOOK_SECRET = "hook"
    with responses.RequestsMock(assert_all_requests_are_fired=False) as mock:
        mock.post(f"{API}/orders", json={"id": "order_1"})
        mock.get(f"{API}/payments/pay_1", json={"amount_refunded": 0})
        mock.post(f"{API}/payments/pay_1/refund", json={"id": "rfnd_1"})
        yield mock


def sign(secret, message):
    return hmac.new(secret.encode(), message.encode(), hashlib.sha256).hexdigest()


def book(client, session):
    return client.post("/api/bookings/", {"session": session.id})


def pay(client, booking_id, signature=None):
    return client.post(
        f"/api/bookings/{booking_id}/verify-payment/",
        {
            "razorpay_payment_id": "pay_1",
            "razorpay_signature": signature or sign("secret", "order_1|pay_1"),
        },
    )


def test_paid_booking_flow(client_for, user, make_session, razorpay):
    client, session = client_for(user), make_session(price=250)
    pending = book(client, session)
    assert pending.status_code == 201
    assert (pending.data["status"], pending.data["meeting_url"]) == ("pending", "")
    assert pending.data["checkout"]["amount"] == 25000

    resumed = book(client, session)  # Asking again resumes the same checkout.
    assert (resumed.status_code, resumed.data["id"]) == (200, pending.data["id"])
    assert len(razorpay.calls) == 1

    paid = pay(client, pending.data["id"])
    assert (paid.data["status"], paid.data["payment_status"]) == ("confirmed", "paid")
    assert pay(client, pending.data["id"]).data["status"] == "confirmed"  # Idempotent.


def test_free_sessions_skip_payment(client_for, user, make_session, razorpay):
    assert book(client_for(user), make_session(price=0)).data["status"] == "confirmed"
    assert len(razorpay.calls) == 0


def test_forged_signature_is_rejected(client_for, user, make_session):
    client = client_for(user)
    booking_id = book(client, make_session(price=250)).data["id"]
    assert pay(client, booking_id, "0" * 64).status_code == 400
    assert Booking.objects.get().status == "pending"


def test_cannot_verify_someone_elses_payment(client_for, user, make_user, make_session):
    booking_id = book(client_for(user), make_session(price=250)).data["id"]
    assert pay(client_for(make_user("Ravi")), booking_id).status_code == 404


def test_gateway_outage_releases_the_seat(client_for, user, make_session, razorpay):
    razorpay.replace("POST", f"{API}/orders", status=500)
    response = book(client_for(user), make_session(price=250))
    assert response.status_code == 502
    assert Booking.objects.get().status == "cancelled"


def test_cancelling_a_paid_booking_refunds_it(client_for, user, make_session):
    client = client_for(user)
    booking_id = book(client, make_session(price=250)).data["id"]
    pay(client, booking_id)
    client.patch(f"/api/bookings/{booking_id}/cancel/")
    assert Payment.objects.get().status == "refunded"


def test_failed_refund_is_kept_and_retried(client_for, user, make_session, razorpay):
    client = client_for(user)
    booking_id = book(client, make_session(price=250)).data["id"]
    pay(client, booking_id)
    razorpay.replace("POST", f"{API}/payments/pay_1/refund", status=500)
    assert client.patch(f"/api/bookings/{booking_id}/cancel/").status_code == 200
    assert Payment.objects.get().status == "refund_pending"

    razorpay.replace("POST", f"{API}/payments/pay_1/refund", json={"id": "rfnd_1"})
    call_command("process_refunds")
    assert Payment.objects.get().status == "refunded"


def test_expired_hold_frees_seat_and_late_payment_is_refunded(
    client_for, user, make_user, make_session
):
    session = make_session(price=250, capacity=1)
    client = client_for(user)
    booking_id = book(client, session).data["id"]
    Booking.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
    assert client.get(f"/api/bookings/{booking_id}/").data["status"] == "expired"

    Booking.objects.create(user=make_user("Ravi"), session=session, status="confirmed", amount=250)
    assert pay(client, booking_id).data["status"] == "cancelled"
    assert Payment.objects.get(booking_id=booking_id).status == "refunded"


def test_webhook_confirms_and_checks_signature(client_for, user, make_session):
    book(client_for(user), make_session(price=250))
    entity = {"order_id": "order_1", "id": "pay_1"}
    body = json.dumps({"event": "payment.captured", "payload": {"payment": {"entity": entity}}})

    def deliver(signature):
        return client_for().post(
            "/api/payments/razorpay/webhook/",
            data=body,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=signature,
        )

    assert deliver("bad").status_code == 400
    assert Booking.objects.get().status == "pending"
    assert deliver(sign("hook", body)).status_code == 200
    assert Booking.objects.get().status == "confirmed"
