from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from apps.accounts.serializers import PublicUserSerializer
from apps.common.images import SafeImageField, delete_file

from .models import Session


def availability(session, booked):
    now = timezone.now()
    if session.ends_at <= now:
        return "ended"
    if session.starts_at <= now:
        return "in_progress"
    if session.status != Session.Status.OPEN:
        return session.status
    return "sold_out" if booked >= session.capacity else "available"


class SessionSerializer(serializers.ModelSerializer):
    """Public representation. Expects a queryset with `booked_count`."""

    creator = PublicUserSerializer(read_only=True)
    category_label = serializers.CharField(source="get_category_display", read_only=True)
    cover_image = SafeImageField(max_side=1600, required=False, allow_null=True)
    seats_left = serializers.SerializerMethodField()
    availability = serializers.SerializerMethodField()

    class Meta:
        model = Session
        fields = [
            "id",
            "title",
            "description",
            "category",
            "category_label",
            "cover_image",
            "price",
            "starts_at",
            "ends_at",
            "duration_minutes",
            "capacity",
            "seats_left",
            "status",
            "availability",
            "creator",
        ]

    def get_seats_left(self, session):
        return max(session.capacity - session.booked_count, 0)

    def get_availability(self, session):
        return availability(session, session.booked_count)


class SessionDetailSerializer(SessionSerializer):
    """Adds the viewer's own active booking, so the page can offer "View booking"."""

    my_booking_id = serializers.SerializerMethodField()

    class Meta(SessionSerializer.Meta):
        fields = [*SessionSerializer.Meta.fields, "my_booking_id"]

    def get_my_booking_id(self, session):
        user = self.context["request"].user
        if not user.is_authenticated:
            return None
        from apps.bookings.models import Booking

        return (
            session.bookings.filter(Booking.holds_seat_q(), user=user)
            .values_list("id", flat=True)
            .first()
        )


class CreatorSessionSerializer(SessionSerializer):
    """What the owner reads and writes."""

    booked_count = serializers.IntegerField(read_only=True)

    class Meta(SessionSerializer.Meta):
        fields = [
            *SessionSerializer.Meta.fields,
            "booked_count",
            "meeting_url",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["ends_at", "created_at", "updated_at"]

    def validate_title(self, value):
        if len(value) < 4:
            raise serializers.ValidationError("Use at least 4 characters.")
        return value

    def validate_description(self, value):
        if len(value) < 20:
            raise serializers.ValidationError("Use at least 20 characters.")
        return value

    def validate_starts_at(self, value):
        unchanged = self.instance and self.instance.starts_at == value
        if not unchanged and value <= timezone.now():
            raise serializers.ValidationError("Choose a time in the future.")
        return value

    def validate_capacity(self, value):
        # The view holds a row lock during updates, so this count cannot race a booking.
        if self.instance:
            booked = self.instance.count_booked()
            if value < booked:
                raise serializers.ValidationError(f"{booked} seats are already booked.")
        return value

    def create(self, validated_data):
        validated_data["cover_image"] = validated_data.get("cover_image") or ""
        return super().create(validated_data)

    def update(self, session, validated_data):
        replaced = None
        if "cover_image" in validated_data:
            replaced = Session(cover_image=session.cover_image.name).cover_image
            validated_data["cover_image"] = validated_data["cover_image"] or ""
        session = super().update(session, validated_data)
        if replaced:
            transaction.on_commit(lambda: delete_file(replaced))
        return session
