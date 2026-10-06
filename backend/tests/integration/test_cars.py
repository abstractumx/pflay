"""Cars: rent and ride are separate searches; booking goes to the provider and comes back by affiliate postback."""

from urllib.parse import parse_qs, urlparse

from app.integrations.base import SearchQuery
from app.integrations.rides.links import lyft_link, service_level, uber_link
from app.core.geocode import Place
from tests.conftest import ADMIN, USER

RIDE = {"mode": "cars", "car_mode": "ride", "origin": "JFK Terminal 1, Queens, NY",
        "destination": "377 Greenwich St, New York, NY", "start_date": "2026-10-21", "start_time": "17:45"}
RENT = {"mode": "cars", "car_mode": "rent", "city": "JFK Airport", "start_date": "2026-10-21", "start_time": "10:00",
        "end_date": "2026-10-24", "end_time": "09:00"}


async def _book(c, query, action="complete", pick=lambda offers: offers[0]):
    offer = pick((await c.post("/v1/search", headers=USER, json=query)).json()["offers"])
    out = (await c.post("/v1/checkout", headers=USER, json={"offer_id": offer["id"]})).json()
    assert out["checkout"] == "affiliate"
    path = out["redirect_url"].removeprefix("http://api.test")
    page = await c.get(path)
    assert page.status_code == 200 and offer["provider"] in page.text
    ret = f"http://web.test/explore/return?session={out['session_id']}"
    r = await c.post(path.split("?")[0], data={"action": action, "return_url": ret})
    return offer, out["session_id"], r


async def test_cars_needs_rent_or_ride(client):
    r = await client.post("/v1/search", headers=USER, json={"mode": "cars", "city": "JFK", "start_date": "2026-10-21"})
    assert r.status_code == 422


async def test_ride_and_rent_never_mix(client):
    rides = (await client.post("/v1/search", headers=USER, json=RIDE)).json()
    rents = (await client.post("/v1/search", headers=USER, json=RENT)).json()
    assert rides["offers"] and all(o["car_mode"] == "ride" for o in rides["offers"])
    assert rents["offers"] and all(o["car_mode"] == "rent" for o in rents["offers"])
    # Ride comparison: provider, level, estimate range, pickup ETA, trip duration
    assert {o["provider"] for o in rides["offers"]} >= {"Uber", "Lyft"}
    assert {o["service_level"] for o in rides["offers"]} == {"Standard", "XL", "Premium"}
    assert all(o["price_max"] >= o["price"] and o["eta_min"] and o["duration_min"] for o in rides["offers"])
    # Rental comparison: class, total, inclusions, pickup point, provider
    assert "SIXT" in {o["provider"] for o in rents["offers"]}
    assert all(o["inclusions"]["insurance"] and o["inclusions"]["mileage"] and o["inclusions"]["deposit"] and o["place"]
               for o in rents["offers"])


async def test_ride_booking_returns_with_fee(client):
    offer, session, r = await _book(client, RIDE)
    assert r.status_code == 200 and "postback" in r.text
    b = (await client.get(f"/v1/checkout/{session}", headers=USER)).json()["booking"]
    assert b["source"] == "postback" and b["status"] == "confirmed" and b["car_mode"] == "ride"
    assert b["provider"] == offer["provider"] and b["service_level"] == offer["service_level"]
    assert offer["price"] <= b["price"] <= offer["price_max"] and b["currency"] == offer["currency"]
    assert b["fee_rate"] == 0.04 and b["commission"] == round(b["price"] * 0.04, 2) and b["commission_status"] == "pending"
    assert b["origin"] == RIDE["origin"] and b["start"] == "2026-10-21T17:45" and b["confirmation_code"]


async def test_fee_never_invented(client):
    _, session, _ = await _book(client, RENT, action="nofee")
    b = (await client.get(f"/v1/checkout/{session}", headers=USER)).json()["booking"]
    assert b["status"] == "confirmed" and b["price"] is not None
    assert b["fee_rate"] is None and b["commission"] is None and b["commission_status"] is None
    assert b["car_mode"] == "rent" and "Insurance" in b["cancellation_rules"]


async def test_partner_cancel_reverses_fee(client):
    _, session, _ = await _book(client, RENT)
    bid = (await client.get(f"/v1/checkout/{session}", headers=USER)).json()["booking"]["id"]
    r = await client.post(f"/v1/admin/bookings/{bid}/sandbox-status", headers=ADMIN, json={"status": "cancelled"})
    assert r.json()["status"] == "cancelled" and r.json()["commission_status"] == "reversed"
    b = (await client.get(f"/v1/bookings/{bid}", headers=USER)).json()
    assert [e["status"] for e in b["events"]] == ["confirmed", "cancelled"]


async def test_postback_token_and_session_checked(client):
    offer, session, _ = await _book(client, RIDE, action="cancel")
    base = {"subid": session, "order_id": "T-1", "amount": "40"}
    assert (await client.get("/v1/postbacks/sandbox_rides", params={**base, "token": "wrong"})).status_code == 401
    assert (await client.get("/v1/postbacks/sandbox_rides", params={**base, "token": "test-secret", "subid": "nope"})).status_code == 404
    assert (await client.get("/v1/postbacks/sandbox_rentals", params={**base, "token": "test-secret"})).status_code == 404
    ok = await client.get("/v1/postbacks/sandbox_rides", params={**base, "token": "test-secret"})
    again = await client.get("/v1/postbacks/sandbox_rides", params={**base, "token": "test-secret"})
    assert ok.status_code == again.status_code == 200
    b = (await client.get("/v1/bookings", headers=USER)).json()[0]
    assert len(b["events"]) == 1 and b["commission"] is None  # replay ignored, fee not invented


def test_deep_links_carry_the_trip():
    a, b = Place(address="JFK T1", lat=40.6413, lon=-73.7781), Place(address="377 Greenwich St", lat=40.7197, lon=-74.0101)
    u = parse_qs(urlparse(uber_link(a, b, "cid", "prod-1")).query)
    assert u["pickup[latitude]"] == ["40.641300"] and u["dropoff[formatted_address]"] == ["377 Greenwich St"]
    assert u["client_id"] == ["cid"] and u["product_id"] == ["prod-1"] and u["action"] == ["setPickup"]
    lq = parse_qs(urlparse(lyft_link(a, b, "lyft_plus", "cid")).query)
    assert lq["id"] == ["lyft_plus"] and lq["destination[longitude]"] == ["-74.010100"] and lq["partner"] == ["cid"]
    assert [service_level(n) for n in ["UberX", "UberXL", "Uber Black", "Lyft Lux Black", "Comfort"]] == [
        "Standard", "XL", "Premium", "Premium", "Premium"]
    assert SearchQuery(**RIDE).car_mode == "ride"
