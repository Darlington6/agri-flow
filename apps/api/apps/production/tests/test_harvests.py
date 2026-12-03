from datetime import date, timedelta

import pytest
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.identity.models import User
from apps.network.models import CooperativeProfile, FarmerProfile, Membership
from apps.production.models import Harvest

pytestmark = pytest.mark.django_db

MINE = "/api/v1/production/harvests/"
COOP = "/api/v1/production/cooperative/harvests/"
TODAY = date.today()


def client_for(user) -> APIClient:
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(user).access_token}")
    return client


def farmer(name: str) -> FarmerProfile:
    user = User.objects.create_user(
        email=f"{name.lower()}@example.com", display_name=name, country="RW"
    )
    return FarmerProfile.objects.create(user=user, region="Northern Province", crops=["maize"])


@pytest.fixture
def aline():
    return farmer("Aline")


def record(client, **fields):
    data = {"crop": "maize", "quantity": "2", "unit": "tonne", "harvested_on": str(TODAY), **fields}
    return client.post(MINE, data, format="json")


def test_a_farmer_records_harvests_in_any_unit(aline):
    client = client_for(aline.user)
    response = record(client, grade="A", note="  dry  and clean ")
    assert response.status_code == 201
    body = response.json()
    assert body["quantity_kg"] == "2000.00"
    assert body["crop_label"] == "Maize"
    assert body["note"] == "dry and clean"
    assert body["recorded_by_farmer"] is True

    assert record(client, unit="kg", quantity="150").json()["quantity_kg"] == "150.00"
    bags = record(client, crop="beans", unit="bag", quantity="10", kg_per_unit="50", grade="B")
    assert bags.json()["quantity_kg"] == "500.00"


def test_bags_and_crates_say_how_much_they_hold(aline):
    response = record(client_for(aline.user), unit="crate", quantity="4")
    assert response.status_code == 400
    assert "kg_per_unit" in response.json()


def test_no_future_harvests_or_unknown_crops(aline):
    client = client_for(aline.user)
    tomorrow = str(TODAY + timedelta(days=1))
    assert "harvested_on" in record(client, harvested_on=tomorrow).json()
    assert "crop" in record(client, crop="gold").json()
    assert "quantity" in record(client, quantity="0").json()


def test_totals_by_crop_and_grade_for_a_period(aline):
    client = client_for(aline.user)
    record(client, grade="A")  # 2000 kg maize
    record(client, unit="kg", quantity="500")  # maize, not graded
    record(client, crop="beans", unit="kg", quantity="300", grade="B")
    record(client, unit="kg", quantity="900", harvested_on=str(TODAY - timedelta(days=200)))

    body = client.get(MINE).json()  # the last three months by default
    assert len(body["harvests"]) == 3
    assert body["totals"] == [
        {
            "crop": "maize",
            "crop_label": "Maize",
            "kg": "2500.00",
            "by_grade": {"A": "2000.00", "not_graded": "500.00"},
        },
        {"crop": "beans", "crop_label": "Beans", "kg": "300.00", "by_grade": {"B": "300.00"}},
    ]

    earlier = str(TODAY - timedelta(days=365))
    body = client.get(MINE, {"from": earlier, "to": str(TODAY)}).json()
    assert body["totals"][0]["kg"] == "3400.00"
    assert client.get(MINE, {"from": str(TODAY), "to": earlier}).status_code == 400


def test_only_farmers_record_here():
    someone = User.objects.create_user(email="buyer@example.com")
    assert record(client_for(someone)).status_code == 403
    assert client_for(someone).get(MINE).status_code == 403


def test_a_farmer_removes_their_own_only(aline):
    harvest_id = record(client_for(aline.user)).json()["id"]
    other = farmer("Jean")
    assert client_for(other.user).delete(f"{MINE}{harvest_id}/").status_code == 404
    assert client_for(aline.user).delete(f"{MINE}{harvest_id}/").status_code == 204
    assert not Harvest.objects.exists()


@pytest.fixture
def coop(aline):
    manager = User.objects.create_user(email="manager@example.com", country="RW")
    cooperative = CooperativeProfile.objects.create(
        user=manager, name="Abahuzamugambi", region="Northern Province", crops=["maize"]
    )
    Membership.objects.create(farmer=aline, cooperative=cooperative, status="confirmed")
    return cooperative


def test_the_manager_sees_confirmed_members_harvests_and_totals(coop, aline):
    waiting = farmer("Eric")
    Membership.objects.create(farmer=waiting, cooperative=coop)
    record(client_for(aline.user), grade="A")
    record(client_for(waiting.user), quantity="5")  # pending: doesn't count

    body = client_for(coop.user).get(COOP).json()
    assert body["cooperative"] == "Abahuzamugambi"
    assert body["totals"][0]["kg"] == "2000.00"
    assert [m["name"] for m in body["members"]] == ["Aline"]
    assert body["members"][0]["kg"] == "2000.00"
    assert len(body["members"][0]["harvests"]) == 1


def test_the_manager_records_for_a_confirmed_member(coop, aline):
    membership = coop.memberships.get()
    url = f"/api/v1/production/cooperative/members/{membership.pk}/harvests/"
    data = {
        "crop": "maize",
        "quantity": "30",
        "unit": "bag",
        "kg_per_unit": "100",
        "harvested_on": str(TODAY),
    }
    response = client_for(coop.user).post(url, data, format="json")
    assert response.status_code == 201
    assert response.json()["recorded_by_farmer"] is False
    # The farmer sees it as theirs.
    assert client_for(aline.user).get(MINE).json()["totals"][0]["kg"] == "3000.00"
    # The manager can remove what they recorded.
    harvest_id = response.json()["id"]
    assert client_for(coop.user).delete(f"{MINE}{harvest_id}/").status_code == 204

    # Not for a pending member, nor another cooperative's.
    waiting = Membership.objects.create(farmer=farmer("Eric"), cooperative=coop)
    pending_url = f"/api/v1/production/cooperative/members/{waiting.pk}/harvests/"
    assert client_for(coop.user).post(pending_url, data, format="json").status_code == 404
    assert client_for(aline.user).post(url, data, format="json").status_code == 403
