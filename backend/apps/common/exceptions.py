"""Every API error is returned as {"error": {"code", "message", "details"}}."""

import logging

from django.core.exceptions import PermissionDenied
from django.http import Http404, JsonResponse
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler, set_rollback

logger = logging.getLogger(__name__)


class Conflict(exceptions.APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "The request conflicts with the current state."
    default_code = "conflict"


class UpstreamError(exceptions.APIException):
    status_code = status.HTTP_502_BAD_GATEWAY
    default_detail = "An external service did not respond as expected. Please try again."
    default_code = "upstream_error"


def error_body(code, message, details=None):
    return {"error": {"code": code, "message": message, "details": details or {}}}


def _first_message(detail):
    while isinstance(detail, (dict, list)) and detail:
        detail = next(iter(detail.values())) if isinstance(detail, dict) else detail[0]
    return str(detail) if detail else "Invalid input."


def api_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        logger.exception("Unhandled error in %s", context.get("view"), exc_info=exc)
        set_rollback()
        return Response(
            error_body("server_error", "Something went wrong on our side."),
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    if isinstance(exc, Http404):
        exc = exceptions.NotFound()
    elif isinstance(exc, PermissionDenied):
        exc = exceptions.PermissionDenied()

    if isinstance(exc, exceptions.ValidationError):
        details = exc.detail if isinstance(exc.detail, dict) else {"non_field_errors": exc.detail}
        response.data = error_body("validation_error", _first_message(exc.detail), details)
    else:
        detail = exc.detail
        if isinstance(detail, dict):  # simplejwt nests {"detail", "code", ...}
            code, message = str(detail.get("code", exc.default_code)), str(detail.get("detail", ""))
        else:
            code, message = detail.code, str(detail)
        response.data = error_body(code, message)
    return response


def not_found(request, *args, **kwargs):
    return JsonResponse(error_body("not_found", "Not found."), status=404)
