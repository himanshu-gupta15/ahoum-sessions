from django.conf import settings
from rest_framework import exceptions, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.settings import api_settings as jwt_settings
from rest_framework_simplejwt.tokens import RefreshToken

from apps.common.permissions import HasRequestedWithHeader

from . import oauth
from .models import User
from .serializers import OAuthLoginSerializer, OAuthStartSerializer, ProfileSerializer

REFRESH_COOKIE = "refresh_token"
OAUTH_COOKIE = "oauth_tx"
COOKIE_PATH = "/api/auth/"


def _set_cookie(response, name, value, max_age):
    response.set_cookie(
        name,
        value,
        max_age=max_age,
        path=COOKIE_PATH,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="Lax",
    )


def _set_refresh_cookie(response, token):
    max_age = int(jwt_settings.REFRESH_TOKEN_LIFETIME.total_seconds())
    _set_cookie(response, REFRESH_COOKIE, token, max_age)


class OAuthStartView(APIView):
    """GET: return the provider's authorization URL and store the signed transaction."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def get(self, request, provider):
        params = OAuthStartSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        url, tx = oauth.begin(provider, params.validated_data["role"])
        response = Response({"authorization_url": url})
        _set_cookie(response, OAUTH_COOKIE, tx, oauth.TRANSACTION_MAX_AGE)
        return response


class OAuthLoginView(APIView):
    """POST: exchange the provider's code for our own JWT pair."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        data = OAuthLoginSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        identity, role = oauth.complete(
            data.validated_data["provider"],
            code=data.validated_data["code"],
            state=data.validated_data["state"],
            signed_tx=request.COOKIES.get(OAUTH_COOKIE),
        )
        user, created = oauth.get_or_create_user(identity, role)
        if not user.is_active:
            raise exceptions.PermissionDenied("This account has been deactivated.")

        refresh = RefreshToken.for_user(user)
        response = Response(
            {
                "access": str(refresh.access_token),
                "user": ProfileSerializer(user).data,
                "created": created,
            }
        )
        _set_refresh_cookie(response, str(refresh))
        response.delete_cookie(OAUTH_COOKIE, path=COOKIE_PATH, samesite="Lax")
        return response


class TokenRefreshView(APIView):
    """POST: rotate the refresh cookie and return a new access token."""

    authentication_classes = []
    permission_classes = [HasRequestedWithHeader]
    throttle_scope = "token_refresh"

    def post(self, request):
        token = request.COOKIES.get(REFRESH_COOKIE)
        if not token:
            raise exceptions.NotAuthenticated("You are not signed in.")
        serializer = TokenRefreshSerializer(data={"refresh": token})
        try:
            serializer.is_valid(raise_exception=True)
        except (TokenError, User.DoesNotExist, exceptions.AuthenticationFailed):
            raise exceptions.AuthenticationFailed("Your session has expired.") from None
        response = Response({"access": serializer.validated_data["access"]})
        _set_refresh_cookie(response, serializer.validated_data["refresh"])
        return response

    def get_authenticate_header(self, request):
        return "Bearer"  # Makes DRF answer 401 rather than 403.


class LogoutView(APIView):
    """POST: revoke the refresh token and clear its cookie."""

    authentication_classes = []
    permission_classes = [HasRequestedWithHeader]

    def post(self, request):
        try:
            RefreshToken(request.COOKIES.get(REFRESH_COOKIE, "")).blacklist()
        except TokenError:
            pass  # Already expired or revoked: signing out is still a success.
        response = Response(status=status.HTTP_204_NO_CONTENT)
        response.delete_cookie(REFRESH_COOKIE, path=COOKIE_PATH, samesite="Lax")
        return response


class ProfileView(APIView):
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_throttles(self):
        self.throttle_scope = "profile_write" if self.request.method == "PATCH" else None
        return super().get_throttles()

    def get(self, request):
        return Response(ProfileSerializer(request.user).data)

    def patch(self, request):
        serializer = ProfileSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class MeView(APIView):
    def get(self, request):
        return Response(ProfileSerializer(request.user).data)


class BecomeCreatorView(APIView):
    """POST: upgrade the signed-in user to the creator role (idempotent)."""

    throttle_scope = "profile_write"

    def post(self, request):
        user = request.user
        if not user.is_creator:
            user.role = User.Role.CREATOR
            user.save(update_fields=["role", "updated_at"])
        return Response(ProfileSerializer(user).data)
