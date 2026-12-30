from rest_framework.permissions import SAFE_METHODS, BasePermission


class IsSessionOwnerOrReadOnly(BasePermission):
    message = "You can only manage your own sessions."
    code = "not_owner"

    def has_object_permission(self, request, view, obj):
        return request.method in SAFE_METHODS or obj.creator_id == request.user.id
