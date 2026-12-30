from rest_framework.permissions import BasePermission


class IsCreator(BasePermission):
    message = "Only creators can do this."
    code = "creator_required"

    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.is_creator


class HasRequestedWithHeader(BasePermission):
    """CSRF guard for endpoints authenticated by the refresh cookie.

    Browsers cannot add a custom header cross-origin without a CORS preflight,
    which we reject. This backs up the cookie's SameSite=Lax attribute.
    """

    message = "Missing X-Requested-With header."
    code = "csrf_failed"

    def has_permission(self, request, view):
        return request.headers.get("X-Requested-With") == "XMLHttpRequest"
