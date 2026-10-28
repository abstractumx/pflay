"""Art bought on a trip: galleries at the destination, payment at the gallery, invoice and certificate
back, carry or insured shipping, courier updates."""

from tests.conftest import ADMIN, USER

ART = {"mode": "art", "city": "New York", "start_date": "2026-10-22"}


async def _buy(c, pick, delivery):
    offers = (await c.post("/v1/search", headers=USER, json=ART)).json()["offers"]
    o = next(x for x in offers if pick(x))
    out = (await c.post("/v1/checkout", headers=USER, json={"offer_id": o["id"]})).json()
    path = out["redirect_url"].removeprefix("http://api.test")
    page = (await c.get(path)).text
    assert "Ship insured" in page and ("Carry it home" in page) == o["art"]["carry_ok"]
    ret = f"http://web.test/explore/return?session={out['session_id']}"
    await c.post(path.split("?")[0], data={"action": "confirm", "return_url": ret, "traveller": ["Sebastiano Moretti"], "delivery": delivery})
    return o, (await c.get(f"/v1/checkout/{out['session_id']}", headers=USER)).json()["booking"]


async def test_venues_and_works(client):
    venues = (await client.get("/v1/art/venues", params={"city": "New York"})).json()
    assert {v["kind"] for v in venues} == {"Gallery", "Art fair", "Museum shop"} and all(v["sandbox"] for v in venues)
    assert (await client.get("/v1/art/venues", params={"city": "Nowhere"})).json() == []
    offers = (await client.post("/v1/search", headers=USER, json=ART)).json()["offers"]
    assert offers and all(o["mode"] == "art" and o["art"]["gallery"] and o["art"]["weight_kg"] > 0 for o in offers)
    assert any(o["art"]["carry_ok"] for o in offers) and any(not o["art"]["carry_ok"] for o in offers)
    assert all(o["fee"]["kind"] == "referral" and not o["fee"]["added_to_price"] for o in offers)


async def test_shipped_purchase_with_courier_updates(client):
    o, b = await _buy(client, lambda x: not x["art"]["carry_ok"], "ship")
    art = b["art"]
    assert art["shipping"]["method"] == "ship" and art["shipping"]["tracking"] and art["shipping"]["status"] == "preparing"
    assert art["invoice_url"] and art["certificate_url"] and b["price"] == o["price"] + o["art"]["ship_price"]
    assert b["commission"] == o["fee"]["amount"] and b["commission_status"] == "pending"
    assert (await client.get(art["invoice_url"].removeprefix("http://api.test"))).status_code == 200
    for status, booking_status in [("shipped", "confirmed"), ("damaged", "changed")]:
        r = (await client.post(f"/v1/admin/bookings/{b['id']}/sandbox-art", headers=ADMIN, json={"status": status})).json()
        assert r["art"]["shipping"]["status"] == status and r["status"] == booking_status


async def test_carried_purchase_has_no_courier(client):
    o, b = await _buy(client, lambda x: x["art"]["carry_ok"], "carry")
    assert b["art"]["shipping"]["method"] == "carry" and b["price"] == o["price"]
    r = await client.post(f"/v1/admin/bookings/{b['id']}/sandbox-art", headers=ADMIN, json={"status": "shipped"})
    assert r.status_code == 404
