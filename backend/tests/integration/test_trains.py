"""Trains: station boxes from the directory, direct-first results with judged connections,
seller checkout returning the ticket, live operator updates, and the Amtrak timetable."""

from app.domains.stations.directory import directory
from tests.conftest import ADMIN, USER

MILANO, ROMA, PARIS_LYON = "eu:8490", "eu:8544", "eu:4924"
NYP, BOS = "us-amtrak:NYP", "us-amtrak:BOS"


def _q(o, d, **kw):
    return {"mode": "trains", "origin_id": o, "destination_id": d, "start_date": "2026-10-22", "start_time": "07:00", **kw}


def test_directory_aliases_codes_and_canonical_names():
    d = directory()
    for q in ["Milano Centrale", "Milan Central", "MI Centrale", "8301700"]:
        assert d.search(q, 3)[0].id == MILANO, q
    assert d.search("NYP", 1)[0].id == NYP and d.search("Penn Station New York", 1)[0].id == NYP
    boston = d.search("Boston", 8)
    assert len({(s.city, s.country) for s in boston}) > 1  # homonyms: rows tell them apart by city / country / code
    assert d.search("Xyzzyville", 5) == []


async def test_station_routes_and_requests(client):
    r = await client.get("/v1/stations", params={"q": "milan central"})
    assert r.json()[0]["name"] == "Milano Centrale" and r.json()[0]["uic"] == "8301700"
    assert (await client.get(f"/v1/stations/{MILANO}")).json()["city"] == "Milano"
    assert (await client.get("/v1/stations/eu:nope")).status_code == 404
    assert (await client.post("/v1/stations/requests", headers=USER, json={"query": "Xyzzyville Halt"})).status_code == 201
    reqs = (await client.get("/v1/admin/station-requests", headers=ADMIN)).json()
    assert reqs[0]["query"] == "Xyzzyville Halt"


async def test_no_train_search_without_two_directory_stations(client):
    r = await client.post("/v1/search", headers=USER, json={"mode": "trains", "origin": "Milano", "destination": "Roma", "start_date": "2026-10-22"})
    assert r.status_code == 422
    r = await client.post("/v1/search", headers=USER, json=_q(MILANO, "eu:does-not-exist"))
    assert r.status_code == 422 and "not a station" in r.text


async def test_direct_first_then_judged_connections(client):
    res = (await client.post("/v1/search", headers=USER, json=_q(MILANO, PARIS_LYON))).json()
    offers = res["offers"]
    changes = [o["rail"]["changes"] for o in offers]
    assert changes == sorted(changes) and 0 in changes and 1 in changes
    for o in offers:
        rail = o["rail"]
        assert rail["legs"][0]["origin_id"] == MILANO and rail["legs"][-1]["destination_id"] == PARIS_LYON
        assert rail["travel_class"] in ("Standard", "First") and rail["refund_rule"] and o["fee"]["kind"] == "referral"
        for c in rail["connections"]:
            assert c["gap_min"] == c["minimum"] + (c["walk_min"] or 0) + c["buffer_min"]
            assert c["walk_note"] and c["status"] == ("tight" if c["buffer_min"] < 10 else "safe") and c["buffer_min"] >= 0
    assert res["partners"] == [p for p in res["partners"] if p["id"] == "sandbox_rail"]  # Amtrak hidden for a European trip


async def test_amtrak_real_timetable(client):
    res = (await client.post("/v1/search", headers=USER, json=_q(NYP, BOS))).json()
    assert res["offers"] and all(o["partner"]["id"] == "amtrak" and not o["partner"]["mock"] for o in res["offers"])
    o = res["offers"][0]
    assert o["price"] is None and o["checkout"] == "deep_link" and o["rail"]["seller"] == "Amtrak"
    assert o["rail"]["legs"][0]["origin_id"] == NYP and o["start"] >= "2026-10-22T07:00"


async def test_booking_returns_ticket_fee_and_live_updates(client):
    offer = next(o for o in (await client.post("/v1/search", headers=USER, json=_q(MILANO, ROMA, travellers=2))).json()["offers"]
                 if o["rail"]["refund_rule"].startswith("Free"))
    out = (await client.post("/v1/checkout", headers=USER, json={"offer_id": offer["id"]})).json()
    path = out["redirect_url"].removeprefix("http://api.test")
    page = (await client.get(path)).text
    assert "Apple Pay" in page  # this seller offers it
    ret = f"http://web.test/explore/return?session={out['session_id']}"
    await client.post(path.split("?")[0], data={"action": "confirm", "return_url": ret, "traveller": ["Ada Rossi", "Bo Chen"]})
    b = (await client.get(f"/v1/checkout/{out['session_id']}", headers=USER)).json()["booking"]
    t = b["ticket"]
    assert t["reference"] and t["coach"] and len(t["seat"].split(", ")) == 2 and t["wallet_url"] and t["pdf_url"]
    assert t["cancel_by"] == offer["start"] and t["payer"] == "You"
    assert b["rail"]["legs"][0]["origin_id"] == MILANO and b["price"] == offer["price"]
    assert b["fee_rate"] == 0.03 and b["commission"] == offer["fee"]["amount"] and b["commission_status"] == "pending"
    assert (await client.get(t["pdf_url"].removeprefix("http://api.test"))).status_code == 200
    r = await client.post(f"/v1/admin/bookings/{b['id']}/sandbox-rail", headers=ADMIN, json={"delay_min": 25, "platform": "7"})
    after = r.json()
    assert after["status"] == "changed" and after["ticket"]["delay_min"] == 25 and after["ticket"]["platform"] == "7"
    assert after["events"][-1]["note"] == "Operator feed: Delay 25 min · Platform 7"


async def test_amtrak_manual_confirmation(client):
    o = (await client.post("/v1/search", headers=USER, json=_q(NYP, BOS))).json()["offers"][0]
    out = (await client.post("/v1/checkout", headers=USER, json={"offer_id": o["id"]})).json()
    assert out["checkout"] == "deep_link" and "amtrak.com" in out["redirect_url"]
    b = (await client.post(f"/v1/checkout/{out['session_id']}/confirm", headers=USER,
                           json={"confirmation_code": "A1B2C3", "travellers": ["Ada Rossi"]})).json()["booking"]
    assert b["status"] == "confirmed" and b["confirmation_code"] == "A1B2C3" and b["source"] == "manual"
