from datetime import date, timedelta

import pytest

from apps.contracts.models import Contract, Post
from apps.market.tests.test_listings import client_for, person
from apps.network.models import BuyerProfile, CooperativeProfile, FarmerProfile, Membership

pytestmark = pytest.mark.django_db

POSTS = "/api/v1/contracts/posts/"
CONTRACTS = "/api/v1/contracts/"
SOON = (date.today() + timedelta(days=30)).isoformat()


def action(contract_id: int) -> str:
    return f"{CONTRACTS}{contract_id}/actions/"


@pytest.fixture
def buyer():
    user = person("Didier")
    BuyerProfile.objects.create(
        user=user, business_name="Kigali Fresh Foods", region="City of Kigali", district="Gasabo"
    )
    return user


@pytest.fixture
def farmer():
    user = person("Jean")
    user.phone_number = "+250788000111"
    user.save()
    FarmerProfile.objects.create(user=user, region="Eastern Province", district="Kayonza")
    return user


@pytest.fixture
def cooperative():
    user = person("Akua")
    CooperativeProfile.objects.create(
        user=user, name="Kayonza Growers", region="Eastern Province", district="Kayonza"
    )
    return user


def post_demand(buyer, **changes) -> dict:
    """A buyer's post: looking to buy."""
    form = {
        "side": "buy",
        "crop": "beans",
        "quantity": "10",
        "unit": "tonne",
        "grade": "A",
        "price_per_unit": "900000",
        "deliver_by": SOON,
        "place": "Kigali, Nyabugogo",
        "note": "Dry, in 100 kg bags.",
    }
    form.update(changes)
    response = client_for(buyer).post(POSTS, form, format="json")
    assert response.status_code == 201, response.json()
    return response.json()


def test_a_buyer_posts_a_demand_suppliers_in_their_country_see(buyer, farmer):
    demand = post_demand(buyer)
    assert (demand["owner_name"], demand["owner_kind"]) == ("Kigali Fresh Foods", "buyer")
    assert demand["currency"] == "RWF"
    assert demand["region"] == "City of Kigali"
    assert demand["crop_label"] == "Beans"
    assert demand["taken"] == "0.00"

    seen = client_for(farmer).get(POSTS).json()
    assert seen["can_sell"] is True and seen["can_buy"] is False
    assert [d["id"] for d in seen["posts"]] == [demand["id"]]
    assert client_for(person("Kwame", country="GH")).get(POSTS).json()["posts"] == []

    # Only buyers post to buy.
    form = {**demand, "deliver_by": SOON}
    assert client_for(farmer).post(POSTS, form, format="json").status_code == 403


