from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models

from apps.common.models import TimeStampedModel


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, email, password=None, **extra):
        if not email:
            raise ValueError("An email address is required.")
        user = self.model(email=email.strip().lower(), **extra)
        # None sets an unusable password: OAuth users can never log in with one.
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra):
        return self.create_user(email, password, is_staff=True, is_superuser=True, **extra)


class User(AbstractBaseUser, PermissionsMixin, TimeStampedModel):
    class Role(models.TextChoices):
        USER = "user", "User"
        CREATOR = "creator", "Creator"

    email = models.EmailField(unique=True)
    name = models.CharField(max_length=120)
    bio = models.CharField(max_length=300, blank=True)
    role = models.CharField(max_length=10, choices=Role, default=Role.USER)
    avatar = models.FileField(upload_to="avatars/", blank=True)
    # Picture supplied by Google; used until the user uploads their own.
    provider_avatar_url = models.URLField(max_length=500, blank=True)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["name"]

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(role__in=["user", "creator"]), name="user_role_valid"
            )
        ]

    def __str__(self):
        return self.email

    @property
    def is_creator(self):
        return self.role == self.Role.CREATOR

    @property
    def avatar_url(self):
        return self.avatar.url if self.avatar else (self.provider_avatar_url or None)


class OAuthAccount(TimeStampedModel):
    class Provider(models.TextChoices):
        GOOGLE = "google", "Google"

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="oauth_accounts")
    provider = models.CharField(max_length=10, choices=Provider)
    provider_uid = models.CharField(max_length=255)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["provider", "provider_uid"], name="uniq_oauth_identity")
        ]

    def __str__(self):
        return f"{self.provider}:{self.provider_uid}"
