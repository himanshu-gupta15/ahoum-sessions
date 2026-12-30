from django.conf import settings
from django.db import connection
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.payments.razorpay import payments_enabled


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