def test_an_offer_becomes_a_contract_once_both_sign_then_deliveries_complete_it(buyer, farmer):
    demand = post_demand(buyer)
    jean, didier = client_for(farmer), client_for(buyer)

    offer = jean.post(
        CONTRACTS,
        {
            "post": demand["id"],
            "quantity": "4",
            "price_per_unit": "950000",
            "note": "From March.",
        },
        format="json",
    )
    assert offer.status_code == 201, offer.json()
    contract = offer.json()
    assert (contract["status"], contract["side"], contract["turn"]) == (
        "offered",
        "supplier",
        "buyer",
    )
    assert contract["offered_by"] == "supplier"
    assert contract["delivery_region"] == "City of Kigali"
    assert contract["value"] == "3800000.00"
    assert contract["supplier_name"] == "Jean"
    # One open offer per supplier per demand.
    again = jean.post(CONTRACTS, {"post": demand["id"], "quantity": "1"}, format="json")
    assert again.status_code == 400

    cid = contract["id"]
    assert jean.post(action(cid), {"action": "accept", "agree": True}).status_code == 400
    assert didier.post(action(cid), {"action": "accept"}, format="json").status_code == 400  # agree
    accepted = didier.post(action(cid), {"action": "accept", "agree": True}, format="json").json()
    assert (accepted["status"], accepted["turn"]) == ("signing", "supplier")
    assert accepted["buyer_signed_at"]
    assert client_for(buyer).get(f"{POSTS}{demand['id']}/").json()["taken"] == "4.00"

    signed = jean.post(action(cid), {"action": "sign", "agree": True}, format="json").json()
    assert signed["status"] == "active" and signed["supplier_signed_at"]

    # Deliveries: no more than agreed.
    too_much = jean.post(
        action(cid), {"action": "deliver", "quantity": "5", "delivered_on": SOON}, format="json"
    )
    assert too_much.status_code == 400
    for quantity in ("3", "1"):
        jean.post(
            action(cid),
            {"action": "deliver", "quantity": quantity, "delivered_on": SOON},
            format="json",
        )
    body = didier.get(f"{CONTRACTS}{cid}/").json()
    assert body["delivered"] == "4.00" and body["received"] == "0.00"
    first, second = (d["id"] for d in body["deliveries"])
    assert body["deliveries"][0]["amount"] == "2850000.00"

    # The supplier can't confirm a payment the buyer hasn't marked.
    confirm = {"action": "confirm-payment", "delivery": first}
    assert jean.post(action(cid), confirm, format="json").status_code == 400
    for delivery in (first, second):
        didier.post(action(cid), {"action": "receive", "delivery": delivery}, format="json")
        paid = {"action": "paid", "delivery": delivery, "method": "mobile-money"}
        didier.post(action(cid), paid, format="json")
    assert didier.get(f"{CONTRACTS}{cid}/").json()["turn"] == "supplier"
    jean.post(action(cid), confirm, format="json")
    done = jean.post(
        action(cid), {"action": "confirm-payment", "delivery": second}, format="json"
    ).json()
    assert done["status"] == "completed" and done["turn"] is None
    kinds = [e["kind"] for e in done["events"]]
    assert kinds[:3] == ["offered", "accepted", "signed"] and kinds[-1] == "completed"


def test_offers_cant_cover_more_than_the_demand_needs(buyer, farmer, cooperative):
    demand = post_demand(buyer, quantity="5")
    too_much = client_for(farmer).post(
        CONTRACTS, {"post": demand["id"], "quantity": "6"}, format="json"
    )
    assert too_much.status_code == 400 and "quantity" in too_much.json()

    first = client_for(farmer).post(CONTRACTS, {"post": demand["id"], "quantity": "4"}).json()
    second = client_for(cooperative).post(CONTRACTS, {"post": demand["id"], "quantity": "3"}).json()
    assert second["supplier_name"] == "Kayonza Growers"
    assert second["price_per_unit"] == "900000.00"  # the target, when left out
    didier = client_for(buyer)
    didier.post(action(first["id"]), {"action": "accept", "agree": True}, format="json")
    # 4 of 5 agreed: 3 more is too many.
    late = didier.post(action(second["id"]), {"action": "accept", "agree": True}, format="json")
    assert late.status_code == 400

    # Closing the demand declines offers still waiting, and hides it from suppliers.
    assert didier.patch(f"{POSTS}{demand['id']}/", {"status": "closed"}).status_code == 200
    assert Contract.objects.get(pk=second["id"]).status == "declined"
    assert client_for(cooperative).get(POSTS).json()["posts"] == []
    assert Post.objects.get(pk=demand["id"]).status == "closed"


