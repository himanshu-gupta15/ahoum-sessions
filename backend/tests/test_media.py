import pytest
from django.urls import path

from apps.catalog.models import Session
from apps.common.models import StoredFile
from apps.common.views import stored_media
from config.urls import urlpatterns as app_urls

urlpatterns = [*app_urls, path("media/<path:name>", stored_media)]


@pytest.fixture(autouse=True)
def database_media(settings):
    settings.ROOT_URLCONF = __name__
    settings.STORAGES = {
        **settings.STORAGES,
        "default": {"BACKEND": "apps.common.storage.DatabaseMediaStorage"},
    }


def test_upload_is_stored_served_and_replaced(
    client_for, creator, make_session, image_file, django_capture_on_commit_callbacks
):
    session = make_session()
    client = client_for(creator)

    def upload():
        with django_capture_on_commit_callbacks(execute=True):
            response = client.patch(
                f"/api/sessions/{session.id}/", {"cover_image": image_file()}, format="multipart"
            )
        assert response.status_code == 200, response.data
        return Session.objects.get(pk=session.pk).cover_image.url

    first = upload()
    served = client_for().get(first)
    assert served.status_code == 200
    assert served["Content-Type"] == "image/webp"
    assert served.content[8:12] == b"WEBP"

    second = upload()
    assert second != first
    assert client_for().get(first).status_code == 404
    assert client_for().get(second).status_code == 200
    assert StoredFile.objects.count() == 1


@pytest.mark.django_db
def test_media_is_read_only(client_for):
    assert client_for().get("/media/missing.webp").status_code == 404
    assert client_for().put("/media/missing.webp").status_code == 405
