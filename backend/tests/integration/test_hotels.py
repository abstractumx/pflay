"""Hotel search → hotel page → room offer at the partner → booking back with our fee."""

from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlparse

from sqlalchemy import update

from app.db.models import CheckoutSession
from app.db.session import SessionLocal
from app.domains.booking.service import reconcile
from app.domains.hotels import router as hotels_router
from tests.conftest import ADMIN, USER

Q = {"place": "Brera, Milan", "lat": 45.4719, "lon": 9.1881, "check_in": "2026-10-21", "check_out": "2026-10-24",
     "guests": 2, "rooms": 1}


async def _search(c, **over):
    r = await c.post("/v1/hotels/search", headers=USER, json={**Q, **over})
    assert r.status_code == 200, r.text
    return r.json()


async def _page(c, hotel_id, **over):
    return await c.get(f"/v1/hotels/{hotel_id}", headers=USER, params={**Q, **over})


async def _book(c, action="confirm", partner=None):
    res = await _search(c)
    hotel = next(h for h in res["hotels"] if len(h["partners"]) >= 2 and (not partner or partner in {p["id"] for p in h["partners"]}))
    page = (await _page(c, hotel["id"])).json()
    offer = next(o for g in page["rooms"] for o in g["offers"] if not partner or o["partner_id"] == partner)
    r = await c.post("/v1/checkout", headers=USER, json={"offer_id": offer["offer_id"]})
    assert r.status_code == 200, r.text
    out = r.json()
    url = urlparse(out["redirect_url"])
    link = {k: v[0] for k, v in parse_qs(url.query).items()}
    form = await c.get(f"{url.path}?{url.query}")
    assert form.status_code == 200 and "Filled in from Aether" in form.text
    ret = link["return_url"]
    r = await c.post(url.path, data={"action": action, "return_url": ret, "traveller": ["Ada Rossi"]})
    assert r.status_code == 303
    return out["session_id"], hotel, offer, link


async def test_search_queries_every_partner_and_merges_properties(client):
    res = await _search(client)
    assert {p["id"] for p in res["partners"]} == {"sandbox_stays", "sandbox_chain", "sandbox_bedbank"}
    assert all(p["status"] == "ok" for p in res["partners"]) and res["nights"] == 3
    hotels = res["hotels"]
    assert hotels and [h["best"]["total"] for h in hotels] == sorted(h["best"]["total"] for h in hotels)
    assert len({h["id"] for h in hotels}) == len(hotels)
    # Partners word names differently ("Aurora House", "AURORA HOUSE HOTEL"); each property is still one card.
    bases = [h["name"].lower().removesuffix(" hotel") for h in hotels]
    assert len(bases) == len(set(bases))
    assert any(len(h["partners"]) == 3 for h in hotels)
    for h in hotels:
        assert h["distance_km"] <= 5 and h["stars"] and h["photo"]["credit"]
        assert h["best"]["total"] == min(p["from_total"] for p in h["partners"])
    again = await _search(client)
    assert again["cached"] and [h["id"] for h in again["hotels"]] == [h["id"] for h in hotels]


async def test_hotel_page_has_content_photos_and_comparable_rooms(client):
    res = await _search(client)
    hotel = next(h for h in res["hotels"] if len(h["partners"]) == 3)
    r = await _page(client, hotel["id"])
    assert r.status_code == 200, r.text
    page = r.json()
    d = page["hotel"]
    assert d["description"] and d["amenities"] and d["house_rules"] and d["check_in_time"] and d["cancellation_summary"]
    assert len(d["sources"]) == 3 and d["sources"][0]["kind"] == "hotel_chain"
    assert all(p["credit"] for p in d["photos"])
    hosted = [p for p in d["photos"] if "/v1/hotels/photos/" in p["url"]]
    assert hosted and all("Bedbank" in p["credit"] for p in hosted)  # bed bank forbids hotlinking
    side_by_side = [g for g in page["rooms"] if len({o["partner_id"] for o in g["offers"]}) >= 2]
    assert side_by_side, "same room type from several partners is one group"
    for g in page["rooms"]:
        assert [o["total"] for o in g["offers"]] == sorted(o["total"] for o in g["offers"])
        for o in g["offers"]:
            assert o["total"] == round(o["price_per_night"] * 3, 2) or abs(o["total"] - o["price_per_night"] * 3) < 0.05
            assert o["cancellation"] and o["meal_plan"]
    assert (await _page(client, "h-doesnotexist")).status_code == 404


