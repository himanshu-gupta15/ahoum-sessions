from django.contrib import admin

from .models import Payment


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ["order_id", "booking", "status", "amount_paise", "updated_at"]
    list_filter = ["status"]
    raw_id_fields = ["booking"]
