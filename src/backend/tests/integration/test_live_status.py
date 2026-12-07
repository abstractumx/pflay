"""Followed segments (identifiers only), the sandbox status feed, the polling worker's events, expiry, the rail
seller's feed through the booking, and incident candidates from those events (ADR 0018)."""

import asyncio
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from app.core.cache import cache
from app.core.config import get_settings
from app.db.models import Booking, TripSegment
from app.db.session import SessionLocal
from app.domains.trips import service as trips_service
from app.integrations.mock import status as sandbox_status
from app.main import app
from app.workers import live_status as live_worker
from tests.conftest import ADMIN, USER

BOB = {"X-Dev-User": "bob"}
# Always ahead of the real clock: a segment that has already ended is refused (422), and the sandbox feed's phase
# follows the clock. Offsets are written out, as a client sends them.
DAY = datetime.now(UTC).date() + timedelta(days=30)
NEXT = DAY + timedelta(days=1)
ROME = ZoneInfo("Europe/Rome")


def at(day: date, hm: str, offset: str = "") -> str:
    return f"{day.isoformat()}T{hm}{offset}"


FLIGHT = {"mode": "flight", "carrier": "az", "number": "610", "origin": "mxp", "destination": "JFK",
          "departs_at": at(DAY, "11:05", "+01:00"), "arrives_at": at(DAY, "14:10", "-04:00"), "trip_key": "trip-ny"}
FLIGHT_LANDS = datetime.fromisoformat(FLIGHT["arrives_at"]).astimezone(UTC)  # 18:10 UTC on DAY
TRAIN = {"mode": "train", "carrier": "FR", "number": "9615", "origin": "eu:8490", "destination": "eu:8544",
         "departs_at": at(NEXT, "07:10", "+01:00"), "arrives_at": at(NEXT, "10:20", "+01:00"), "trip_key": "trip-ny"}


async def _poll():
    """One worker pass with polling on. Returns (feeds, events)."""
    return (await live_worker.tick(poll=True))[1:]


def test_segment_table_holds_identifiers_only():
    cols = set(TripSegment.__table__.columns.keys())
    assert cols == {"id", "user_id", "trip_key", "mode", "carrier", "number", "service_date", "origin", "destination",
                    "departs_at", "arrives_at", "booking_id", "expires_at", "created_at"}  # widening this needs an ADR


async def test_follow_validate_and_scope(client):
    r = await client.post("/v1/trips/segments", headers=USER, json=FLIGHT)
    assert r.status_code == 201
    seg = r.json()
    assert (seg["carrier"], seg["number"], seg["origin"], seg["service_date"]) == ("AZ", "610", "MXP", DAY.isoformat())
    expires = FLIGHT_LANDS + timedelta(hours=12)  # arrival 18:10 UTC + 12 h grace
    assert seg["expires_at"].startswith(expires.strftime("%Y-%m-%dT%H:%M"))
    again = await client.post("/v1/trips/segments", headers=USER, json={**FLIGHT, "arrives_at": at(DAY, "14:30", "-04:00")})
    assert again.status_code == 200 and again.json()["id"] == seg["id"] and again.json()["arrives_at"].startswith(at(DAY, "14:30"))
    for extra in ({"seat": "4A"}, {"passenger": "Ada Rossi"}, {"note": "window"}, {"price": 612.4}):
        assert (await client.post("/v1/trips/segments", headers=USER, json={**FLIGHT, **extra})).status_code == 422, extra
    for bad in ({"origin": "Milano"}, {"number": "six"}, {"arrives_at": at(DAY, "10:00", "+01:00")},
                {"departs_at": at(DAY, "11:05")}, {"trip_key": "My trip to New York"}):
        assert (await client.post("/v1/trips/segments", headers=USER, json={**FLIGHT, **bad})).status_code == 422, bad
    ended = {**FLIGHT, "departs_at": "2026-01-10T11:05+01:00", "arrives_at": "2026-01-10T14:10-05:00"}
    assert (await client.post("/v1/trips/segments", headers=USER, json=ended)).status_code == 422
    assert (await client.post("/v1/trips/segments", headers=USER, json={**TRAIN, "origin": "eu:nope"})).status_code == 422
    assert (await client.get(f"/v1/trips/segments/{seg['id']}", headers=BOB)).status_code == 404
    assert (await client.get(f"/v1/live/segments/{seg['id']}", headers=BOB)).status_code == 404
    assert [s["id"] for s in (await client.get("/v1/trips/segments", headers=USER)).json()] == [seg["id"]]
    assert (await client.get("/v1/trips/segments", headers=BOB)).json() == []


