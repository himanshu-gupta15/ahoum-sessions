from datetime import timedelta
from urllib.parse import parse_qs, urlparse

import pytest
import responses
from django.core import signing
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from apps.accounts.models import OAuthAccount, User
from apps.accounts.oauth import TRANSACTION_SALT

pytestmark = pytest.mark.django_db
XHR = {"HTTP_X_REQUESTED_WITH": "XMLHttpRequest"}
GOOGLE = {"sub": "g-1", "email": "Asha@Example.com", "email_verified": True, "name": "Asha Rao"}


@pytest.fixture(autouse=True)
def providers(settings):
    settings.OAUTH_PROVIDERS = {
        name: {**conf, "client_id": f"{name}-id", "client_secret": f"{name}-secret"}
        for name, conf in settings.OAUTH_PROVIDERS.items()
    }


def start(client, provider="google", role="user"):
    response = client.get(f"/api/auth/oauth/{provider}/start/", {"role": role})
    assert response.status_code == 200
    return parse_qs(urlparse(response.data["authorization_url"]).query)


def finish(client, state, provider="google"):
    return client.post("/api/auth/oauth/", {"provider": provider, "code": "abc", "state": state})


def mock_google(settings, profile=GOOGLE):
    conf = settings.OAUTH_PROVIDERS["google"]
    responses.post(conf["token_url"], json={"access_token": "provider-token"})
    responses.get(conf["userinfo_url"], json=profile)


@responses.activate
def test_google_login_registers_user_and_issues_working_jwt(client_for, settings):
    mock_google(settings)
    client = client_for()
    query = start(client, role="creator")
    assert query["code_challenge_method"] == ["S256"]
    assert query["redirect_uri"] == [f"{settings.FRONTEND_URL}/auth/callback/google"]

    response = finish(client, query["state"][0])

    assert response.status_code == 200
    assert response.data["created"] is True
    assert response.data["user"]["email"] == "asha@example.com"
    assert response.data["user"]["role"] == "creator"
    assert "refresh" not in response.data
    cookie = response.cookies["refresh_token"]
    assert cookie["httponly"] and cookie["samesite"] == "Lax"
    assert "code_verifier=" in responses.calls[0].request.body
    assert not User.objects.get().has_usable_password()

    client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
    assert client.get("/api/auth/me/").data["name"] == "Asha Rao"


@responses.activate
def test_returning_user_keeps_role_and_is_not_duplicated(client_for, settings, make_user):
    """The role asked for at sign-in must never change an existing account."""
    make_user(email="asha@example.com")
    mock_google(settings)
    for _ in range(2):
        client = client_for()
        response = finish(client, start(client, role="creator")["state"][0])
        assert response.data["created"] is False
        assert response.data["user"]["role"] == "user"
    assert User.objects.count() == OAuthAccount.objects.count() == 1


def test_wrong_state_is_rejected(client_for):
    client = client_for()
    start(client)
    response = finish(client, "forged")
    assert response.status_code == 400
    assert response.data["error"]["code"] == "validation_error"


def test_login_without_transaction_cookie_is_rejected(client_for):
    state = start(client_for())["state"][0]
    assert finish(client_for(), state).status_code == 400


def test_transaction_for_another_provider_is_rejected(client_for, settings):
    settings.OAUTH_PROVIDERS["other"] = settings.OAUTH_PROVIDERS["google"]
    client = client_for()
    state = start(client, "other")["state"][0]
    assert finish(client, state, "google").status_code == 400


def test_expired_transaction_is_rejected(client_for, monkeypatch):
    client = client_for()
    state = start(client)["state"][0]
    monkeypatch.setattr("apps.accounts.oauth.TRANSACTION_MAX_AGE", -1)
    assert signing.loads(client.cookies["oauth_tx"].value, salt=TRANSACTION_SALT)
    assert finish(client, state).status_code == 400