def test_a_cooperative_shares_its_contract_among_confirmed_members(buyer, cooperative, farmer):
    coop = CooperativeProfile.objects.get(user=cooperative)
    member = FarmerProfile.objects.get(user=farmer)
    Membership.objects.create(farmer=member, cooperative=coop, status="confirmed")
    outsider_user = person("Eric")
    outsider = FarmerProfile.objects.create(user=outsider_user, region="Eastern Province")

    demand = post_demand(buyer)
    contract = (
        client_for(cooperative).post(CONTRACTS, {"post": demand["id"], "quantity": "6"}).json()
    )
    cid, akua = contract["id"], client_for(cooperative)
    early = akua.post(
        action(cid),
        {"action": "shares", "shares": [{"farmer": member.pk, "quantity": "2"}]},
        format="json",
    )
    assert early.status_code == 400  # not accepted yet
    client_for(buyer).post(action(cid), {"action": "accept", "agree": True}, format="json")

    detail = akua.get(f"{CONTRACTS}{cid}/").json()
    assert detail["members"] == [{"farmer": member.pk, "name": "Jean"}]
    not_member = {"action": "shares", "shares": [{"farmer": outsider.pk, "quantity": "1"}]}
    assert akua.post(action(cid), not_member, format="json").status_code == 400
    over = {"action": "shares", "shares": [{"farmer": member.pk, "quantity": "7"}]}
    assert akua.post(action(cid), over, format="json").status_code == 400
    ok = {"action": "shares", "shares": [{"farmer": member.pk, "quantity": "2.5"}]}
    assert akua.post(action(cid), ok, format="json").json()["shares"] == [
        {"farmer": member.pk, "farmer_name": "Jean", "quantity": "2.50"}
    ]

    # The member sees the contract, and their share, but can't act on it.
    jean = client_for(farmer)
    listed = jean.get(f"{CONTRACTS}?side=member").json()["contracts"]
    assert [c["id"] for c in listed] == [cid]
    assert listed[0]["side"] == "member"
    assert jean.post(action(cid), {"action": "message", "text": "Hi"}).status_code == 403
    assert client_for(outsider_user).get(f"{CONTRACTS}{cid}/").status_code == 404


def test_who_can_withdraw_cancel_and_message(buyer, farmer):
    demand = post_demand(buyer)
    jean, didier = client_for(farmer), client_for(buyer)
    cid = jean.post(CONTRACTS, {"post": demand["id"], "quantity": "2"}).json()["id"]
    assert didier.post(action(cid), {"action": "withdraw"}).status_code == 400
    didier.post(action(cid), {"action": "accept", "agree": True}, format="json")
    # The supplier can still step back before signing.
    assert jean.post(action(cid), {"action": "withdraw"}).json()["status"] == "withdrawn"
    assert client_for(buyer).get(f"{POSTS}{demand['id']}/").json()["taken"] == "0.00"

    cid = jean.post(CONTRACTS, {"post": demand["id"], "quantity": "2"}).json()["id"]
    didier.post(action(cid), {"action": "accept", "agree": True}, format="json")
    jean.post(action(cid), {"action": "sign", "agree": True}, format="json")
    assert didier.post(action(cid), {"action": "cancel"}).status_code == 400  # say why
    message = didier.post(action(cid), {"action": "message", "text": "Can you do Friday?"}).json()
    assert message["events"][-1]["name"] == "Kigali Fresh Foods"
    cancelled = didier.post(action(cid), {"action": "cancel", "text": "Plans changed."}).json()
    assert cancelled["status"] == "cancelled"

    # Buyers list theirs, waiting on them first.
    waiting = jean.post(CONTRACTS, {"post": demand["id"], "quantity": "1"}).json()["id"]
    listed = didier.get(f"{CONTRACTS}?side=buying").json()["contracts"]
    assert listed[0]["id"] == waiting


def post_harvest(seller, **changes) -> dict:
    """A farmer's or cooperative's post: looking to sell a coming harvest."""
    form = {
        "side": "sell",
        "crop": "maize",
        "quantity": "5",
        "unit": "tonne",
        "grade": "B",
        "price_per_unit": "400000",
        "deliver_by": SOON,
        "place": "Kayonza, Mukarange",
    }
    form.update(changes)
    response = client_for(seller).post(POSTS, form, format="json")
    assert response.status_code == 201, response.json()
    return response.json()


