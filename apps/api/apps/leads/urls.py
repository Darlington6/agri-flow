from django.urls import path

from .views import DemoRequestView

urlpatterns = [
    path("leads/demo-requests/", DemoRequestView.as_view(), name="demo-requests"),
]
