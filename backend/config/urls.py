from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from apps.common.views import stored_media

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
if settings.MEDIA_IN_DATABASE:
    urlpatterns.append(path("media/<path:name>", stored_media))

handler404 = "apps.common.exceptions.not_found"
