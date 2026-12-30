from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone

from apps.common.models import TimeStampedModel


class Booking(TimeStampedModel):
    class Status(models.TextChoices):
        PENDING = "pending", "Awaiting payment"
        CONFIRMED = "confirmed", "Confirmed"
        CANCELLED = "cancelled", "Cancelled"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="bookings"
    )
    session = models.ForeignKey(
        "catalog.Session", on_delete=models.PROTECT, related_name="bookings"
    )
    status = models.CharField(max_length=10, choices=Status)
    # Price at booking time, so later edits to the session do not rewrite history.
    amount = models.DecimalField(max_digits=8, decimal_places=2)
    # A pending booking stops holding its seat after this moment.
    expires_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancel_reason = models.CharField(max_length=120, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["session", "status"], name="booking_session_status")]
        constraints = [
            # One live booking per person per session; cancelled ones may repeat.
            models.UniqueConstraint(
                fields=["user", "session"],
                condition=Q(status__in=["pending", "confirmed"]),
                name="uniq_live_booking_per_user_session",
            ),
            models.CheckConstraint(
                condition=~Q(status="pending") | Q(expires_at__isnull=False),
                name="pending_booking_expires",
            ),
        ]

    def __str__(self):
        return f"{self.user} → {self.session} ({self.status})"

    @staticmethod
    def holds_seat_q(prefix=""):
        """Bookings that occupy a seat: confirmed, or pending and not yet expired."""
        return Q(**{f"{prefix}status": Booking.Status.CONFIRMED}) | Q(
            **{f"{prefix}status": Booking.Status.PENDING, f"{prefix}expires_at__gt": timezone.now()}
        )

    @property
    def is_expired(self):
        return self.status == self.Status.PENDING and self.expires_at <= timezone.now()

    @property
    def can_cancel(self):
        return (
            self.status != self.Status.CANCELLED
            and not self.is_expired
            and self.session.starts_at > timezone.now()
        )

    def mark_cancelled(self, reason):
        self.status = self.Status.CANCELLED
        self.cancelled_at = timezone.now()
        self.cancel_reason = reason
        self.save(update_fields=["status", "cancelled_at", "cancel_reason", "updated_at"])
