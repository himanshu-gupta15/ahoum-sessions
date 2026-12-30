from datetime import timedelta
from io import BytesIO

import pytest
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.accounts.models import User
from apps.bookings.models import Booking
from apps.catalog.models import Session


@pytest.fixture(autouse=True)
def isolated_settings(settings, tmp_path):
    """No test touches real storage, credentials or shared rate-limit counters."""
    settings.MEDIA_ROOT = tmp_path
    settings.STORAGES = {
        **settings.STORAGES,
        "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    }
    settings.CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
    settings.RAZORPAY_KEY_ID = settings.RAZORPAY_KEY_SECRET = ""
    cache.clear()


@pytest.fixture
def make_user(db):
    def make(name="Asha", role=User.Role.USER, **extra):
        email = extra.pop("email", f"{name.lower()}@example.com")
        return User.objects.create_user(email, name=name, role=role, **extra)

    return make


@pytest.fixture
def user(make_user):
    return make_user()


@pytest.fixture
def creator(make_user):
    return make_user("Kabir", role=User.Role.CREATOR)


@pytest.fixture
def client_for():
    """An API client that sends a genuine access token, so JWT auth is exercised."""

    def make(user=None):
        client = APIClient()
        if user:
            client.credentials(HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(user)}")
        return client

    return make


@pytest.fixture
def make_session(creator):
    def make(starts_in=timedelta(days=2), **extra):
        fields = {
            "creator": creator,
            "title": "Evening breathwork",
            "description": "A calm hour of guided breathing for beginners.",
            "category": "breathwork",
            "price": 0,
            "starts_at": timezone.now() + starts_in,
            "duration_minutes": 60,
            "capacity": 5,
            "meeting_url": "https://meet.example.com/secret",
            **extra,
        }
        return Session.objects.create(**fields)

    return make


@pytest.fixture
def make_booking():
    def make(user, session, status=Booking.Status.CONFIRMED, **extra):
        return Booking.objects.create(
            user=user, session=session, status=status, amount=session.price, **extra
        )

    return make


@pytest.fixture
def session_payload():
    return {
        "title": "Sunrise yoga",
        "description": "Gentle stretches to begin the day well.",
        "category": "yoga",
        "price": "250.00",
        "starts_at": (timezone.now() + timedelta(days=3)).isoformat(),
        "duration_minutes": 45,
        "capacity": 10,
    }


@pytest.fixture
def image_file():
    def make(fmt="PNG", size=(1200, 800), name="photo.png"):
        buffer = BytesIO()
        Image.new("RGB", size, "teal").save(buffer, format=fmt)
        return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/png")

    return make
