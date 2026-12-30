import django_filters
from django.db.models import Q
from django.utils import timezone
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.generics import ListAPIView
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.catalog.models import Session
from apps.common.permissions import IsCreator

from .models import Booking
from .serializers import BookingCreateSerializer, BookingSerializer, CreatorBookingSerializer
from .services import cancel_booking, create_booking


class BookingFilter(django_filters.FilterSet):
    scope = django_filters.ChoiceFilter(
        choices=[("active", "active"), ("past", "past")], method="filter_scope"
    )
    session = django_filters.NumberFilter(field_name="session_id")

    class Meta:
        model = Booking
        fields = ["scope", "session"]

    def filter_scope(self, queryset, name, value):
        """active: holds a seat in a session that has not ended. past: everything else."""
        active = Booking.holds_seat_q() & Q(session__ends_at__gt=timezone.now())
        if value == "active":
            return queryset.filter(active).order_by("session__starts_at", "id")
        return queryset.exclude(active)


class BookingViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """The signed-in user's own bookings; other people's are simply not found."""

    serializer_class = BookingSerializer
    filterset_class = BookingFilter

    def get_throttles(self):
        self.throttle_scope = "booking" if self.action in ("create", "cancel") else None
        return super().get_throttles()

    def get_queryset(self):
        return Booking.objects.filter(user=self.request.user).select_related(
            "session__creator", "payment"
        )

    def create(self, request):
        data = BookingCreateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        booking, created = create_booking(request.user, data.validated_data["session"])
        return self._respond(booking, 201 if created else 200)

    @action(detail=True, methods=["patch"])
    def cancel(self, request, pk=None):
        return self._respond(cancel_booking(self.get_object()))

    def _respond(self, booking, status=200):
        return Response(self.get_serializer(self.get_queryset().get(pk=booking.pk)).data, status)


class CreatorBookingListView(ListAPIView):
    """Bookings for the signed-in creator's sessions."""

    permission_classes = [IsCreator]
    serializer_class = CreatorBookingSerializer
    filterset_class = BookingFilter

    def get_queryset(self):
        return Booking.objects.filter(session__creator=self.request.user).select_related(
            "user", "session"
        )


class CreatorDashboardView(APIView):
    permission_classes = [IsCreator]

    def get(self, request):
        now = timezone.now()
        sessions = Session.objects.alive().filter(creator=request.user)
        bookings = Booking.objects.filter(session__creator=request.user)
        confirmed = bookings.filter(status=Booking.Status.CONFIRMED)
        upcoming = confirmed.filter(session__starts_at__gt=now)
        recent = bookings.select_related("user", "session")[:5]
        return Response(
            {
                "total_sessions": sessions.count(),
                "upcoming_sessions": sessions.filter(starts_at__gt=now).count(),
                "total_bookings": confirmed.count(),
                "upcoming_bookings": upcoming.count(),
                "recent_bookings": CreatorBookingSerializer(recent, many=True).data,
            }
        )
