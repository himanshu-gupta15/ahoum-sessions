from django.urls import path

from . import views

urlpatterns = [
    path("auth/oauth/", views.OAuthLoginView.as_view()),
    path("auth/oauth/<str:provider>/start/", views.OAuthStartView.as_view()),
    path("auth/token/refresh/", views.TokenRefreshView.as_view()),
    path("auth/logout/", views.LogoutView.as_view()),
    path("auth/me/", views.MeView.as_view()),
    path("profile/", views.ProfileView.as_view()),
    path("profile/become-creator/", views.BecomeCreatorView.as_view()),
]
