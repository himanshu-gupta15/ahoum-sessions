from django.utils import timezone
from rest_framework import serializers

from apps.accounts.models import User
from apps.accounts.serializers import PublicUserSerializer
from apps.catalog.models import Session
from apps.payments.services import checkout_payload

from .models import Booking


def display_status(booking):
    if booking.is_expired:
        return "expired"
    if booking.status == Booking.Status.CONFIRMED and booking.session.ends_at <= timezone.now():
        return "completed"
    return booking.status


class BookedSessionSerializer(serializers.ModelSerializer):
    creator = PublicUserSerializer(read_only=True)
    category_label = serializers.CharField(source="get_category_display", read_only=True)
    cover_image = serializers.SerializerMethodField()
    is_deleted = serializers.SerializerMethodField()

    class Meta:
        model = Session
        fields = [
            "id",
            "title",
            "category",
            "category_label",
            "cover_image",
            "starts_at",
            "ends_at",
            "duration_minutes",
            "creator",
            "is_deleted",
        ]

    def get_cover_image(self, session):
        return session.cover_image.url if session.cover_image else None

    def get_is_deleted(self, session):
        return session.deleted_at is not None


class BookingSerializer(serializers.ModelSerializer):
    session = BookedSessionSerializer(read_only=True)
    status = serializers.SerializerMethodField()
    can_cancel = serializers.BooleanField(read_only=True)
    meeting_url = serializers.SerializerMethodField()
    checkout = serializers.SerializerMethodField()
    payment_status = serializers.SerializerMethodField()

    class Meta:
        model = Booking
        fields = [
            "id",
            "session",
            "status",
            "amount",
            "can_cancel",
            "meeting_url",
            "checkout",
            "payment_status",
            "expires_at",
            "cancelled_at",
            "cancel_reason",
            "created_at",
        ]

    def get_status(self, booking):
        return display_status(booking)

    def get_meeting_url(self, booking):
        confirmed = booking.status == Booking.Status.CONFIRMED
        return booking.session.meeting_url if confirmed else ""

    def get_checkout(self, booking):
        """Data for Razorpay Checkout while the booking still awaits payment."""
        return checkout_payload(booking)

    def get_payment_status(self, booking):
        payment = getattr(booking, "payment", None)
        return payment.status if payment else None


class BookingCreateSerializer(serializers.Serializer):
    session = serializers.IntegerField(min_value=1)


class AttendeeSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "name", "email", "avatar_url"]


class CreatorBookingSerializer(serializers.ModelSerializer):
    """A booking as the session's creator sees it."""

    attendee = AttendeeSerializer(source="user", read_only=True)
    session = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()

    class Meta:
        model = Booking
        fields = [
            "id",
            "attendee",
            "session",
            "status",
            "amount",
            "created_at",
            "cancelled_at",
            "cancel_reason",
        ]

    def get_session(self, booking):
        session = booking.session
        return {"id": session.id, "title": session.title, "starts_at": session.starts_at}

    def get_status(self, booking):
        return display_status(booking)
