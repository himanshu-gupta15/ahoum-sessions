import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

pytestmark = pytest.mark.django_db


def test_update_name_and_bio_but_not_role_or_email(client_for, user):
    response = client_for(user).patch(
        "/api/profile/", {"name": "Asha R", "bio": "Hi", "role": "creator", "email": "x@x.com"}
    )
    assert response.status_code == 200
    user.refresh_from_db()
    assert (user.name, user.bio, user.role, user.email) == (
        "Asha R",
        "Hi",
        "user",
        "asha@example.com",
    )


def test_blank_name_is_rejected_with_field_details(client_for, user):
    response = client_for(user).patch("/api/profile/", {"name": ""})
    assert response.status_code == 400
    assert "name" in response.data["error"]["details"]


def test_avatar_upload_is_reencoded_replaced_and_removed(client_for, user, image_file):
    client = client_for(user)
    first = client.patch("/api/profile/", {"avatar": image_file()}, format="multipart")
    assert first.status_code == 200
    user.refresh_from_db()
    old_path = user.avatar.path
    with Image.open(old_path) as stored:
        assert stored.format == "WEBP" and max(stored.size) == 400
    assert "photo" not in user.avatar.name

    second = client.patch("/api/profile/", {"avatar": image_file()}, format="multipart")
    assert second.data["avatar_url"] != first.data["avatar_url"]

    user.provider_avatar_url = "https://example.com/me.png"
    user.save()
    removed = client.patch("/api/profile/", {"avatar": None})
    assert removed.data["avatar_url"] == "https://example.com/me.png"


@pytest.mark.django_db(transaction=True)
def test_replaced_avatar_file_is_deleted(client_for, user, image_file):
    client = client_for(user)
    client.patch("/api/profile/", {"avatar": image_file()}, format="multipart")
    user.refresh_from_db()
    old_name, storage = user.avatar.name, user.avatar.storage
    client.patch("/api/profile/", {"avatar": image_file()}, format="multipart")
    user.refresh_from_db()
    assert not storage.exists(old_name)
    assert storage.exists(user.avatar.name)


@pytest.mark.parametrize(
    "content", [b"<svg onload=alert(1)>", b"\x89PNG\r\n\x1a\ntruncated", b"plain text"]
)
def test_non_images_are_rejected(client_for, user, content):
    upload = SimpleUploadedFile("evil.png", content, content_type="image/png")
    response = client_for(user).patch("/api/profile/", {"avatar": upload}, format="multipart")
    assert response.status_code == 400
    assert "avatar" in response.data["error"]["details"]


def test_oversized_uploads_are_rejected(client_for, user, image_file, settings):
    client = client_for(user)
    settings.MAX_IMAGE_BYTES = 100
    too_heavy = client.patch("/api/profile/", {"avatar": image_file()}, format="multipart")
    settings.MAX_IMAGE_BYTES, settings.MAX_IMAGE_PIXELS = 10**7, 100
    too_large = client.patch("/api/profile/", {"avatar": image_file()}, format="multipart")
    assert too_heavy.status_code == too_large.status_code == 400


def test_become_creator(client_for, user):
    client = client_for(user)
    assert client.get("/api/creator/dashboard/").status_code == 403
    assert client.post("/api/profile/become-creator/").data["role"] == "creator"
    assert client.get("/api/creator/dashboard/").status_code == 200
