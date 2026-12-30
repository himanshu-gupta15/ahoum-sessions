from django.db import models

from apps.common.models import TimeStampedModel


class Payment(TimeStampedModel):
    """A Razorpay order for one booking."""

    class Status(models.TextChoices):
        CREATED = "created", "Awaiting payment"
        PAID = "paid", "Paid"
        REFUND_PENDING = "refund_pending", "Refund in progress"
        REFUNDED = "refunded", "Refunded"

    booking = models.OneToOneField(
        "bookings.Booking", on_delete=models.PROTECT, related_name="payment"
    )
    order_id = models.CharField(max_length=64, unique=True)
    payment_id = models.CharField(max_length=64, blank=True)
    amount_paise = models.PositiveIntegerField()
    status = models.CharField(max_length=20, choices=Status, default=Status.CREATED)

    class Meta:
        indexes = [models.Index(fields=["status"], name="payment_status")]

    def __str__(self):
        return f"{self.order_id} ({self.status})"
