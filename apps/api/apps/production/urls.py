from django.urls import path

from .views import CooperativeHarvestsView, HarvestDetailView, HarvestListView, MemberHarvestView

urlpatterns = [
    path("production/harvests/", HarvestListView.as_view(), name="harvests"),
    path("production/harvests/<int:harvest_id>/", HarvestDetailView.as_view(), name="harvest"),
    path(
        "production/cooperative/harvests/",
        CooperativeHarvestsView.as_view(),
        name="cooperative-harvests",
    ),
    path(
        "production/cooperative/members/<int:membership_id>/harvests/",
        MemberHarvestView.as_view(),
        name="member-harvests",
    ),
]
