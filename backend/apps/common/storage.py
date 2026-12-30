from django.conf import settings
from django.core.files.base import ContentFile
from django.core.files.storage import Storage
from django.utils.deconstruct import deconstructible
from storages.backends.s3 import S3Storage


class MediaStorage(S3Storage):
    """MinIO/S3 storage whose URLs are same-origin paths served through nginx."""

    def url(self, name, parameters=None, expire=None, http_method=None):
        return f"{settings.MEDIA_URL}{name}"


@deconstructible
class DatabaseMediaStorage(Storage):
    """Keeps uploads in Postgres, for single-container hosts whose disk is wiped on restart.

    Suitable for small images only; they are already limited in size and re-encoded.
    """

    @property
    def files(self):
        from .models import StoredFile  # Storage can be loaded before the app registry is ready.

        return StoredFile.objects

    def _open(self, name, mode="rb"):
        stored = self.files.filter(name=name).first()
        if stored is None:
            raise FileNotFoundError(name)
        return ContentFile(bytes(stored.content), name=name)

    def _save(self, name, content):
        content.seek(0)
        self.files.create(name=name, content=content.read())
        return name

    def exists(self, name):
        return self.files.filter(name=name).exists()

    def delete(self, name):
        self.files.filter(name=name).delete()

    def url(self, name):
        return f"{settings.MEDIA_URL}{name}"
