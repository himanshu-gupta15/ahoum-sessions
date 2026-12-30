import logging

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from . import razorpay
from .models import Payment

logger = logging.getLogger(__name__)


def ensure_order(booking):
    """Return the booking's payment, creating a Razorpay order the first time."""
    payment = Payment.objects.filter(booking=booking).first()
    if payment:
        return payment
    amount_paise = int(booking.amount * 100)
    order = razorpay.create_order(amount_paise, receipt=f"booking-{booking.pk}")
    payment, _ = Payment.objects.get_or_create(
        booking=booking, defaults={"order_id": order["id"], "amount_paise": amount_paise}
    )
    return payment


def checkout_payload(booking):
    payment = getattr(booking, "payment", None)
    awaiting = booking.status == booking.Status.PENDING and not booking.is_expired
    if not (payment and awaiting):
        return None
    return {
        "key_id": settings.RAZORPAY_KEY_ID,
        "order_id": payment.order_id,
        "amount": payment.amount_paise,
        "currency": "INR",
    }


@transaction.atomic
def record_payment(order_id, payment_id):
    """Apply a verified payment. Safe to call twice (browser callback and webhook).

    If the seat is no longer available the money is refunded instead.
    """
    from apps.bookings.models import Booking
    from apps.catalog.models import Session

    payment = Payment.objects.select_related("booking").get(order_id=order_id)
    # Same lock order as create_booking: session, then booking.
    session = Session.objects.select_for_update().get(pk=payment.booking.session_id)
    booking = Booking.objects.select_for_update().get(pk=payment.booking_id)
    payment = Payment.objects.select_for_update().get(pk=payment.pk)
    if payment.status != Payment.Status.CREATED:
        return booking

    payment.payment_id = payment_id
    payment.status = Payment.Status.PAID
    payment.save(update_fields=["payment_id", "status", "updated_at"])

    has_seat = not booking.is_expired or session.count_booked() < session.capacity
    if booking.status == Booking.Status.PENDING and session.starts_at > timezone.now() and has_seat:
        booking.status = Booking.Status.CONFIRMED
        booking.expires_at = None
        booking.save(update_fields=["status", "expires_at", "updated_at"])
    else:
        if booking.status == Booking.Status.PENDING:
            booking.mark_cancelled("Paid after the seat was released")
        request_refund(booking)
    return booking


def request_refund(booking):
    """Flag a paid booking for refund, then send it once the transaction commits."""
    updated = Payment.objects.filter(booking=booking, status=Payment.Status.PAID).update(
        status=Payment.Status.REFUND_PENDING, updated_at=timezone.now()
    )
    if updated:
        payment = Payment.objects.get(booking=booking)
        transaction.on_commit(lambda: process_refund(payment.pk))


def process_refund(payment_pk):
    """Send one refund. Failures stay `refund_pending` for `manage.py process_refunds`."""
    with transaction.atomic():
        # The row lock stops two workers from refunding the same payment.
        payment = Payment.objects.select_for_update().get(pk=payment_pk)
        if payment.status != Payment.Status.REFUND_PENDING:
            return True
        try:
            remote = razorpay.get_payment(payment.payment_id)
            if remote.get("amount_refunded", 0) < payment.amount_paise:
                razorpay.refund_payment(payment.payment_id, payment.amount_paise)
        except Exception:
            logger.exception("Refund for %s failed; it will be retried", payment.order_id)
            return False
        payment.status = Payment.Status.REFUNDED
        payment.save(update_fields=["status", "updated_at"])
        return True
