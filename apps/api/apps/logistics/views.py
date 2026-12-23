from django.http import Http404
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.market.services import is_staff

from . import services
from .models import Job
from .serializers import JobRequestSerializer, JobSerializer

MAX_RESULTS = 200


def _forbidden(message: str) -> Response:
    return Response({"detail": message}, status=status.HTTP_403_FORBIDDEN)


class JobListView(APIView):
    """GET: the viewer's jobs (asked for, receiving or booked), and for a
    delivery partner the open board. POST {contract|order, pickup_on, fee,
    ...}: ask for transport."""

    def get(self, request):
        user = request.user
        context = {"request": request}
        is_partner = services.partner_profile(user) is not None
        mine = services.jobs_for(user).order_by("-updated_at")
        return Response(
            {
                "is_partner": is_partner,
                "board": JobSerializer(
                    services.board(user)[:MAX_RESULTS], many=True, context=context
                ).data,
                "jobs": JobSerializer(mine[:MAX_RESULTS], many=True, context=context).data,
            }
        )

    def post(self, request):
        form = JobRequestSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        try:
            job = services.request(request.user, form.validated_data)
        except PermissionError as exc:
            return _forbidden(str(exc))
        return Response(
            JobSerializer(job, context={"request": request}).data, status=status.HTTP_201_CREATED
        )


def _visible_job(request, job_id: int) -> Job:
    job = get_object_or_404(Job, pk=job_id)
    if services.can_see(job, request.user) or is_staff(request.user):
        return job
    raise Http404


class JobDetailView(APIView):
    def get(self, request, job_id: int):
        job = _visible_job(request, job_id)
        return Response(JobSerializer(job, context={"request": request}).data)


class JobActionView(APIView):
    """POST {action, text?}: book, release, picked-up, delivered (the
    driver), confirm (the receiver), cancel (whoever asked)."""

    def post(self, request, job_id: int):
        action = str(request.data.get("action", ""))
        job = get_object_or_404(Job, pk=job_id)
        # A driver who taps Book just after someone else is told it's taken.
        late_booking = (
            action == "book"
            and job.country == request.user.country
            and services.partner_profile(request.user) is not None
        )
        if not late_booking:
            job = _visible_job(request, job_id)
        try:
            job = services.act(job, request.user, action, request.data)
        except PermissionError as exc:
            return _forbidden(str(exc))
        return Response(JobSerializer(job, context={"request": request}).data)
