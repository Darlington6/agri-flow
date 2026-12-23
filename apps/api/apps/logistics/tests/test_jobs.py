from datetime import date, timedelta

import pytest
from django.utils import timezone

from apps.contracts.tests.test_contracts import CONTRACTS, action, post_demand
from apps.logistics.models import Job
from apps.market.tests.test_listings import client_for, person
from apps.market.tests.test_orders import ORDERS, listing
from apps.market.tests.test_orders import action as order_action
from apps.network.models import (
    BuyerProfile,
    CooperativeProfile,
    DeliveryPartnerProfile,
    FarmerProfile,
)

pytestmark = pytest.mark.django_db

JOBS = "/api/v1/deliveries/jobs/"
SOON = (date.today() + timedelta(days=3)).isoformat()


def job_action(job_id: int) -> str:
    return f"{JOBS}{job_id}/actions/"


@pytest.fixture
def buyer():
    user = person("Didier")
    user.phone_number = "+250788000001"
    user.save()
    BuyerProfile.objects.create(
        user=user, business_name="Kigali Fresh Foods", region="City of Kigali", district="Gasabo"
    )
    return user


@pytest.fixture
def farmer():
    user = person("Jean")
    FarmerProfile.objects.create(user=user, region="Eastern Province", district="Kayonza")
    return user


def driver(name: str, regions: list[str]):
    user = person(name)
    user.phone_number = f"+25078800{len(name):04d}"
    user.save()
    DeliveryPartnerProfile.objects.create(
        user=user, business_name=f"{name} Transport", service_regions=regions
    )
    return user


@pytest.fixture
def active_contract(buyer, farmer):
    demand = post_demand(buyer)
    jean, didier = client_for(farmer), client_for(buyer)
    cid = jean.post(CONTRACTS, {"post": demand["id"], "quantity": "3"}).json()["id"]
    didier.post(action(cid), {"action": "accept", "agree": True}, format="json")
    jean.post(action(cid), {"action": "sign", "agree": True}, format="json")
    return cid


def test_a_supplier_asks_for_transport_and_the_first_driver_to_book_gets_it(
    buyer, farmer, active_contract
):
    east = driver("Eric", ["Eastern Province"])
    other = driver("Olivier", ["Eastern Province", "City of Kigali"])
    north = driver("Nadia", ["Northern Province"])

    asked = client_for(farmer).post(
        JOBS, {"contract": active_contract, "pickup_on": SOON, "fee": "40000"}, format="json"
    )
    assert asked.status_code == 201, asked.json()
    job = asked.json()
    # Filled from the contract: from the farm, to the buyer's place.
    assert job["load"] == "Beans, 3 tonne"
    assert (job["from_region"], job["from_place"]) == (
        "Eastern Province",
        "Kayonza, Eastern Province",
    )
    assert job["to_place"] == "Kigali, Nyabugogo"
    assert (job["receiver_name"], job["currency"], job["role"]) == (
        "Kigali Fresh Foods",
        "RWF",
        "requester",
    )
    # One at a time per contract.
    again = client_for(farmer).post(
        JOBS, {"contract": active_contract, "pickup_on": SOON, "fee": "1"}, format="json"
    )
    assert again.status_code == 400

    # Drivers who serve the pickup region see it on the board; others don't.
    assert [j["id"] for j in client_for(east).get(JOBS).json()["board"]] == [job["id"]]
    assert client_for(north).get(JOBS).json()["board"] == []
    assert client_for(north).get(f"{JOBS}{job['id']}/").status_code == 404

    booked = client_for(east).post(job_action(job["id"]), {"action": "book"}).json()
    assert (booked["status"], booked["partner_name"], booked["role"]) == (
        "booked",
        "Eric Transport",
        "partner",
    )
    assert booked["phones"] == {"receiver": "+250788000001"}  # the farmer has no phone
    # The second tap is told it's gone.
    late = client_for(other).post(job_action(job["id"]), {"action": "book"})
    assert late.status_code == 400 and "just booked" in late.json()["detail"]
    assert client_for(other).get(JOBS).json()["board"] == []

    eric = client_for(east)
    assert eric.post(job_action(job["id"]), {"action": "delivered"}).status_code == 400
    eric.post(job_action(job["id"]), {"action": "picked-up"})
    eric.post(job_action(job["id"]), {"action": "delivered"})
    assert client_for(farmer).post(job_action(job["id"]), {"action": "confirm"}).status_code == 400
    done = client_for(buyer).post(job_action(job["id"]), {"action": "confirm"}).json()
    assert done["status"] == "confirmed" and done["confirmed_at"]
    assert [j["id"] for j in client_for(buyer).get(JOBS).json()["jobs"]] == [job["id"]]


