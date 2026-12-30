from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import BookingViewSet, CreatorBookingListView, CreatorDashboardView

router = SimpleRouter()
router.register("bookings", BookingViewSet, basename="booking")

urlpatterns = [
    path("", include(router.urls)),
    path("creator/bookings/", CreatorBookingListView.as_view()),
    path("creator/dashboard/", CreatorDashboardView.as_view()),
]
