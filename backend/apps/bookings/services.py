"""Booking rules. Anything that takes a seat locks the session row first."""

from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.http import Http404
from django.utils import timezone

from apps.catalog.models import Session
from apps.common.exceptions import Conflict
from apps.payments import services as payments
from apps.payments.razorpay import payments_enabled

from .models import Booking


def create_booking(user, session_id):
    """Book a seat. Returns (booking, created).

    Free sessions (or any session while payments are not configured) confirm at once.
    Otherwise the booking is pending and holds its seat while the user pays; asking
    again during that window returns the same booking so checkout can be resumed.
    """
    with transaction.atomic():
        # The lock serialises bookings per session, so the last seat sells only once.
        session = Session.objects.public().select_for_update().filter(pk=session_id).first()
        if session is None:
            raise Http404

        existing = Booking.objects.filter(
            user=user,
            session=session,
            status__in=[Booking.Status.PENDING, Booking.Status.CONFIRMED],
        ).first()
        if existing and existing.is_expired:
            existing.mark_cancelled("Payment window expired")
            existing = None
        if existing and existing.status == Booking.Status.CONFIRMED:
            raise Conflict("You have already booked this session.", code="already_booked")

        if existing:
            booking, created = existing, False
        else:
            _ensure_bookable(session, user)
            needs_payment = session.price > 0 and payments_enabled()
            booking = Booking.objects.create(
                user=user,
                session=session,
                amount=session.price,
                status=Booking.Status.PENDING if needs_payment else Booking.Status.CONFIRMED,
                expires_at=timezone.now() + timedelta(minutes=settings.PAYMENT_HOLD_MINUTES)
                if needs_payment
                else None,
            )
            created = True

    # Outside the transaction: never hold a lock during a call to the gateway.
    if booking.status == Booking.Status.PENDING:
        try:
            payments.ensure_order(booking)
        except Exception:
            if created:
                booking.mark_cancelled("Payment could not be started")
            raise
    return booking, created


def _ensure_bookable(session, user):
    if session.creator_id == user.id:
        raise Conflict("You cannot book your own session.", code="own_session")
    if session.starts_at <= timezone.now():
        raise Conflict("This session has already started.", code="session_started")
    if session.status != Session.Status.OPEN:
        raise Conflict("This session is not accepting bookings.", code="session_closed")
    if session.count_booked() >= session.capacity:
        raise Conflict("This session is fully booked.", code="sold_out")


@transaction.atomic
def cancel_booking(booking):
    booking = (
        Booking.objects.select_for_update(of=["self"]).select_related("session").get(pk=booking.pk)
    )
    if booking.status == Booking.Status.CANCELLED:
        raise Conflict("This booking is already cancelled.", code="already_cancelled")
    if not booking.can_cancel:
        raise Conflict("This booking can no longer be cancelled.", code="too_late_to_cancel")
    booking.mark_cancelled("Cancelled by attendee")
    payments.request_refund(booking)
    return booking


def cancel_bookings_for_deleted_session(session):
    """Runs inside the deleting transaction. Sessions that already ended keep their history."""
    if session.ends_at <= timezone.now():
        return
    live = Booking.objects.select_for_update().filter(
        session=session, status__in=[Booking.Status.PENDING, Booking.Status.CONFIRMED]
    )
    for booking in live:
        booking.mark_cancelled("Session removed by creator")
        payments.request_refund(booking)
