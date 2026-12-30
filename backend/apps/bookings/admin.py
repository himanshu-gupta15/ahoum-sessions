from django.contrib import admin

from .models import Booking


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = ["id", "user", "session", "status", "amount", "created_at"]
    list_filter = ["status"]
    raw_id_fields = ["user", "session"]