def test_only_parties_to_an_accepted_delivery_order_ask_and_the_requester_cancels(buyer):
    seller = person("Akua")
    CooperativeProfile.objects.create(
        user=seller, name="Kayonza Growers", region="Eastern Province", district="Kayonza"
    )
    item = listing(seller)
    didier = client_for(buyer)
    order = didier.post(
        ORDERS, {"listing": item.pk, "quantity": "2", "handover": "deliver"}, format="json"
    ).json()
    form = {"order": order["id"], "pickup_on": SOON, "fee": "15000", "to_place": "Gasabo market"}
    assert client_for(seller).post(JOBS, form, format="json").status_code == 400  # not accepted
    client_for(seller).post(order_action(order["id"]), {"action": "accept"})
    assert client_for(person("Stranger")).post(JOBS, form, format="json").status_code == 403

    job = client_for(seller).post(JOBS, form, format="json").json()
    assert job["load"] == "Tomatoes: 20 crates, 2 crate"
    assert job["requester_name"] == "Kayonza Growers"
    assert job["to_region"] == "City of Kigali"

    eric = driver("Eric", [])  # no regions said: anywhere in the country
    client_for(eric).post(job_action(job["id"]), {"action": "book"})
    assert client_for(eric).post(job_action(job["id"]), {"action": "cancel"}).status_code == 403
    no_reason = client_for(seller).post(job_action(job["id"]), {"action": "cancel"})
    assert no_reason.status_code == 400  # the driver deserves a reason
    cancelled = (
        client_for(seller)
        .post(job_action(job["id"]), {"action": "cancel", "text": "Buyer collects after all."})
        .json()
    )
    assert cancelled["status"] == "cancelled" and cancelled["phones"] == {}


def test_a_driver_can_give_a_job_back_before_pickup(buyer, farmer, active_contract):
    eric = driver("Eric", ["Eastern Province"])
    job = (
        client_for(buyer)
        .post(
            JOBS,
            {"contract": active_contract, "pickup_on": SOON, "fee": "40000"},
            format="json",
        )
        .json()
    )
    assert job["requester_name"] == "Kigali Fresh Foods"  # the buyer can arrange it too
    client_for(eric).post(job_action(job["id"]), {"action": "book"})
    back = client_for(eric).post(job_action(job["id"]), {"action": "release"}).json()
    assert (back["status"], back["partner_name"]) == ("open", "")
    assert [j["id"] for j in client_for(eric).get(JOBS).json()["board"]] == [job["id"]]


def test_giving_a_job_back_needs_a_weeks_notice_after_the_first_half_hour(
    buyer, farmer, active_contract
):
    eric = client_for(driver("Eric", []))
    in_ten_days = (date.today() + timedelta(days=10)).isoformat()
    job = (
        client_for(farmer)
        .post(
            JOBS,
            {"contract": active_contract, "pickup_on": in_ten_days, "fee": "40000"},
            format="json",
        )
        .json()
    )
    booked = eric.post(job_action(job["id"]), {"action": "book"}).json()
    assert booked["release_until"] == (date.today() + timedelta(days=3)).isoformat()
    assert booked["can_release"] is True

    # Booked an hour ago: ten days out is still fine...
    Job.objects.filter(pk=job["id"]).update(booked_at=timezone.now() - timedelta(hours=1))
    assert eric.post(job_action(job["id"]), {"action": "release"}).json()["status"] == "open"

    # ...six days out isn't: whoever asked needs time to find someone else.
    eric.post(job_action(job["id"]), {"action": "book"})
    Job.objects.filter(pk=job["id"]).update(
        booked_at=timezone.now() - timedelta(hours=1),
        pickup_on=date.today() + timedelta(days=6),
    )
    assert eric.get(f"{JOBS}{job['id']}/").json()["can_release"] is False
    late = eric.post(job_action(job["id"]), {"action": "release"})
    assert late.status_code == 400 and "Call Jean" in late.json()["detail"]
