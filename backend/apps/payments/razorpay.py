"""Minimal Razorpay REST client: orders, refunds and signature checks."""

import hashlib
import hmac
import logging

import requests
from django.conf import settings

from apps.common.exceptions import UpstreamError

logger = logging.getLogger(__name__)


def payments_enabled():
    return bool(settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET)


def _call(method, path, payload=None):
    try:
        response = requests.request(
            method,
            f"{settings.RAZORPAY_API_URL}{path}",
            json=payload,
            auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET),
            timeout=10,
        )
        response.raise_for_status()
        return response.json()
    except (requests.RequestException, ValueError) as exc:
        logger.error("Razorpay %s %s failed: %s", method, path, exc)
        raise UpstreamError(
            "The payment service is unavailable. Please try again.", code="payment_unavailable"
        ) from exc


def create_order(amount_paise, receipt):
    return _call(
        "POST",
        "/orders",
        {"amount": amount_paise, "currency": "INR", "receipt": receipt, "payment_capture": 1},
    )


def get_payment(payment_id):
    return _call("GET", f"/payments/{payment_id}")


def refund_payment(payment_id, amount_paise):
    return _call("POST", f"/payments/{payment_id}/refund", {"amount": amount_paise})


def _signature_matches(secret, message, signature):
    expected = hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected.encode(), signature.encode())


def verify_checkout_signature(order_id, payment_id, signature):
    message = f"{order_id}|{payment_id}".encode()
    return _signature_matches(settings.RAZORPAY_KEY_SECRET, message, signature)


def verify_webhook_signature(raw_body, signature):
    secret = settings.RAZORPAY_WEBHOOK_SECRET
    return bool(secret) and _signature_matches(secret, raw_body, signature)
