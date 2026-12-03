from django.urls import reverse
from drf_spectacular.utils import extend_schema
from rest_framework import generics, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from .emails import notify_team, thank
from .serializers import DemoRequestSerializer


class DemoRequestThrottle(AnonRateThrottle):
    # Each request sends emails, so a strict cap per caller.
    scope = "demo_request"


class DemoRequestView(generics.CreateAPIView):
    """The public site's "Request a demo" form. No account needed."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [DemoRequestThrottle]
    serializer_class = DemoRequestSerializer

    @extend_schema(responses={201: None})
    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        # A filled spam trap gets the same answer, so bots learn nothing.
        if serializer.validated_data.get("website", "").strip():
            return Response(status=status.HTTP_201_CREATED)
        demo = serializer.save()
        change = reverse("admin:leads_demorequest_change", args=[demo.pk])
        admin_url = request.build_absolute_uri(change)
        notify_team(demo, admin_url)
        thank(demo)
        return Response(status=status.HTTP_201_CREATED)