def test_a_farmer_posts_a_harvest_to_sell_and_buyers_offer_to_take_it(buyer, farmer):
    harvest = post_harvest(farmer)
    assert (harvest["side"], harvest["owner_name"], harvest["owner_kind"]) == (
        "sell",
        "Jean",
        "farmer",
    )
    assert harvest["region"] == "Eastern Province"
    didier, jean = client_for(buyer), client_for(farmer)
    assert [p["id"] for p in didier.get(f"{POSTS}?side=sell").json()["posts"]] == [harvest["id"]]
    assert didier.get(f"{POSTS}?side=buy").json()["posts"] == []

    # Only buyers answer a post to sell, and they say where it goes.
    outsider = client_for(person("Eric"))
    assert outsider.post(CONTRACTS, {"post": harvest["id"], "quantity": "1"}).status_code == 403
    nowhere = didier.post(CONTRACTS, {"post": harvest["id"], "quantity": "2"}, format="json")
    assert nowhere.status_code == 400 and "delivery_place" in nowhere.json()
    offer = didier.post(
        CONTRACTS,
        {"post": harvest["id"], "quantity": "2", "delivery_place": "Kigali, Nyabugogo"},
        format="json",
    ).json()
    assert (offer["offered_by"], offer["side"], offer["turn"]) == ("buyer", "buyer", "supplier")
    assert (offer["buyer_name"], offer["supplier_name"]) == ("Kigali Fresh Foods", "Jean")
    assert offer["delivery_region"] == "City of Kigali"
    assert didier.get(f"{POSTS}?side=sell").json()["posts"][0]["my_contract"] == offer["id"]

    # The farmer who posted accepts (and signs); then the buyer signs.
    cid = offer["id"]
    assert didier.post(action(cid), {"action": "accept", "agree": True}).status_code == 400
    accepted = jean.post(action(cid), {"action": "accept", "agree": True}, format="json").json()
    assert (accepted["status"], accepted["turn"]) == ("signing", "buyer")
    assert accepted["supplier_signed_at"] and not accepted["buyer_signed_at"]
    assert jean.post(action(cid), {"action": "sign", "agree": True}).status_code == 400
    # Only the buyer, who offered, can step back now.
    assert jean.post(action(cid), {"action": "withdraw"}).status_code == 400
    assert offer["phone"] is None  # not before there's an agreement
    signed = didier.post(action(cid), {"action": "sign", "agree": True}, format="json").json()
    assert signed["status"] == "active" and signed["buyer_signed_at"]
    assert signed["phone"] == farmer.phone_number
    # After signing it runs as any contract: the supplier delivers.
    assert signed["turn"] == "supplier"
    assert jean.get(f"{POSTS}{harvest['id']}/").json()["taken"] == "2.00"

    # The farmer's own post lists its offers, waiting on them first.
    ama = person("Ama")
    BuyerProfile.objects.create(user=ama, business_name="Ama Foods", region="Southern Province")
    second = client_for(ama)
    waiting = second.post(
        CONTRACTS, {"post": harvest["id"], "quantity": "4", "delivery_place": "Huye"}
    )
    assert waiting.status_code == 400  # only 3 left
    waiting = second.post(
        CONTRACTS, {"post": harvest["id"], "quantity": "3", "delivery_place": "Huye"}
    ).json()
    listed = jean.get(CONTRACTS).json()["contracts"]
    assert listed[0]["id"] == waiting["id"]
    assert jean.get(f"{POSTS}?mine=1").json()["posts"][0]["offers_waiting"] == 1

    # Closing it declines what still waits.
    assert jean.patch(f"{POSTS}{harvest['id']}/", {"status": "closed"}).status_code == 200
    assert Contract.objects.get(pk=waiting["id"]).status == "declined"


def test_only_farmers_and_cooperatives_post_to_sell(buyer):
    response = client_for(buyer).post(
        POSTS,
        {
            "side": "sell",
            "crop": "maize",
            "quantity": "5",
            "unit": "tonne",
            "price_per_unit": "400000",
            "deliver_by": SOON,
            "place": "Kigali",
        },
        format="json",
    )
    assert response.status_code == 403
