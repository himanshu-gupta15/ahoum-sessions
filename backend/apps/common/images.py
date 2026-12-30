"""Validation for user-uploaded images.

Uploads are decoded and re-encoded to WebP, so only pixel data is ever stored:
no EXIF/GPS metadata, no SVG/HTML, no polyglot payloads, no user-chosen names.
"""

import uuid
from io import BytesIO

from django.conf import settings
from django.core.files.base import ContentFile
from PIL import Image, ImageOps
from rest_framework import serializers

ALLOWED_FORMATS = ("JPEG", "PNG", "WEBP")


class SafeImageField(serializers.FileField):
    default_error_messages = {
        "too_large": "Image must be 5 MB or smaller.",
        "bad_image": "Upload a valid JPEG, PNG or WebP image.",
        "too_many_pixels": "Image dimensions are too large.",
    }

    def __init__(self, *, max_side, **kwargs):
        self.max_side = max_side
        super().__init__(**kwargs)

    def to_internal_value(self, data):
        upload = super().to_internal_value(data)
        if upload.size > settings.MAX_IMAGE_BYTES:
            self.fail("too_large")
        try:
            image = Image.open(upload, formats=ALLOWED_FORMATS)
            # The header gives dimensions before any pixels are decompressed.
            too_big = image.width * image.height > settings.MAX_IMAGE_PIXELS
            if not too_big:
                image = ImageOps.exif_transpose(image)
                image = image.convert("RGBA" if "A" in image.getbands() else "RGB")
                image.thumbnail((self.max_side, self.max_side))
                output = BytesIO()
                image.save(output, format="WEBP", quality=85)
        except Exception:  # Pillow raises many types on malformed files.
            self.fail("bad_image")
        if too_big:
            self.fail("too_many_pixels")
        return ContentFile(output.getvalue(), name=f"{uuid.uuid4().hex}.webp")

    def to_representation(self, value):
        return value.url if value else None


def delete_file(field_file):
    """Remove a replaced upload from storage."""
    if field_file:
        field_file.storage.delete(field_file.name)
