import json

from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.generics import get_object_or_404
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.bookings.models import Booking
from apps.bookings.serializers import BookingSerializer

from . import razorpay
from .models import Payment
from .services import record_payment


class CheckoutResultSerializer(serializers.Serializer):
    razorpay_payment_id = serializers.CharField(max_length=64)
    razorpay_signature = serializers.CharField(max_length=128)


class VerifyPaymentView(APIView):
    """POST: the browser reports a finished checkout; its signature proves it is genuine."""

    throttle_scope = "booking"

    def post(self, request, booking_id):
        payment = get_object_or_404(Payment, booking_id=booking_id, booking__user=request.user)
        data = CheckoutResultSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        payment_id = data.validated_data["razorpay_payment_id"]
        signature = data.validated_data["razorpay_signature"]
        if not razorpay.verify_checkout_signature(payment.order_id, payment_id, signature):
            raise ValidationError({"razorpay_signature": ["Payment could not be verified."]})
        record_payment(payment.order_id, payment_id)
        booking = Booking.objects.select_related("session__creator", "payment").get(pk=booking_id)
        return Response(BookingSerializer(booking).data)


class RazorpayWebhookView(APIView):
    """POST: confirms payments even if the customer closed the tab after paying."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        signature = request.headers.get("X-Razorpay-Signature", "")
        if not razorpay.verify_webhook_signature(request.body, signature):
            raise ValidationError("Invalid webhook signature.")
        event = json.loads(request.body)
        if event.get("event") == "payment.captured":
            entity = event["payload"]["payment"]["entity"]
            if Payment.objects.filter(order_id=entity.get("order_id")).exists():
                record_payment(entity["order_id"], entity["id"])
        return Response({"status": "ok"})
