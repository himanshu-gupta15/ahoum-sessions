"""OAuth 2.0 authorization-code flow (with PKCE) for Google sign-in.

1. `begin()` builds the provider URL and a signed transaction holding `state`,
   the PKCE verifier and the requested role. The view keeps it in an HttpOnly cookie.
2. The provider redirects the browser to the SPA callback with `code` and `state`.
3. `complete()` checks `state` against the cookie, exchanges the code
   server-to-server and returns a verified identity.
"""

import base64
import hashlib
import logging
import secrets
from dataclasses import dataclass
from urllib.parse import urlencode

import requests
from django.conf import settings
from django.core import signing
from django.db import transaction
from rest_framework.exceptions import APIException, ValidationError

from apps.common.exceptions import UpstreamError

from .models import OAuthAccount, User

logger = logging.getLogger(__name__)

TRANSACTION_SALT = "oauth-transaction"
TRANSACTION_MAX_AGE = 600
HTTP_TIMEOUT = 10


class ProviderNotConfigured(APIException):
    status_code = 503
    default_detail = "This sign-in provider is not configured."
    default_code = "provider_not_configured"


@dataclass(frozen=True)
class Identity:
    provider: str
    uid: str
    email: str
    name: str
    avatar_url: str


def _provider(name):
    config = settings.OAUTH_PROVIDERS.get(name)
    if config is None:
        raise ValidationError({"provider": ["Unknown sign-in provider."]})
    if not (config["client_id"] and config["client_secret"]):
        raise ProviderNotConfigured()
    return config


def _redirect_uri(name):
    return f"{settings.FRONTEND_URL}/auth/callback/{name}"


def begin(name, role):
    config = _provider(name)
    state = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(64)
    digest = hashlib.sha256(verifier.encode()).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode()
    params = {
        "client_id": config["client_id"],
        "redirect_uri": _redirect_uri(name),
        "response_type": "code",
        "scope": config["scope"],
        "state": state,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        "prompt": "select_account",
    }
    tx = signing.dumps(
        {"provider": name, "state": state, "verifier": verifier, "role": role},
        salt=TRANSACTION_SALT,
    )
    return f"{config['authorize_url']}?{urlencode(params)}", tx


def complete(name, code, state, signed_tx):
    """Return (Identity, requested_role) or raise an API error."""
    config = _provider(name)
    try:
        tx = signing.loads(signed_tx or "", salt=TRANSACTION_SALT, max_age=TRANSACTION_MAX_AGE)
    except signing.BadSignature:
        raise ValidationError({"state": ["Your sign-in expired. Please try again."]}) from None
    if tx["provider"] != name or not secrets.compare_digest(tx["state"].encode(), state.encode()):
        raise ValidationError({"state": ["Sign-in could not be verified. Please try again."]})

    token = _exchange_code(name, config, code, tx["verifier"])
    return _google_identity(config, token), tx["role"]


def _request(method, url, **kwargs):
    try:
        response = requests.request(method, url, timeout=HTTP_TIMEOUT, **kwargs)
        return response.status_code, response.json()
    except (requests.RequestException, ValueError) as exc:
        logger.warning("OAuth request to %s failed: %s", url, type(exc).__name__)
        raise UpstreamError("The sign-in provider is not responding. Please try again.") from exc


def _exchange_code(name, config, code, verifier):
    status, body = _request(
        "POST",
        config["token_url"],
        headers={"Accept": "application/json"},
        data={
            "client_id": config["client_id"],
            "client_secret": config["client_secret"],
            "code": code,
            "code_verifier": verifier,
            "grant_type": "authorization_code",
            "redirect_uri": _redirect_uri(name),
        },
    )
    if status != 200 or not body.get("access_token"):
        logger.warning("%s rejected the code exchange: %s", name, body.get("error"))
        raise ValidationError({"code": ["The provider rejected this sign-in. Please try again."]})
    return body["access_token"]


def _get(url, token):
    status, body = _request(
        "GET", url, headers={"Authorization": f"Bearer {token}", "Accept": "application/json"}
    )
    if status != 200:
        raise UpstreamError("Could not read your profile from the sign-in provider.")
    return body


def _google_identity(config, token):
    profile = _get(config["userinfo_url"], token)
    if not profile.get("email") or profile.get("email_verified") not in (True, "true"):
        raise ValidationError({"email": ["Your Google email address is not verified."]})
    return Identity(
        provider="google",
        uid=str(profile["sub"]),
        email=profile["email"].lower(),
        name=profile.get("name") or profile["email"].split("@")[0],
        avatar_url=profile.get("picture") or "",
    )


@transaction.atomic
def get_or_create_user(identity, role):
    """Find the user for an identity, linking by verified email, or register them.

    `role` only applies to brand-new accounts; it never changes an existing one.
    """
    account = (
        OAuthAccount.objects.select_related("user")
        .filter(provider=identity.provider, provider_uid=identity.uid)
        .first()
    )
    if account:
        return account.user, False

    user, created = User.objects.get_or_create(
        email=identity.email,
        defaults={
            "name": identity.name[:120],
            "provider_avatar_url": identity.avatar_url[:500],
            "role": role,
        },
    )
    if created:
        user.set_unusable_password()
        user.save(update_fields=["password"])
    OAuthAccount.objects.get_or_create(
        provider=identity.provider, provider_uid=identity.uid, defaults={"user": user}
    )
    return user, created