async def test_hosted_photo_copy_is_served_by_us(client, monkeypatch):
    fetched = []

    async def fake_fetch(url):
        fetched.append(url)
        return b"<svg/>", "image/svg+xml"

    monkeypatch.setattr(hotels_router, "fetch_source", fake_fetch)
    hotel = next(h for h in (await _search(client))["hotels"] if len(h["partners"]) == 3)
    page = (await _page(client, hotel["id"])).json()
    url = next(p["url"] for p in page["hotel"]["photos"] if "/v1/hotels/photos/" in p["url"])
    path = urlparse(url).path
    for _ in range(2):
        r = await client.get(path)
        assert r.status_code == 200 and r.content == b"<svg/>"
    assert len(fetched) == 1  # copied once, then served from our store


async def test_room_offer_opens_partner_with_stay_filled_and_returns_with_fee(client):
    session_id, hotel, offer, link = await _book(client)
    assert (link["check_in"], link["check_out"], link["guests"], link["rooms"]) == ("2026-10-21", "2026-10-24", "2", "1")
    assert link["room"] == offer["room_name"] and link["aid"] == "aether"
    b = (await client.get("/v1/bookings", headers=USER)).json()[0]
    assert b["mode"] == "hotels" and b["status"] == "confirmed" and b["confirmation_code"]
    assert b["price"] == offer["total"] and b["currency"] == offer["currency"]
    assert b["travellers"] == []  # guest data stays at the partner
    s = b["stay"]
    assert (s["hotel_id"], s["room_name"], s["nights"], s["guests"], s["rooms"]) == (hotel["id"], offer["room_name"], 3, 2, 1)
    if offer["partner_id"] == "sandbox_chain":  # the chain reports our fee later, never estimated
        assert b["commission"] is None
    else:
        assert b["fee_rate"] and b["commission"] == round(b["price"] * b["fee_rate"], 2)
        assert b["commission_status"] == "pending" and b["commission_currency"] == b["currency"]
    sess = (await client.get(f"/v1/checkout/{session_id}", headers=USER)).json()
    assert sess["state"] == "completed" and sess["offer"]["stay"]["hotel_name"] == hotel["name"]
    admin = (await client.get("/v1/admin/bookings?mode=hotels", headers=ADMIN)).json()
    assert [a["id"] for a in admin] == [b["id"]] and admin[0]["stay"]["room_name"] == offer["room_name"]


async def test_closed_tab_and_lost_webhook_still_lands(client):
    session_id, *_ = await _book(client, action="drop")
    assert (await client.get("/v1/bookings", headers=USER)).json() == []
    async with SessionLocal() as db:
        await db.execute(update(CheckoutSession).values(created_at=datetime.now(UTC) - timedelta(minutes=5)))
        await db.commit()
        assert await reconcile(db) == 1
    [b] = (await client.get("/v1/bookings", headers=USER)).json()
    assert b["mode"] == "hotels" and b["source"] == "status_api" and b["stay"]


async def test_partner_cancellation_follows_through(client):
    await _book(client)
    b = (await client.get("/v1/bookings", headers=USER)).json()[0]
    manage = urlparse(b["manage_url"]).path
    assert (await client.post(f"{manage}/cancel")).status_code == 303
    after = (await client.get(f"/v1/bookings/{b['id']}", headers=USER)).json()
    assert after["status"] == "cancelled" and after["stay"]


async def test_query_validation(client):
    assert (await client.post("/v1/hotels/search", headers=USER, json={**Q, "check_out": "2026-10-20"})).status_code == 422
    assert (await client.post("/v1/hotels/search", headers=USER, json={**Q, "guests": 1, "rooms": 2})).status_code == 422
    assert (await client.post("/v1/hotels/search", json=Q)).status_code == 401
    r = await client.post("/v1/search", headers=USER, json={"mode": "hotels", "start_date": "2026-10-21"})
    assert r.status_code == 422


async def test_fee_not_reported_yet_is_never_estimated(client):
    await _book(client, partner="sandbox_chain")
    [b] = (await client.get("/v1/bookings", headers=USER)).json()
    assert b["partner_id"] == "sandbox_chain" and b["price"]
    assert b["fee_rate"] is None and b["commission"] is None  # the chain reports our fee later
