from django.conf import settings
from django.core.checks import Warning, register


@register()
def secret_key_is_not_the_sample(app_configs, **kwargs):
    if settings.SECRET_KEY.startswith("change-me"):
        return [
            Warning(
                "DJANGO_SECRET_KEY is still the sample value; anyone could forge login tokens.",
                hint="Set a random value in .env before exposing this deployment.",
                id="marketplace.W001",
            )
        ]
    return []
