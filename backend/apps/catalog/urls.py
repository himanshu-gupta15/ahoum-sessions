from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import CreatorSessionDetailView, CreatorSessionListView, SessionViewSet

router = SimpleRouter()
router.register("sessions", SessionViewSet, basename="session")

urlpatterns = [
    path("", include(router.urls)),
    path("creator/sessions/", CreatorSessionListView.as_view()),
    path("creator/sessions/<int:pk>/", CreatorSessionDetailView.as_view()),
]
