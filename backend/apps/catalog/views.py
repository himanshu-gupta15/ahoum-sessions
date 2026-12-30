from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import viewsets
from rest_framework.generics import ListAPIView, RetrieveAPIView
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.bookings.services import cancel_bookings_for_deleted_session
from apps.common.permissions import IsCreator

from .filters import SessionFilter
from .models import Session
from .permissions import IsSessionOwnerOrReadOnly
from .serializers import CreatorSessionSerializer, SessionDetailSerializer, SessionSerializer


class SessionViewSet(viewsets.ModelViewSet):
    """Public catalog (read) plus creator-only create/update/delete of own sessions."""

    filterset_class = SessionFilter
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsCreator(), IsSessionOwnerOrReadOnly()]

    def get_throttles(self):
        reading = self.action in ("list", "retrieve", "metadata")
        self.throttle_scope = None if reading else "session_write"
        return super().get_throttles()

    def get_serializer_class(self):
        return {"list": SessionSerializer, "retrieve": SessionDetailSerializer}.get(
            self.action, CreatorSessionSerializer
        )

    def get_queryset(self):
        if self.action == "list":
            return (
                Session.objects.public()
                .filter(starts_at__gt=timezone.now())
                .with_booked_count()
                .select_related("creator")
                # Explicit, because aggregation discards Meta.ordering.
                .order_by("starts_at", "id")
            )
        # Drafts exist only for their owner; anyone else gets a 404.
        visible = ~Q(status=Session.Status.DRAFT)
        if self.request.user.is_authenticated:
            visible |= Q(creator=self.request.user)
        return Session.objects.alive().filter(visible)

    def retrieve(self, request, *args, **kwargs):
        session = self.get_object()
        return Response(self.get_serializer(self._with_counts(session)).data)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        session = serializer.save(creator=request.user)
        return Response(self._owner_data(session), status=201)

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        session = self._locked_object()
        serializer = self.get_serializer(
            session, data=request.data, partial=kwargs.get("partial", False)
        )
        serializer.is_valid(raise_exception=True)
        return Response(self._owner_data(serializer.save()))

    @transaction.atomic
    def destroy(self, request, *args, **kwargs):
        session = self._locked_object()
        session.deleted_at = timezone.now()
        session.save(update_fields=["deleted_at", "updated_at"])
        cancel_bookings_for_deleted_session(session)
        return Response(status=204)

    def _locked_object(self):
        """Check permissions first, then lock the row against concurrent bookings."""
        session = self.get_object()
        return Session.objects.select_for_update().get(pk=session.pk)

    def _with_counts(self, session):
        return Session.objects.with_booked_count().select_related("creator").get(pk=session.pk)

    def _owner_data(self, session):
        context = self.get_serializer_context()
        return CreatorSessionSerializer(self._with_counts(session), context=context).data


class OwnSessionsMixin:
    """The signed-in creator's own sessions, drafts and past ones included."""

    permission_classes = [IsCreator]
    serializer_class = CreatorSessionSerializer

    def get_queryset(self):
        return (
            Session.objects.alive()
            .filter(creator=self.request.user)
            .with_booked_count()
            .select_related("creator")
            .order_by("-starts_at", "-id")
        )


class CreatorSessionListView(OwnSessionsMixin, ListAPIView):
    filterset_class = SessionFilter


class CreatorSessionDetailView(OwnSessionsMixin, RetrieveAPIView):
    """Owner's view of one session, private fields included (used by the edit form)."""

    filterset_class = None
