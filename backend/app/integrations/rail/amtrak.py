"""Amtrak: real trains from the published GTFS timetable (scripts/build_stations.py), for US and
cross-border stations. GTFS has no fares and no platforms: prices are shown at Amtrak, and the
traveller confirms the booking on return (Amtrak sends Aether no callback).
"""

import gzip
import json
from datetime import date, datetime, timedelta
from functools import lru_cache
from pathlib import Path

from app.domains.stations.directory import directory
from app.integrations.base import CheckoutStart, Offer, Partner, RailDetails, RailLeg, SearchQuery
from app.integrations.rail.common import connection

DATA = Path(__file__).resolve().parents[2] / "data" / "amtrak_timetable.json.gz"
PET_RULE = "Small cats and dogs up to 20 lb with carrier, trips up to 7 h, fee applies (check Amtrak's pet policy)"
MAX_CHANGE_MIN = 180


@lru_cache
def _timetable() -> dict:
    t = json.load(gzip.open(DATA, "rt"))
    by_stop: dict[str, list[int]] = {}
    for i, trip in enumerate(t["trips"]):
        for stop, _, _ in trip["stops"]:
            by_stop.setdefault(stop, []).append(i)
    t["by_stop"] = by_stop
    return t


def _runs(service: str, day: date) -> bool:
    t = _timetable()
    ymd = day.strftime("%Y%m%d")
    exc = t["exceptions"].get(service, {}).get(ymd)
    if exc:
        return exc == "1"
    c = t["calendar"].get(service)
    return bool(c and c["start"] <= ymd <= c["end"] and c["days"][day.weekday()] == "1")


def _at(day: date, hhmm: str) -> str | None:
    parts = hhmm.split(":")  # "5:30:00", "25:10:00" (after midnight); empty when the stop has no time
    if len(parts) < 2 or not parts[0]:
        return None
    h, m = int(parts[0]), int(parts[1])
    return (datetime.combine(day, datetime.min.time()) + timedelta(hours=h, minutes=m)).strftime("%Y-%m-%dT%H:%M")


def _legs_between(origin: str, dest: str, day: date) -> list[RailLeg]:
    t, d = _timetable(), directory()
    out = []
    for i in set(t["by_stop"].get(origin, [])) & set(t["by_stop"].get(dest, [])):
        trip = t["trips"][i]
        codes = [s[0] for s in trip["stops"]]
        a, b = codes.index(origin), codes.index(dest)
        if a >= b or not _runs(trip["service"], day):
            continue
        o, de = d.get(f"us-amtrak:{origin}"), d.get(f"us-amtrak:{dest}")
        dep, arr = _at(day, trip["stops"][a][2]), _at(day, trip["stops"][b][1])
        if not dep or not arr:
            continue
        out.append(RailLeg(operator="Amtrak", number=f"{trip['route']} {trip['number']}".strip(), origin_id=o.id, origin=o.name,
                           destination_id=de.id, destination=de.name, depart=dep, arrive=arr))
    return sorted(out, key=lambda leg: leg.depart)


class AmtrakTimetable(Partner):
    id = "amtrak"
    name = "Amtrak timetable"
    modes = ("trains",)
    has_webhooks = False

    async def search(self, q: SearchQuery) -> list[Offer]:
        if not (q.origin_id or "").startswith("us-amtrak:") or not (q.destination_id or "").startswith("us-amtrak:"):
            return []
        o, de = q.origin_id.split(":", 1)[1], q.destination_id.split(":", 1)[1]
        day = date.fromisoformat(q.start_date)
        after = f"{q.start_date}T{q.start_time or '00:00'}"
        offers = [self._offer([leg], []) for leg in _legs_between(o, de, day) if leg.depart >= after]
        if len(offers) < 3:  # one change through any station both trips serve
            offers += self._one_change(o, de, day, after)
        return sorted(offers, key=lambda o: (o.rail.changes, o.start or ""))[:12]  # direct first, then connections

    def _one_change(self, o: str, de: str, day: date, after: str) -> list[Offer]:
        t, d = _timetable(), directory()
        found = []
        for i in t["by_stop"].get(o, []):
            trip = t["trips"][i]
            codes = [s[0] for s in trip["stops"]]
            if not _runs(trip["service"], day) or de in codes:
                continue
            for hub in codes[codes.index(o) + 1:]:
                first = next((leg for leg in _legs_between(o, hub, day) if leg.number.endswith(trip["number"]) and leg.depart >= after), None)
                if not first:
                    continue
                for second in _legs_between(hub, de, day):
                    gap = (datetime.fromisoformat(second.depart) - datetime.fromisoformat(first.arrive)).total_seconds() / 60
                    if 15 <= gap <= MAX_CHANGE_MIN:
                        found.append(self._offer([first, second], [connection(first, second, d.get(f"us-amtrak:{hub}"))]))
                        break
        unique = {(o.start, o.subtitle): o for o in sorted(found, key=lambda x: -x.rail.connections[0].buffer_min)}
        return sorted(unique.values(), key=lambda x: x.end or "")[:5]

    def _offer(self, legs: list[RailLeg], conns) -> Offer:
        dur = int((datetime.fromisoformat(legs[-1].arrive) - datetime.fromisoformat(legs[0].depart)).total_seconds() // 60)
        return Offer(
            id=f"amtrak:{'+'.join(leg.number for leg in legs)}:{legs[0].depart}", partner_ref="|".join(leg.number for leg in legs),
            mode="trains", partner=self.info, provider="Amtrak", title="Amtrak", subtitle=" → ".join(leg.number for leg in legs),
            price=None, currency="USD", start=legs[0].depart, end=legs[-1].arrive, origin=legs[0].origin,
            destination=legs[-1].destination, duration_min=dur, stops=len(legs) - 1, availability="Timetable · fares at Amtrak",
            refundable=None, checkout="deep_link",
            rail=RailDetails(legs=legs, connections=conns, changes=len(legs) - 1, travel_class="Coach (fares at Amtrak)",
                             refund_rule="Set by the fare you choose at Amtrak", seller="Amtrak", apple_pay=False,
                             pet_rule=PET_RULE, luggage_rule="2 personal items + 2 carry-ons; checked bags on some routes"),
        )

    async def start_checkout(self, offer: Offer, session_id: str, return_url: str) -> CheckoutStart:
        return CheckoutStart(redirect_url="https://www.amtrak.com/tickets/departure.html", partner_session_ref=offer.partner_ref)
