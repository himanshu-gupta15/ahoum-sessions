from django.core.management.base import BaseCommand

from apps.payments.models import Payment
from apps.payments.services import process_refund


class Command(BaseCommand):
    help = "Retry refunds that could not be sent earlier. Safe to run on a schedule."

    def handle(self, *args, **options):
        pending = Payment.objects.filter(status=Payment.Status.REFUND_PENDING)
        results = [process_refund(pk) for pk in pending.values_list("pk", flat=True)]
        self.stdout.write(f"{sum(results)} refunded, {len(results) - sum(results)} still pending.")
