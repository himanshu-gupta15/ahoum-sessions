from django.urls import path

from .views import RazorpayWebhookView, VerifyPaymentView

urlpatterns = [
    path("bookings/<int:booking_id>/verify-payment/", VerifyPaymentView.as_view()),
    path("payments/razorpay/webhook/", RazorpayWebhookView.as_view()),
]
