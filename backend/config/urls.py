from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("apps.common.urls")),
    path("api/", include("apps.accounts.urls")),
    path("api/", include("apps.catalog.urls")),
    path("api/", include("apps.bookings.urls")),
    path("api/", include("apps.payments.urls")),
    # Only active with DEBUG=True (local runs without MinIO).
    *static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT),
]

handler404 = "apps.common.exceptions.not_found"
