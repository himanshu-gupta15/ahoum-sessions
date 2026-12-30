from django.conf import settings
from storages.backends.s3 import S3Storage


class MediaStorage(S3Storage):
    """MinIO/S3 storage whose URLs are same-origin paths served through nginx."""

    def url(self, name, parameters=None, expire=None, http_method=None):
        return f"{settings.MEDIA_URL}{name}"
