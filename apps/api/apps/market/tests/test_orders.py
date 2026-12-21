from decimal import Decimal

import pytest

from apps.identity.models import User
from apps.market.models import Listing, Order
from apps.network.models import BuyerProfile, CooperativeProfile

from .test_listings import client_for, person

pytestmark = pytest.mark.django_db

ORDERS = "/api/v1/market/orders/"


def action(order_id: int) -> str:
    return f"{ORDERS}{order_id}/actions/"


@pytest.fixture
def seller():
    user = person("Akua")
    CooperativeProfile.objects.create(
        user=user, name="Kayonza Growers", region="Eastern Province", district="Kayonza"
    )
    return user


@pytest.fixture
def buyer():
    user = person("Didier")
    BuyerProfile.objects.create(
        user=user, business_name="Kigali Fresh Foods", region="City of Kigali", district="Gasabo"
    )
    return user


def listing(seller: User, **changes) -> Listing:
    fields = {
        "seller": seller,
        "seller_kind": "cooperative",
        "category": "produce",
        "title": "Tomatoes: 20 crates",
        "crop": "tomato",
        "quantity": Decimal("20"),
        "unit": "crate",
        "price_per_unit": Decimal("18000"),
        "currency": "RWF",
        "negotiable": True,
        "country": "RW",
        "region": "Eastern Province",
        "district": "Kayonza",
    }
    fields.update(changes)
    return Listing.objects.create(**fields)


def place(buyer: User, item: Listing, **changes):
    form = {"listing": item.pk, "quantity": "8", "price_per_unit": "16000", "handover": "deliver"}
    form.update(changes)
    return client_for(buyer).post(ORDERS, form, format="json")


def test_a_buyer_orders_and_the_seller_sees_it_first(buyer, seller):
    item = listing(seller)
    response = place(buyer, item, note="Monday morning?")
    assert response.status_code == 201, response.data
    order = response.data
    assert order["buyer_name"] == "Kigali Fresh Foods"
    assert order["seller_name"] == "Kayonza Growers"
    assert (order["status"], order["side"], order["turn"]) == ("placed", "buyer", "seller")
    assert order["total"] == "128000.00"
    assert order["events"][0] | {"created_at": None} == {
        "id": order["events"][0]["id"],
        "by": "buyer",
        "kind": "placed",
        "text": "Monday morning?",
        "name": "Kigali Fresh Foods",
        "created_at": None,
    }

    selling = client_for(seller).get(ORDERS, {"side": "selling"}).data
    assert [(o["id"], o["side"]) for o in selling["orders"]] == [(order["id"], "seller")]
    assert client_for(buyer).get(ORDERS, {"side": "selling"}).data["orders"] == []
    # The listing page points the buyer at their order, and tells the seller how many are open.
    page = f"/api/v1/market/listings/{item.pk}/"
    assert client_for(buyer).get(page).data["my_order"] == order["id"]
    assert client_for(seller).get(page).data["open_orders"] == 1


def test_orders_must_fit_the_listing(buyer, seller):
    fixed = listing(seller, negotiable=False)
    assert place(seller, fixed).data["detail"] == "This is your own listing."
    assert place(buyer, fixed, quantity="25").data["quantity"] == ["Only 20 available."]
    # Fixed prices ignore an offer.
    assert place(buyer, fixed).data["price_per_unit"] == "18000.00"
    assert "already have an order" in place(buyer, fixed).data["detail"]
    hire = listing(seller, category="equipment", unit="day", for_hire=True, quantity=12)
    assert place(buyer, hire, quantity="2").data["days"] == ["Say for how many days."]
    hired = place(buyer, hire, quantity="2", days=3).data
    assert hired["total"] == "96000.00"  # 2 pieces x 3 days at the 16,000 offered


def test_accepting_sets_the_quantity_aside_and_cancelling_gives_it_back(buyer, seller):
    item = listing(seller)
    order = place(buyer, item).data
    assert client_for(buyer).post(action(order["id"]), {"action": "accept"}).status_code == 400
    accepted = client_for(seller).post(action(order["id"]), {"action": "accept"}).data
    assert (accepted["status"], accepted["turn"]) == ("accepted", "seller")
    item.refresh_from_db()
    assert item.quantity == 12

    cancelled = client_for(seller).post(
        action(order["id"]), {"action": "cancel", "text": "The truck broke down."}
    )
    assert cancelled.data["status"] == "cancelled"
    assert cancelled.data["events"][-1]["text"] == "The truck broke down."
    item.refresh_from_db()
    assert item.quantity == 20