@responses.activate
def test_unverified_google_email_is_rejected(client_for, settings):
    mock_google(settings, {**GOOGLE, "email_verified": False})
    client = client_for()
    assert finish(client, start(client)["state"][0]).status_code == 400
    assert not User.objects.exists()


@responses.activate
def test_provider_refusing_the_code_gives_a_clean_error(client_for, settings):
    responses.post(
        settings.OAUTH_PROVIDERS["google"]["token_url"], json={"error": "invalid_grant"}, status=400
    )
    client = client_for()
    assert finish(client, start(client)["state"][0]).status_code == 400


@responses.activate
def test_provider_outage_gives_502(client_for):
    client = client_for()  # No mocked endpoints: every request raises ConnectionError.
    response = finish(client, start(client)["state"][0])
    assert response.status_code == 502
    assert response.data["error"]["code"] == "upstream_error"


@responses.activate
def test_deactivated_user_cannot_log_in(client_for, settings, make_user):
    make_user(email="asha@example.com", is_active=False)
    mock_google(settings)
    client = client_for()
    assert finish(client, start(client)["state"][0]).status_code == 403


def test_unconfigured_and_unknown_providers(client_for, settings):
    settings.OAUTH_PROVIDERS["google"]["client_id"] = ""
    client = client_for()
    assert client.get("/api/auth/oauth/google/start/").status_code == 503
    assert client.get("/api/auth/oauth/myspace/start/").status_code == 400
    assert client.get("/api/config/").data["oauth_providers"] == []


# --- JWT ---------------------------------------------------------------------


def test_missing_invalid_and_expired_tokens_are_rejected(client_for, user):
    client = client_for()
    assert client.get("/api/auth/me/").status_code == 401
    expired = AccessToken.for_user(user)
    expired.set_exp(lifetime=-timedelta(seconds=1))
    # A refresh token must not work as an access token either.
    for token in ("garbage", expired, RefreshToken.for_user(user)):
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        assert client.get("/api/auth/me/").status_code == 401


def test_refresh_rotates_and_old_token_is_revoked(client_for, user):
    client = client_for()
    old = str(RefreshToken.for_user(user))
    client.cookies["refresh_token"] = old
    response = client.post("/api/auth/token/refresh/", **XHR)
    assert response.status_code == 200 and response.data["access"]
    assert response.cookies["refresh_token"].value != old

    client.cookies["refresh_token"] = old
    assert client.post("/api/auth/token/refresh/", **XHR).status_code == 401


def test_refresh_needs_cookie_and_csrf_header(client_for, user):
    client = client_for()
    assert client.post("/api/auth/token/refresh/", **XHR).status_code == 401
    client.cookies["refresh_token"] = str(RefreshToken.for_user(user))
    assert client.post("/api/auth/token/refresh/").status_code in (401, 403)
    assert client.post("/api/auth/logout/").status_code in (401, 403)


def test_deactivated_user_cannot_refresh(client_for, user):
    client = client_for()
    client.cookies["refresh_token"] = str(RefreshToken.for_user(user))
    user.is_active = False
    user.save()
    assert client.post("/api/auth/token/refresh/", **XHR).status_code == 401


def test_logout_revokes_refresh_token(client_for, user):
    client = client_for()
    token = str(RefreshToken.for_user(user))
    client.cookies["refresh_token"] = token
    assert client.post("/api/auth/logout/", **XHR).status_code == 204
    client.cookies["refresh_token"] = token
    assert client.post("/api/auth/token/refresh/", **XHR).status_code == 401
    assert client.post("/api/auth/logout/", **XHR).status_code == 204


def test_auth_endpoints_are_rate_limited(client_for, monkeypatch):
    from rest_framework.throttling import ScopedRateThrottle

    monkeypatch.setitem(ScopedRateThrottle.THROTTLE_RATES, "auth", "3/min")
    client = client_for()
    codes = [client.get("/api/auth/oauth/google/start/").status_code for _ in range(4)]
    assert codes == [200, 200, 200, 429]
