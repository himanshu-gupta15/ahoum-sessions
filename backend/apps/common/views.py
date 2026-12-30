from django.conf import settings
from django.db import connection
from django.http import Http404, HttpResponse
from django.views.decorators.http import require_safe
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.payments.razorpay import payments_enabled

from .models import StoredFile


class HealthView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        return Response({"status": "ok"})


class ConfigView(APIView):
    """Tells the frontend which optional integrations are configured."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return Response(
            {
                "oauth_providers": [
                    name
                    for name, conf in settings.OAUTH_PROVIDERS.items()
                    if conf["client_id"] and conf["client_secret"]
                ],
                "payments_enabled": payments_enabled(),
            }
        )


@require_safe
def stored_media(request, name):
    """Serve an image saved by DatabaseMediaStorage. Names are random and never reused."""
    stored = StoredFile.objects.filter(name=name).first()
    if stored is None:
        raise Http404
    return HttpResponse(
        bytes(stored.content),
        content_type="image/webp",
        headers={
            "Cache-Control": "public, max-age=31536000, immutable",
            "Content-Security-Policy": "default-src 'none'; sandbox",
        },
    )
