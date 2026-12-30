import json

from botocore.exceptions import ClientError
from django.conf import settings
from django.core.files.storage import default_storage
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Create the media bucket (if S3/MinIO is configured) and allow public reads of objects."

    def handle(self, *args, **options):
        if not settings.S3_ENDPOINT_URL:
            self.stdout.write("S3 storage not configured; using the local filesystem.")
            return
        client = default_storage.connection.meta.client
        bucket = settings.S3_BUCKET
        try:
            client.head_bucket(Bucket=bucket)
        except ClientError:
            client.create_bucket(Bucket=bucket)
        policy = {
            "Version": "2012-10-17",
            "Statement": [
                {
                    "Effect": "Allow",
                    "Principal": {"AWS": ["*"]},
                    "Action": ["s3:GetObject"],
                    "Resource": [f"arn:aws:s3:::{bucket}/*"],
                }
            ],
        }
        client.put_bucket_policy(Bucket=bucket, Policy=json.dumps(policy))
        self.stdout.write(f"Bucket '{bucket}' is ready.")
