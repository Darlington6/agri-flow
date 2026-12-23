import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.identity.models import Role, User
from apps.market.models import Listing, ListingMedia
from apps.network.models import CooperativeProfile, FarmerProfile

pytestmark = pytest.mark.django_db

URL = "/api/v1/market/listings/"


def client_for(user) -> APIClient:
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(user).access_token}")
    return client


def person(name: str, country: str = "RW") -> User:
    return User.objects.create_user(
        email=f"{name.lower()}@example.com", display_name=name, country=country, language="en"
    )


@pytest.fixture
def farmer():
    user = person("Jean")
    FarmerProfile.objects.create(
        user=user, region="Eastern Province", district="Kayonza", crops=["irish_potato"]
    )
    return user


@pytest.fixture
def cooperative():
    user = person("Akua")
    CooperativeProfile.objects.create(
        user=user, name="Kayonza Growers", region="Eastern Province", district="Kayonza"
    )
    return user


@pytest.fixture
def buyer():
    return person("Didier")


@pytest.fixture
def media(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    settings.LISTING_MEDIA_UPLOADS = True
    return tmp_path


def potatoes(**changes):
    form = {
        "category": "produce",
        "title": "Irish potatoes, grade A: 1.2 tonnes",
        "description": "Firm, in 100 kg bags.",
        "crop": "irish_potato",
        "grade": "A",
        "quantity": "1.2",
        "unit": "tonne",
        "price_per_unit": "380000",
        "negotiable": True,
    }
    form.update(changes)
    return form


def test_a_farmer_lists_produce_priced_in_their_currency_where_their_farm_is(farmer, buyer):
    response = client_for(farmer).post(URL, potatoes(), format="json")
    assert response.status_code == 201
    body = response.json()
    assert body["currency"] == "RWF"
    assert (body["region"], body["district"]) == ("Eastern Province", "Kayonza")
    assert body["seller_kind"] == "farmer"
    assert body["seller_name"] == "Jean"
    assert body["crop_label"] == "Irish potatoes"
    assert body["is_mine"] is True

    # Everyone signed in sees it, buyers included.
    listed = client_for(buyer).get(URL).json()
    assert listed["can_sell"] is False
    assert [x["title"] for x in listed["listings"]] == ["Irish potatoes, grade A: 1.2 tonnes"]
    assert listed["listings"][0]["is_mine"] is False


def test_a_cooperative_sells_as_the_cooperative(cooperative):
    response = client_for(cooperative).post(
        URL,
        potatoes(category="inputs", crop="", grade="A", unit="bag", title="NPK 17-17-17"),
        format="json",
    )
    assert response.status_code == 201
    assert response.json()["seller_name"] == "Kayonza Growers"
    assert response.json()["grade"] == ""  # grades are for produce


def test_only_farmers_and_cooperatives_sell(buyer):
    response = client_for(buyer).post(URL, potatoes(), format="json")
    assert response.status_code == 403


def test_the_rules_the_apps_show(farmer):
    client = client_for(farmer)
    other = client.post(URL, potatoes(category="other", crop="", unit="litre"), format="json")
    assert other.status_code == 400 and "other_kind" in other.json()
    honey = client.post(
        URL, potatoes(category="other", other_kind="Honey", crop="", unit="litre"), format="json"
    )
    assert honey.status_code == 201
    assert client.post(URL, potatoes(unit="litre"), format="json").json().keys() == {"unit"}
    assert "crop" in client.post(URL, potatoes(crop=""), format="json").json()
    hire = potatoes(category="equipment", crop="", unit="piece", for_hire=True)
    assert "unit" in client.post(URL, hire, format="json").json()
    hire["unit"] = "day"
    assert client.post(URL, hire, format="json").status_code == 201
    elsewhere = potatoes(region="Eastern Province", district="Musanze")
    assert "district" in client.post(URL, elsewhere, format="json").json()
    assert client.post(URL, potatoes(price_per_unit="0"), format="json").status_code == 400


def test_browsing_filters_searches_and_sorts(farmer, cooperative, buyer):
    client_for(farmer).post(URL, potatoes(), format="json")
    client_for(farmer).post(
        URL,
        potatoes(
            category="residue",
            title="Maize stover",
            crop="maize",
            unit="kg",
            price_per_unit="30",
            district="Rwamagana",
        ),
        format="json",
    )
    sold = client_for(cooperative).post(
        URL, potatoes(title="Beans", crop="beans", price_per_unit="900000"), format="json"
    )
    client_for(cooperative).patch(f"{URL}{sold.json()['id']}/", {"status": "sold"}, format="json")

    def titles(query=""):
        return [x["title"] for x in client_for(buyer).get(f"{URL}?{query}").json()["listings"]]

    assert "Beans" not in titles()
    assert "Beans" in titles("include_sold=1")
    assert titles("category=residue") == ["Maize stover"]
    stover = Listing.objects.get(title="Maize stover")
    for name in ("Ann", "Bea", "Cy"):  # interest doesn't inflate the counts
        client_for(person(name)).post(f"{URL}{stover.pk}/interest/", {}, format="json")
    counts = client_for(buyer).get(f"{URL}?category=residue&search=jean").json()["counts"]
    assert counts == {"all": 2, "produce": 1, "residue": 1}
    assert titles("crop=irish_potato") == ["Irish potatoes, grade A: 1.2 tonnes"]
    assert titles("search=stover rwamagana") == ["Maize stover"]
    assert titles("search=jean&sort=price-low") == [
        "Maize stover",
        "Irish potatoes, grade A: 1.2 tonnes",
    ]
    assert titles("sort=price-high&include_sold=1")[0] == "Beans"
    assert [x["title"] for x in client_for(farmer).get(f"{URL}?mine=1").json()["listings"]] == [
        "Maize stover",
        "Irish potatoes, grade A: 1.2 tonnes",
    ]


def test_only_the_viewers_country(farmer):
    client_for(farmer).post(URL, potatoes(), format="json")
    kenyan = person("Wanjiru", country="KE")
    assert client_for(kenyan).get(URL).json()["listings"] == []
    listing = Listing.objects.get()
    assert client_for(kenyan).get(f"{URL}{listing.pk}/").status_code == 404


def test_the_seller_edits_and_deletes_and_staff_can_too(farmer, buyer):
    listing = client_for(farmer).post(URL, potatoes(), format="json").json()
    item = f"{URL}{listing['id']}/"
    assert client_for(buyer).patch(item, {"price_per_unit": "1"}, format="json").status_code == 403
    changed = client_for(farmer).patch(
        item, {"price_per_unit": "400000", "status": "reserved"}, format="json"
    )
    assert changed.status_code == 200
    assert (changed.json()["price_per_unit"], changed.json()["status"]) == ("400000.00", "reserved")

    staff = person("Desmond")
    staff.roles.add(Role.objects.get(slug=Role.PLATFORM_ADMIN))
    assert client_for(buyer).delete(item).status_code == 403
    assert client_for(staff).delete(item).status_code == 204
    assert not Listing.objects.exists()


def test_photos_and_a_video_the_first_being_the_cover(farmer, buyer, media):
    listing = client_for(farmer).post(URL, potatoes(), format="json").json()
    upload = f"{URL}{listing['id']}/media/"
    client = client_for(farmer)

    def photo(name="potatoes.jpg"):
        return SimpleUploadedFile(name, b"jpeg", content_type="image/jpeg")

    first = client.post(upload, {"file": photo()}, format="multipart")
    assert first.status_code == 201
    video = client.post(
        upload,
        {"file": SimpleUploadedFile("field.mp4", b"mp4", content_type="video/mp4")},
        format="multipart",
    )
    body = video.json()
    assert [m["kind"] for m in body["media"]] == ["image", "video"]
    assert body["media"][0]["url"].startswith("http://testserver/media/listings/")
    # Not the seller's file name.
    assert "potatoes" not in body["media"][0]["url"]

    again = client.post(
        upload,
        {"file": SimpleUploadedFile("b.mp4", b"mp4", content_type="video/mp4")},
        format="multipart",
    )
    assert again.json() == {"file": ["One video per listing."]}
    pdf = client.post(
        upload,
        {"file": SimpleUploadedFile("a.pdf", b"%PDF", content_type="application/pdf")},
        format="multipart",
    )
    assert pdf.status_code == 400
    assert client_for(buyer).post(upload, {"file": photo()}, format="multipart").status_code == 403

    # The video becomes the cover; then the photo is removed.
    ids = [m["id"] for m in body["media"]]
    reordered = client.put(f"{upload}order/", {"order": ids[::-1]}, format="json")
    assert [m["kind"] for m in reordered.json()["media"]] == ["video", "image"]
    assert client.delete(f"{upload}{ids[0]}/").status_code == 204
    assert ListingMedia.objects.count() == 1
    assert len(list(media.glob("listings/*"))) == 1


def test_no_uploads_where_they_arent_switched_on(farmer, settings):
    settings.LISTING_MEDIA_UPLOADS = False
    listing = client_for(farmer).post(URL, potatoes(), format="json").json()
    response = client_for(farmer).post(
        f"{URL}{listing['id']}/media/",
        {"file": SimpleUploadedFile("a.jpg", b"jpeg", content_type="image/jpeg")},
        format="multipart",
    )
    assert response.status_code == 400


def test_interest_reaches_the_seller_once_per_person(farmer, buyer):
    listing = client_for(farmer).post(URL, potatoes(), format="json").json()
    interest = f"{URL}{listing['id']}/interest/"
    sent = client_for(buyer).post(
        interest, {"quantity": "1", "message": " Friday? "}, format="json"
    )
    assert sent.status_code == 201
    assert sent.json()["message"] == "Friday?"
    again = client_for(buyer).post(interest, {"message": "Or Saturday."}, format="json")
    assert again.status_code == 200

    seen = client_for(buyer).get(f"{URL}{listing['id']}/").json()
    assert seen["my_interest"]["message"] == "Or Saturday."
    assert seen["interest_count"] == 1
    # Only the seller sees who.
    assert client_for(buyer).get(interest).status_code == 403
    who = client_for(farmer).get(interest).json()
    assert [(i["name"], i["quantity"], i["message"]) for i in who] == [
        ("Didier", "1.00", "Or Saturday.")
    ]
    assert client_for(farmer).post(interest, {"message": "me"}, format="json").status_code == 400