async def test_sandbox_feed_events_and_candidates(client):
    seg = (await client.post("/v1/trips/segments", headers=USER, json=FLIGHT)).json()
    live = (await client.get(f"/v1/live/segments/{seg['id']}", headers=USER)).json()
    assert live["provider"] == {"id": "sandbox_status", "name": "Status sandbox", "mock": True}
    status = live["status"]
    assert status["phase"] == "scheduled" and status["provider"]["mock"] and status["departure"]["gate"]
    assert live["events"] == []
    gate = status["departure"]["gate"]

    assert (await client.post(f"/v1/admin/live/segments/{seg['id']}/sandbox", json={"gate": "Z9"})).status_code == 403
    r = await client.post(f"/v1/admin/live/segments/{seg['id']}/sandbox", headers=ADMIN, json={"gate": "Z9", "delay_min": 25})
    events = r.json()["events"]
    assert {e["kind"] for e in events} == {"gate_change", "delay"}
    change = next(e for e in events if e["kind"] == "gate_change")
    assert change["before"].endswith(gate) and change["after"].endswith("Z9") and change["provider"]["mock"]
    assert change["segment_id"] == seg["id"]
    assert r.json()["status"]["departure"]["estimated"] == at(DAY, "11:30", "+01:00")
    await client.post(f"/v1/admin/live/segments/{seg['id']}/sandbox", headers=ADMIN, json={"cancelled": True})
    assert (await client.post(f"/v1/admin/live/segments/{seg['id']}/sandbox", headers=ADMIN, json={"platform": "4"})).status_code == 422

    feed = (await client.get("/v1/live/events", headers=USER)).json()
    assert [e["kind"] for e in feed][0] == "cancellation" and len(feed) == 3 and all(e["segment_id"] == seg["id"] for e in feed)
    later = (await client.get("/v1/live/events", headers=USER, params={"since": feed[0]["observed_at"]})).json()
    assert later == []
    assert (await client.get("/v1/live/events", headers=BOB)).json() == []

    cands = (await client.post("/v1/incidents/classify", headers=USER, json={"events": feed})).json()
    by_kind = {e["kind"]: c for e, c in zip(feed, cands)}
    assert by_kind["cancellation"]["outcome"] == "incident" and by_kind["cancellation"]["eu261"]
    assert by_kind["gate_change"]["outcome"] == "client_decides" and by_kind["delay"]["outcome"] == "client_decides"
    est = (await client.post("/v1/incidents/eu261", headers=USER, json={
        "origin_country": "IT", "destination_country": "US", "eu_carrier": True, "distance_km": 6410,
        "disruption": "cancellation", "notice_days": 0})).json()
    assert est["estimate"] and est["compensation_eur"] == 600 and "not legal advice" in est["disclaimer"]
    assert (await client.post("/v1/incidents/eu261", headers=USER, json={
        "origin_country": "IT", "destination_country": "US", "eu_carrier": True, "disruption": "delay"})).status_code == 422


