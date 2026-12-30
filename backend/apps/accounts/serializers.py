from django.db import transaction
from rest_framework import serializers

from apps.common.images import SafeImageField, delete_file

from .models import User


class PublicUserSerializer(serializers.ModelSerializer):
    """What anyone may see about a creator."""

    class Meta:
        model = User
        fields = ["id", "name", "bio", "avatar_url"]


class ProfileSerializer(serializers.ModelSerializer):
    # Upload a file to replace the avatar, or send null to go back to the provider's picture.
    avatar = SafeImageField(max_side=400, write_only=True, required=False, allow_null=True)
    providers = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "name",
            "bio",
            "role",
            "avatar",
            "avatar_url",
            "providers",
            "created_at",
        ]
        read_only_fields = ["email", "role", "created_at"]

    def get_providers(self, user):
        return [account.provider for account in user.oauth_accounts.all()]

    def update(self, user, validated_data):
        replaced = None
        if "avatar" in validated_data:
            replaced = User(avatar=user.avatar.name).avatar
            validated_data["avatar"] = validated_data["avatar"] or ""
        user = super().update(user, validated_data)
        if replaced:
            transaction.on_commit(lambda: delete_file(replaced))
        return user


class OAuthStartSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=User.Role, default=User.Role.USER)


class OAuthLoginSerializer(serializers.Serializer):
    provider = serializers.CharField(max_length=20)
    code = serializers.CharField(max_length=2048)
    state = serializers.CharField(max_length=200)
