from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.network.members import NotAManager, cooperative_of
from apps.network.models import Membership

from . import services
from .models import Harvest
from .serializers import HarvestSerializer


class HarvestListView(APIView):
    """The signed-in farmer's harvests in a period (?from=&to=), with totals
    by crop and grade; POST records one."""

    def get(self, request):
        try:
            farmer = services.farmer_of(request.user)
        except services.NotAFarmer as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        start, end = services.period(request.query_params)
        harvests = services.in_period(farmer.harvests.all(), start, end)
        return Response(
            {
                "from": start,
                "to": end,
                "totals": services.totals(harvests),
                "harvests": HarvestSerializer(harvests.select_related("farmer"), many=True).data,
            }
        )

    def post(self, request):
        try:
            farmer = services.farmer_of(request.user)
        except services.NotAFarmer as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        serializer = HarvestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        harvest = serializer.save(farmer=farmer, recorded_by=request.user)
        return Response(HarvestSerializer(harvest).data, status=status.HTTP_201_CREATED)


class HarvestDetailView(APIView):
    def delete(self, request, harvest_id: int):
        harvest = Harvest.objects.select_related("farmer").filter(pk=harvest_id).first()
        if harvest is None or not services.removable_by(request.user, harvest):
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        harvest.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class CooperativeHarvestsView(APIView):
    """For a cooperative's manager: its confirmed members' harvests in a
    period, with totals by crop and grade, and per member."""

    def get(self, request):
        try:
            cooperative = cooperative_of(request.user)
        except NotAManager as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        start, end = services.period(request.query_params)
        members = (
            cooperative.memberships.filter(status=Membership.Status.CONFIRMED)
            .select_related("farmer__user")
            .order_by("farmer__user__display_name")
        )
        everything = services.in_period(
            Harvest.objects.filter(farmer__in=[m.farmer for m in members]), start, end
        ).select_related("farmer")
        by_farmer: dict[int, list] = {}
        for harvest in everything:
            by_farmer.setdefault(harvest.farmer_id, []).append(harvest)
        return Response(
            {
                "from": start,
                "to": end,
                "cooperative": cooperative.name,
                "totals": services.totals(everything),
                "members": [
                    {
                        "membership_id": m.pk,
                        "name": m.farmer.user.display_name,
                        "kg": services.kg(
                            sum((h.quantity_kg for h in by_farmer.get(m.farmer_id, [])), 0)
                        ),
                        "harvests": HarvestSerializer(
                            by_farmer.get(m.farmer_id, []), many=True
                        ).data,
                    }
                    for m in members
                ],
            }
        )


class MemberHarvestView(APIView):
    """POST: a cooperative's manager records a harvest for a confirmed member."""

    def post(self, request, membership_id: int):
        try:
            membership = services.confirmed_membership(request.user, membership_id)
        except NotAManager as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        except LookupError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_404_NOT_FOUND)
        serializer = HarvestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        harvest = serializer.save(farmer=membership.farmer, recorded_by=request.user)
        return Response(HarvestSerializer(harvest).data, status=status.HTTP_201_CREATED)
