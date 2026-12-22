"""Two people tapping at the same moment. These need PostgreSQL's row locks
(CI's database, and Docker Compose's); SQLite has none, so they're skipped
there."""

import threading
from datetime import date, timedelta

import pytest
from django.db import connection

from apps.contracts.tests.test_contracts import CONTRACTS, action, post_demand
from apps.market.tests.test_listings import client_for, person
from apps.network.models import BuyerProfile, CooperativeProfile, FarmerProfile

from .test_jobs import JOBS, driver, job_action

pytestmark = [
    pytest.mark.django_db(transaction=True),
    pytest.mark.skipif(connection.vendor != "postgresql", reason="needs row locks"),
]


def together(*requests):
    """Sends the requests at the same moment, each on its own connection."""
    start = threading.Barrier(len(requests))
    results = [None] * len(requests)

    def run(i, send):
        try:
            start.wait()
            results[i] = send().status_code
        finally:
            from django.db import connections

            connections.close_all()

    threads = [threading.Thread(target=run, args=(i, r)) for i, r in enumerate(requests)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    return sorted(results)


def test_two_drivers_booking_at_once_one_gets_it():
    buyer = person("Didier")
    BuyerProfile.objects.create(user=buyer, business_name="Kigali Fresh Foods", region="Kigali")
    farmer = person("Jean")
    FarmerProfile.objects.create(user=farmer, region="Eastern Province", district="Kayonza")
    demand = post_demand(buyer)
    jean, didier = client_for(farmer), client_for(buyer)
    cid = jean.post(CONTRACTS, {"post": demand["id"], "quantity": "3"}).json()["id"]
    didier.post(action(cid), {"action": "accept", "agree": True}, format="json")
    jean.post(action(cid), {"action": "sign", "agree": True}, format="json")
    soon = (date.today() + timedelta(days=2)).isoformat()
    job = jean.post(JOBS, {"contract": cid, "pickup_on": soon, "fee": "1000"}, format="json")
    job_id = job.json()["id"]

    eric, olivier = client_for(driver("Eric", [])), client_for(driver("Olivier", []))
    assert together(
        lambda: eric.post(job_action(job_id), {"action": "book"}),
        lambda: olivier.post(job_action(job_id), {"action": "book"}),
    ) == [200, 400]


def test_two_offers_accepted_at_once_cant_overshoot_the_demand():
    buyer = person("Didier")
    BuyerProfile.objects.create(user=buyer, business_name="Kigali Fresh Foods", region="Kigali")
    farmer = person("Jean")
    FarmerProfile.objects.create(user=farmer, region="Eastern Province")
    coop = person("Akua")
    CooperativeProfile.objects.create(user=coop, name="Kayonza Growers", region="Eastern Province")
    demand = post_demand(buyer, quantity="5")
    first = client_for(farmer).post(CONTRACTS, {"post": demand["id"], "quantity": "3"})
    second = client_for(coop).post(CONTRACTS, {"post": demand["id"], "quantity": "3"})

    a, b = client_for(buyer), client_for(buyer)
    accept = {"action": "accept", "agree": True}
    assert together(
        lambda: a.post(action(first.json()["id"]), accept, format="json"),
        lambda: b.post(action(second.json()["id"]), accept, format="json"),
    ) == [200, 400]