async def test_worker_shares_feeds_moves_with_the_clock_and_purges(client, monkeypatch):
    mine = (await client.post("/v1/trips/segments", headers=USER, json=FLIGHT)).json()
    (await client.post("/v1/trips/segments", headers=BOB, json=FLIGHT)).json()
    train = (await client.post("/v1/trips/segments", headers=USER, json=TRAIN)).json()
    assert await _poll() == (2, 0)  # two people on AZ 610 share one feed
    platform = (await client.get(f"/v1/live/segments/{train['id']}", headers=USER)).json()["status"]["departure"]["platform"]
    await client.post(f"/v1/admin/live/segments/{train['id']}/sandbox", headers=ADMIN, json={"platform": "99"})
    [e] = (await client.get(f"/v1/live/segments/{train['id']}", headers=USER)).json()["events"]
    assert (e["kind"], e["before"], e["after"], e["mode"]) == ("platform_change", platform, "99", "train")
    assert (await client.post(f"/v1/admin/live/segments/{train['id']}/sandbox", headers=ADMIN, json={"gate": "A1"})).status_code == 422

    landed = FLIGHT_LANDS + timedelta(minutes=20)  # 20 min after the scheduled arrival
    monkeypatch.setattr(sandbox_status, "now", lambda: landed)
    feeds, found = await _poll()
    assert found == 1
    view = (await client.get(f"/v1/live/segments/{mine['id']}", headers=USER)).json()
    assert view["status"]["phase"] == "arrived" and view["status"]["arrival"]["belt"]
    assert view["events"][0]["kind"] == "baggage_belt"
    assert (await client.get("/v1/live/segments", headers=BOB)).json()[0]["events"][0]["kind"] == "baggage_belt"
    refreshed = (await client.post(f"/v1/live/segments/{mine['id']}/refresh", headers=USER)).json()
    assert refreshed["status"]["phase"] == "arrived" and len(refreshed["events"]) == 1

    later = FLIGHT_LANDS + timedelta(hours=12, minutes=50)  # flight + 12 h passed; the train ends tonight
    monkeypatch.setattr(trips_service, "utcnow", lambda: later)
    assert (await client.get(f"/v1/trips/segments/{mine['id']}", headers=USER)).status_code == 404
    await _poll()
    async with SessionLocal() as db:
        assert await db.get(TripSegment, mine["id"]) is None and await db.get(TripSegment, train["id"]) is not None


async def test_ended_segments_are_deleted_with_polling_off(client, monkeypatch):
    assert not get_settings().live_status_enabled  # tests run with polling off (conftest)
    started = asyncio.Event()

    async def loop():
        started.set()

    monkeypatch.setattr(live_worker, "run_forever", loop)
    async with app.router.lifespan_context(app):  # the loop starts anyway: it is what deletes ended segments
        await asyncio.wait_for(started.wait(), 1)

    seg = (await client.post("/v1/trips/segments", headers=USER, json=FLIGHT)).json()
    keep = (await client.post("/v1/trips/segments", headers=USER, json=TRAIN)).json()
    monkeypatch.setattr(trips_service, "utcnow", lambda: FLIGHT_LANDS + timedelta(hours=12, minutes=1))
    assert await live_worker.tick(get_settings().live_status_enabled) == (1, 0, 0)  # one deleted, nothing polled
    async with SessionLocal() as db:
        assert await db.get(TripSegment, seg["id"]) is None and await db.get(TripSegment, keep["id"]) is not None


async def test_delete_segment_and_trip(client):
    a = (await client.post("/v1/trips/segments", headers=USER, json=FLIGHT)).json()
    b = (await client.post("/v1/trips/segments", headers=USER, json=TRAIN)).json()
    other = (await client.post("/v1/trips/segments", headers=USER, json={**FLIGHT, "number": "611", "trip_key": "trip-2"})).json()
    assert (await client.delete(f"/v1/trips/segments/{a['id']}", headers=BOB)).status_code == 404
    assert (await client.delete(f"/v1/trips/segments/{a['id']}", headers=USER)).status_code == 204
    assert (await client.delete("/v1/trips/trip-ny", headers=USER)).json() == {"deleted": 1}
    left = (await client.get("/v1/trips/segments", headers=USER)).json()
    assert [s["id"] for s in left] == [other["id"]] and b["id"] not in {s["id"] for s in left}


