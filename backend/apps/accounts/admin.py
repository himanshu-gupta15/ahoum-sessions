from django.contrib import admin

from .models import OAuthAccount, User


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ["email", "name", "role", "is_active", "created_at"]
    list_filter = ["role", "is_active", "is_staff"]
    search_fields = ["email", "name"]
    exclude = ["password"]
    readonly_fields = ["last_login", "created_at", "updated_at"]


@admin.register(OAuthAccount)
class OAuthAccountAdmin(admin.ModelAdmin):
    list_display = ["user", "provider", "created_at"]
    raw_id_fields = ["user"]
