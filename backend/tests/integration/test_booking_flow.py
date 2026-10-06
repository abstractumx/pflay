"""Search → partner checkout → booking back, through every path a booking can arrive by."""

from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import update

from app.db.models import CheckoutSession
from app.db.session import SessionLocal
from app.domains.booking.service import reconcile
from app.integrations.mock.partner import SIGNATURE_HEADER
from tests.conftest import ADMIN, USER

QUERIES = {
    "flights": {"origin": "MXP", "destination": "JFK"},
    "trains": {"origin_id": "eu:8490", "destination_id": "eu:8544"},  # Milano Centrale → Roma Termini
    "cars": {"car_mode": "rent", "city": "JFK Airport", "end_date": "2026-10-24"},
    "events": {"city": "New York", "end_date": "2026-10-23"},
}


async def _search(c, mode="trains", travellers=2):
    r = await c.post("/v1/search", headers=USER, json={"mode": mode, "start_date": "2026-10-21",
                                                       "travellers": travellers, **QUERIES[mode]})
    assert r.status_code == 200, r.text
    return r.json()


async def _checkout(c, mode="trains", action="confirm"):
    offer = (await _search(c, mode))["offers"][0]
    r = await c.post("/v1/checkout", headers=USER, json={"offer_id": offer["id"]})
    assert r.status_code == 200, r.text
    out = r.json()
    path = out["redirect_url"].removeprefix("http://api.test")
    page = await c.get(path)
    assert page.status_code == 200 and "SANDBOX" in page.text and "card" not in page.text.lower().replace("card data", "")
    ret = f"http://web.test/explore/return?session={out['session_id']}"
    r = await c.post(path.split("?")[0], data={"action": action, "return_url": ret, "traveller": ["Ada Rossi", "Bo Chen"]})
    assert r.status_code == 303
    return out["session_id"], offer


@pytest.mark.parametrize("mode", list(QUERIES))
async def test_search_returns_labeled_results_for_every_mode(client, mode):
    res = await _search(client, mode)
    assert res["offers"], mode
    assert all(o["mode"] == mode and o["partner"]["mock"] for o in res["offers"])
    assert res["partners"][0]["status"] == "ok"
    again = await _search(client, mode)
    assert again["cached"] and [o["id"] for o in again["offers"]] == [o["id"] for o in res["offers"]]


async def test_webhook_records_booking_in_dashboard(client):
    session_id, offer = await _checkout(client)
    bookings = (await client.get("/v1/bookings", headers=USER)).json()
    assert len(bookings) == 1
    b = bookings[0]
    assert b["status"] == "confirmed" and b["source"] == "webhook" and b["confirmation_code"]
    assert b["price"] == offer["price"] and [t["name"] for t in b["travellers"]] == ["Ada Rossi", "Bo Chen"]
    assert b["manage_url"] and b["cancel_url"] and b["cancellation_rules"]
    s = (await client.get(f"/v1/checkout/{session_id}", headers=USER)).json()
    assert s["state"] == "completed" and s["booking"]["id"] == b["id"]


async def test_lost_webhook_recovered_on_return(client):
    session_id, _ = await _checkout(client, action="drop")
    assert (await client.get("/v1/bookings", headers=USER)).json() == []
    s = (await client.get(f"/v1/checkout/{session_id}", headers=USER)).json()
    assert s["booking"]["status"] == "confirmed" and s["booking"]["source"] == "status_api"


async def test_lost_webhook_and_closed_tab_recovered_by_reconcile(client):
    session_id, _ = await _checkout(client, mode="events", action="drop")
    async with SessionLocal() as db:
        await db.execute(update(CheckoutSession).values(created_at=datetime.now(UTC) - timedelta(minutes=5)))
        await db.commit()
        assert await reconcile(db) == 1
    bookings = (await client.get("/v1/bookings", headers=USER)).json()
    assert len(bookings) == 1 and bookings[0]["mode"] == "events"


async def test_cancelled_checkout_stores_nothing(client):
    session_id, _ = await _checkout(client, action="cancel")
    r = await client.post(f"/v1/checkout/{session_id}/abandon", headers=USER, json={"outcome": "cancelled"})
    assert r.json()["state"] == "cancelled" and r.json()["booking"] is None
    assert (await client.get("/v1/bookings", headers=USER)).json() == []


async def test_bad_signature_rejected_and_replay_ignored(client):
    await _checkout(client)
    body = client.sent[0]
    r = await client.post("/v1/webhooks/sandbox_rail", content=body, headers={SIGNATURE_HEADER: "0" * 64})
    assert r.status_code == 401
    good = await client.post("/v1/webhooks/sandbox_rail", content=body,
                             headers={SIGNATURE_HEADER: __import__("app.integrations.mock.partner", fromlist=["sign"]).sign(body)})
    assert good.status_code == 200
    b = (await client.get("/v1/bookings", headers=USER)).json()[0]
    assert len(b["events"]) == 1  # replay of the same partner event adds nothing


async def test_partner_status_changes_follow_through(client):
    await _checkout(client, mode="trains")
    bid = (await client.get("/v1/bookings", headers=USER)).json()[0]["id"]
    for status in ["changed", "cancelled", "refunded"]:
        r = await client.post(f"/v1/admin/bookings/{bid}/sandbox-status", headers=ADMIN, json={"status": status})
        assert r.status_code == 200 and r.json()["status"] == status
    b = (await client.get(f"/v1/bookings/{bid}", headers=USER)).json()
    assert [e["status"] for e in b["events"]] == ["confirmed", "changed", "cancelled", "refunded"]


async def test_cancel_at_partner_manage_page(client):
    await _checkout(client, mode="events")
    b = (await client.get("/v1/bookings", headers=USER)).json()[0]
    manage = b["manage_url"].removeprefix("http://api.test")
    assert (await client.get(manage)).status_code == 200
    r = await client.post(f"{manage}/cancel")
    assert r.status_code == 303
    assert (await client.get(f"/v1/bookings/{b['id']}", headers=USER)).json()["status"] == "cancelled"


async def test_bookings_scoped_to_user_and_admin_sees_all(client):
    await _checkout(client)
    bid = (await client.get("/v1/bookings", headers=USER)).json()[0]["id"]
    other = {"X-Dev-User": "mallory"}
    assert (await client.get("/v1/bookings", headers=other)).json() == []
    assert (await client.get(f"/v1/bookings/{bid}", headers=other)).status_code == 404
    assert (await client.get("/v1/admin/bookings", headers=other)).status_code == 403
    admin = (await client.get("/v1/admin/bookings?status=confirmed", headers=ADMIN)).json()
    assert [b["id"] for b in admin] == [bid] and admin[0]["user_id"] == "alice"


async def test_expired_offer_cannot_be_booked(client):
    r = await client.post("/v1/checkout", headers=USER, json={"offer_id": "sandbox_rail:nope"})
    assert r.status_code == 410


async def test_requires_dev_user(client):
    r = await client.post("/v1/search", json={"mode": "trains", "start_date": "2026-10-21"})
    assert r.status_code == 401