async def _book_train(client) -> dict:
    q = {"mode": "trains", "origin_id": "eu:8490", "destination_id": "eu:8544", "start_date": NEXT.isoformat(), "start_time": "07:00"}
    offer = (await client.post("/v1/search", headers=USER, json=q)).json()["offers"][0]
    out = (await client.post("/v1/checkout", headers=USER, json={"offer_id": offer["id"]})).json()
    path = out["redirect_url"].removeprefix("http://api.test").split("?")[0]
    await client.post(path, data={"action": "confirm", "return_url": "http://web.test/explore/return", "traveller": ["Ada Rossi"]})
    return (await client.get(f"/v1/checkout/{out['session_id']}", headers=USER)).json()["booking"]


async def test_booked_train_reads_the_sellers_feed(client):
    b = await _book_train(client)
    r = await client.post("/v1/trips/segments/from-booking", headers=USER, json={"booking_id": b["id"], "trip_key": "trip-ny"})
    assert r.status_code == 201
    segs = r.json()
    legs = b["rail"]["legs"]
    assert len(segs) == len(legs) and all(s["booking_id"] == b["id"] and s["mode"] == "train" for s in segs)
    first = segs[0]
    assert first["origin"] == legs[0]["origin_id"] and f"{first['carrier']} {first['number']}" == legs[0]["number"]
    dep = datetime.fromisoformat(legs[0]["depart"]).replace(tzinfo=ROME)  # station time zone, +01:00 or +02:00 (DST)
    assert first["departs_at"] == dep.isoformat(timespec="minutes")
    assert (await client.post("/v1/trips/segments/from-booking", headers=BOB, json={"booking_id": b["id"]})).status_code == 404

    live = (await client.get(f"/v1/live/segments/{first['id']}", headers=USER)).json()
    assert live["status"]["provider"]["id"] == "sandbox_rail" and live["status"]["provider"]["mock"]
    assert live["status"]["departure"]["platform"] == b["ticket"]["platform"]
    assert (await client.post(f"/v1/admin/live/segments/{first['id']}/sandbox", headers=ADMIN, json={"platform": "1"})).status_code == 404

    await client.post(f"/v1/admin/bookings/{b['id']}/sandbox-rail", headers=ADMIN, json={"delay_min": 25, "platform": "21"})
    events = (await client.post(f"/v1/live/segments/{first['id']}/refresh", headers=USER)).json()["events"]
    assert {e["kind"] for e in events} == {"delay", "platform_change"}
    assert next(e for e in events if e["kind"] == "platform_change")["after"] == "21"
    assert next(e for e in events if e["kind"] == "delay")["delay_min"] == 25

    await client.post(f"/v1/admin/bookings/{b['id']}/sandbox-status", headers=ADMIN, json={"status": "cancelled"})
    await _poll()
    assert (await client.get(f"/v1/live/segments/{first['id']}", headers=USER)).json()["events"][0]["kind"] == "cancellation"

    # The seller's feed no longer answers for this leg (the booking's legs changed): the label still comes from the
    # seller, so a sandbox seller stays mock instead of falling back to an unlabelled feed.
    async with SessionLocal() as db:
        row = await db.get(Booking, b["id"])
        row.rail = {**row.rail, "legs": [{**leg, "origin_id": "eu:0"} for leg in row.rail["legs"]]}
        await db.commit()
    cache._mem.clear()
    quiet = (await client.get(f"/v1/live/segments/{first['id']}", headers=USER)).json()
    assert quiet["status"] is None and quiet["provider"]["id"] == "sandbox_rail" and quiet["provider"]["mock"] is True