def test_ordering_everything_sells_out_and_more_cant_be_accepted(buyer, seller):
    item = listing(seller)
    first = place(buyer, item, quantity="20").data
    other = person("Amina")
    second = place(other, item, quantity="5").data
    client_for(seller).post(action(first["id"]), {"action": "accept"})
    item.refresh_from_db()
    assert (item.quantity, item.status) == (0, "sold")
    refused = client_for(seller).post(action(second["id"]), {"action": "accept"})
    assert refused.status_code == 400
    assert refused.data["detail"].startswith("Only 0 left")


def test_the_buyer_takes_a_counter_offer(buyer, seller):
    order = place(buyer, listing(seller)).data
    countered = (
        client_for(seller)
        .post(
            action(order["id"]),
            {
                "action": "counter",
                "quantity": "6",
                "price_per_unit": "17000",
                "text": "Six grade A.",
            },
        )
        .data
    )
    assert (countered["status"], countered["turn"]) == ("countered", "buyer")
    assert countered["counter"] == {
        "quantity": "6.00",
        "price_per_unit": "17000.00",
        "total": "102000.00",
    }
    accepted = client_for(buyer).post(action(order["id"]), {"action": "accept"}).data
    assert (accepted["quantity"], accepted["price_per_unit"]) == ("6.00", "17000.00")
    assert accepted["counter"] is None
    assert Listing.objects.get(pk=order["listing"]).quantity == 14


def test_handed_over_and_paid_completes_it(buyer, seller):
    order = place(buyer, listing(seller)).data
    seller_client = client_for(seller)
    seller_client.post(action(order["id"]), {"action": "accept"})
    assert (
        seller_client.post(action(order["id"]), {"action": "paid", "method": "gold"}).status_code
        == 400
    )
    paid = seller_client.post(
        action(order["id"]), {"action": "paid", "method": "mobile-money"}
    ).data
    assert paid["status"] == "accepted"
    done = seller_client.post(action(order["id"]), {"action": "hand-over"}).data
    assert done["status"] == "completed"
    assert done["paid"]["method"] == "mobile-money"
    assert [e["kind"] for e in done["events"]] == [
        "placed",
        "accepted",
        "paid",
        "handed-over",
        "completed",
    ]
    # Nobody can cancel it now; both can still write.
    assert client_for(buyer).post(action(order["id"]), {"action": "cancel"}).status_code == 400
    note = client_for(buyer).post(action(order["id"]), {"action": "message", "text": "Thanks!"})
    assert note.data["events"][-1] == note.data["events"][-1] | {"by": "buyer", "text": "Thanks!"}


def test_only_its_buyer_and_seller_see_and_change_it(buyer, seller):
    order = place(buyer, listing(seller)).data
    stranger = person("Eric")
    assert client_for(stranger).get(f"{ORDERS}{order['id']}/").status_code == 404
    staff = person("Desmond")
    staff.is_staff = True
    staff.save()
    assert client_for(staff).get(f"{ORDERS}{order['id']}/").status_code == 200
    assert client_for(staff).post(action(order["id"]), {"action": "decline"}).status_code == 403


def test_taking_a_listing_down_ends_its_open_orders(buyer, seller):
    item = listing(seller)
    open_order = place(buyer, item).data
    kept = place(person("Amina"), item, quantity="2").data
    client_for(seller).post(action(kept["id"]), {"action": "accept"})
    assert client_for(seller).delete(f"/api/v1/market/listings/{item.pk}/").status_code == 204
    assert Order.objects.get(pk=open_order["id"]).status == "cancelled"
    after = client_for(buyer).get(f"{ORDERS}{open_order['id']}/").data
    assert (after["listing"], after["events"][-1]["text"]) == (None, "The listing was taken down.")
    assert Order.objects.get(pk=kept["id"]).status == "accepted"
