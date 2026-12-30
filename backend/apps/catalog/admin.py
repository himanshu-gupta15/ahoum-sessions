from django.contrib import admin

from .models import Session


@admin.register(Session)
class SessionAdmin(admin.ModelAdmin):
    list_display = ["title", "creator", "category", "starts_at", "status", "price"]
    list_filter = ["category", "status"]
    search_fields = ["title", "creator__email"]
    raw_id_fields = ["creator"]
