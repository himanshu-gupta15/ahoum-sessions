from datetime import timedelta

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Count, F, Q
from django.utils import timezone

from apps.common.models import TimeStampedModel


class SessionQuerySet(models.QuerySet):
    def alive(self):
        return self.filter(deleted_at__isnull=True)

    def public(self):
        return self.alive().exclude(status=Session.Status.DRAFT)

    def with_booked_count(self):
        from apps.bookings.models import Booking

        return self.annotate(
            booked_count=Count("bookings", filter=Booking.holds_seat_q(prefix="bookings__"))
        )

    def bookable(self):
        """Requires with_booked_count()."""
        return self.filter(
            status=Session.Status.OPEN,
            starts_at__gt=timezone.now(),
            booked_count__lt=F("capacity"),
        )


class Session(TimeStampedModel):
    class Category(models.TextChoices):
        MEDITATION = "meditation", "Meditation"
        YOGA = "yoga", "Yoga"
        BREATHWORK = "breathwork", "Breathwork"
        SOUND = "sound", "Sound healing"
        ASTROLOGY = "astrology", "Astrology"
        COACHING = "coaching", "Life coaching"

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"  # Only the creator sees it.
        OPEN = "open", "Open for booking"
        CLOSED = "closed", "Closed"  # Listed, but not accepting bookings.

    creator = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="sessions"
    )
    title = models.CharField(max_length=120)
    description = models.TextField(max_length=4000)
    category = models.CharField(max_length=20, choices=Category)
    cover_image = models.FileField(upload_to="covers/", blank=True)
    price = models.DecimalField(
        max_digits=8,
        decimal_places=2,
        validators=[MinValueValidator(0), MaxValueValidator(100_000)],
        help_text="INR per seat; 0 is free.",
    )
    starts_at = models.DateTimeField()
    duration_minutes = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(10), MaxValueValidator(480)]
    )
    # Derived from starts_at + duration on save so that it can be filtered on.
    ends_at = models.DateTimeField(editable=False)
    capacity = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(500)]
    )
    status = models.CharField(max_length=10, choices=Status, default=Status.OPEN)
    meeting_url = models.URLField(blank=True, help_text="Shown only to people who booked.")
    # Soft delete keeps the history of past bookings intact.
    deleted_at = models.DateTimeField(null=True, blank=True, editable=False)

    objects = SessionQuerySet.as_manager()

    class Meta:
        ordering = ["starts_at", "id"]
        indexes = [
            models.Index(
                fields=["starts_at"], condition=Q(deleted_at__isnull=True), name="session_upcoming"
            ),
            models.Index(fields=["category", "starts_at"], name="session_category_start"),
            models.Index(fields=["creator", "starts_at"], name="session_creator_start"),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(price__gte=0), name="session_price_not_negative"),
            models.CheckConstraint(condition=Q(capacity__gte=1), name="session_capacity_positive"),
            models.CheckConstraint(
                condition=Q(ends_at__gt=F("starts_at")), name="session_ends_after_start"
            ),
        ]

    def __str__(self):
        return self.title

    def save(self, *args, **kwargs):
        self.ends_at = self.starts_at + timedelta(minutes=self.duration_minutes)
        super().save(*args, **kwargs)

    def count_booked(self):
        """Seats currently held. Exact only while this row is locked."""
        from apps.bookings.models import Booking

        return self.bookings.filter(Booking.holds_seat_q()).count()
