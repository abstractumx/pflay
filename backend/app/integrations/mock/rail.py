"""Sandbox rail seller for European stations (a stand-in for Trainline, Rail Europe or a carrier site).

Trains are generated between real directory stations: plausible operators, numbers, times from
distance, direct trains first, connections through the main station nearest the midpoint, with
platforms so the change shows a walk. Every offer is labelled Sandbox. Checkout is the seller's
hosted page (Apple Pay shown because this seller "offers" it); the booking comes back by webhook
with ticket reference, coach, seat, Wallet and PDF links and the cancellation deadline.
"""

import random
import secrets
from datetime import datetime, timedelta
from functools import lru_cache

from fastapi import HTTPException

from app.core.config import get_settings
from app.domains.stations.directory import Station, directory
from app.integrations.base import FeeQuote, Offer, PartnerBooking, RailDetails, RailLeg, SearchQuery, TicketDetails
from app.integrations.mock.partner import MockPartner, _bookings, _rng
from app.integrations.rail.common import cancel_deadline, connection, km, minimum_transfer, walk_between

OPERATORS = {"IT": [("Trenitalia", "FR"), ("Italo", "ITA")], "FR": [("SNCF", "TGV"), ("OUIGO", "OUIGO")], "DE": [("DB", "ICE")],
             "CH": [("SBB", "IC")], "AT": [("ÖBB", "RJX")], "ES": [("Renfe", "AVE"), ("iryo", "IRYO")], "NL": [("NS", "IC")],
             "BE": [("SNCB", "IC")], "GB": [("Avanti West Coast", "AV"), ("LNER", "LN")], "PT": [("CP", "AP")]}
CURRENCY = {"GB": "GBP", "CH": "CHF", "SE": "SEK", "NO": "NOK", "DK": "DKK", "PL": "PLN", "CZ": "CZK", "HU": "HUF"}
REFUND = ["Non-refundable", "Refund with a 10 fee until 1 h before departure", "Free refund until departure"]
SANDBOX_FEE_RATE = 0.03  # sandbox only; a real seller quotes its own referral terms


@lru_cache
def _main_stations() -> list[Station]:
    # Change stations: main stations known to at least four operators (a proxy for a real hub).
    return [s for s in directory().stations if s.main and s.id.startswith("eu:") and len(s.codes) >= 4]


def _hub(a: Station, b: Station) -> Station | None:
    mid_lat, mid_lon = (a.lat + b.lat) / 2, (a.lon + b.lon) / 2
    probe = Station(**{**a.model_dump(), "lat": mid_lat, "lon": mid_lon})
    candidates = [s for s in _main_stations() if s.id not in (a.id, b.id) and km(a, s) > 40 and km(s, b) > 40]
    return min(candidates, key=lambda s: km(probe, s), default=None)


def _minutes(distance: float) -> int:
    speed = 90 if distance < 120 else 190 if distance < 700 else 210
    return round(distance * 1.15 / speed * 60 + 8)


class RailSandbox(MockPartner):
    def __init__(self) -> None:
        super().__init__("sandbox_rail", "Rail sandbox", "trains")

    async def search(self, q: SearchQuery) -> list[Offer]:
        d = directory()
        a, b = d.get(q.origin_id or ""), d.get(q.destination_id or "")
        if not a or not b or not a.id.startswith("eu:") or not b.id.startswith("eu:"):
            return []
        if a.id == b.id:
            raise HTTPException(422, "From and To are the same station")
        r = _rng(q, self.id)
        dist = km(a, b)
        start = datetime.fromisoformat(f"{q.start_date}T{q.start_time or '06:00'}")
        offers: list[Offer] = []
        if dist < 1100 and (a.country == b.country or dist < 800):
            for i in range(r.randint(3, 5)):
                dep = start + timedelta(minutes=r.randint(0, 50) + i * r.randint(70, 150))
                leg = self._leg(r, a, b, dep, _minutes(dist))
                offers += self._offers(r, q, [leg], [], i)
        hub = _hub(a, b) if dist > 200 else None
        if hub:
            for i in range(r.randint(2, 3)):
                dep = start + timedelta(minutes=r.randint(10, 60) + i * r.randint(90, 180))
                first = self._leg(r, a, hub, dep, _minutes(km(a, hub)))
                second = self._leg(r, hub, b, datetime.fromisoformat(first.arrive), _minutes(km(hub, b)))
                walk, _ = walk_between(first.platform_to, second.platform_from)
                gap = minimum_transfer(hub) + (walk or 0) + r.choice([3, 6, 14, 25, 40])  # tight (< 10 min buffer) or safe
                second = self._leg(r, hub, b, datetime.fromisoformat(first.arrive) + timedelta(minutes=gap), _minutes(km(hub, b)))
                second.platform_from = first.platform_to if r.random() < 0.2 else second.platform_from
                offers += self._offers(r, q, [first, second], [connection(first, second, hub)], 10 + i)
        if not offers:
            raise HTTPException(422, "No rail link found between these stations in the sandbox")
        return sorted(offers, key=lambda o: (o.rail.changes, o.start or ""))  # direct first, then connections

    def _leg(self, r: random.Random, a: Station, b: Station, dep: datetime, minutes: int) -> RailLeg:
        operator, prefix = r.choice(OPERATORS.get(a.country, [("Regional operator", "IC")]))
        return RailLeg(operator=operator, number=f"{prefix} {r.randint(100, 9899)}", origin_id=a.id, origin=a.name,
                       destination_id=b.id, destination=b.name, depart=dep.strftime("%Y-%m-%dT%H:%M"),
                       arrive=(dep + timedelta(minutes=minutes)).strftime("%Y-%m-%dT%H:%M"),
                       platform_from=str(r.randint(1, 18)), platform_to=str(r.randint(1, 18)))

    def _offers(self, r: random.Random, q: SearchQuery, legs: list[RailLeg], conns, i: int) -> list[Offer]:
        d = directory()
        dist = sum(km(d.get(leg.origin_id), d.get(leg.destination_id)) for leg in legs)
        currency = CURRENCY.get(d.get(legs[0].origin_id).country, "EUR")
        base = max(9.0, dist * 0.12 * r.uniform(0.8, 1.3)) * q.travellers
        dur = int((datetime.fromisoformat(legs[-1].arrive) - datetime.fromisoformat(legs[0].depart)).total_seconds() // 60)
        out = []
        for cls, mult in (("Standard", 1.0), ("First", 1.55)):
            price = round(base * mult, 2)
            rule = REFUND[2] if cls == "First" else r.choice(REFUND[:2])
            ops = sorted({leg.operator for leg in legs})
            out.append(Offer(
                id=f"{self.id}:{'+'.join(leg.number for leg in legs).replace(' ', '')}-{cls}-{i}-{r.randint(1000, 9999)}",
                partner_ref=f"{'+'.join(leg.number for leg in legs)}|{cls}", mode="trains", partner=self.info,
                provider=" + ".join(ops), title=" · ".join(ops), subtitle=" → ".join(leg.number for leg in legs),
                price=price, currency=currency, start=legs[0].depart, end=legs[-1].arrive, origin=legs[0].origin,
                destination=legs[-1].destination, duration_min=dur, stops=len(legs) - 1,
                availability=r.choice(["Available", "Few seats left"]), refundable=not rule.startswith("Non"), checkout="hosted",
                rail=RailDetails(legs=legs, connections=conns, changes=len(legs) - 1, travel_class=cls,
                                 refund_rule=rule.replace("10 fee", f"{ {'EUR': '€', 'GBP': '£'}.get(currency, currency + ' ')}10 fee"),
                                 seller="Rail sandbox", apple_pay=True, live=True,
                                 pet_rule="Small pets in a carrier travel free; larger dogs on a lead need a ticket (sandbox rule)",
                                 luggage_rule="2 bags per traveller, stowed above the seat (sandbox rule)"),
                fee=FeeQuote(kind="referral", rate=SANDBOX_FEE_RATE, amount=round(price * SANDBOX_FEE_RATE, 2), currency=currency,
                             added_to_price=False, note="Paid to Aether by the seller; not added to your fare (sandbox rate)"),
            ))
        return out

    def confirm(self, session_id: str, offer: Offer, travellers: list[dict]) -> PartnerBooking:
        """The seller issues the ticket: reference, coach and seat, Wallet and PDF, cancel deadline."""
        booking = super().confirm(session_id, offer, travellers)
        r = random.Random(session_id)
        base = f"{get_settings().api_base_url}/sandbox/{self.id}/tickets/{booking.partner_ref}"
        seats = ", ".join(f"{r.randint(1, 80)}{r.choice('ABCD')}" for _ in (travellers or [{}]))
        rail = offer.rail
        booking = booking.model_copy(update={
            "title": f"{offer.title} · {offer.origin} → {offer.destination}", "provider": offer.provider, "rail": rail,
            "cancellation_rules": rail.refund_rule if rail else booking.cancellation_rules,
            "ticket": TicketDetails(reference=secrets.token_hex(4).upper(), coach=str(r.randint(1, 12)), seat=seats,
                                    wallet_url=f"{base}?format=wallet", pdf_url=f"{base}?format=pdf",
                                    cancel_by=cancel_deadline(rail.refund_rule, offer.start) if rail and offer.start else None,
                                    platform=rail.legs[0].platform_from if rail else None),
            **({"fee_rate": offer.fee.rate, "commission": offer.fee.amount, "commission_currency": offer.fee.currency,
                "commission_status": "pending"} if offer.fee and offer.fee.kind == "referral" else {}),
        })
        _bookings[booking.partner_ref] = booking
        return booking

    def live_update(self, ref: str, delay_min: int | None, platform: str | None) -> PartnerBooking:
        """What the operator feed reports: a delay or a platform change."""
        b = _bookings[ref]
        ticket = (b.ticket or TicketDetails()).model_copy(update={k: v for k, v in (("delay_min", delay_min), ("platform", platform)) if v is not None})
        _bookings[ref] = b.model_copy(update={"ticket": ticket, "status": "changed"})
        return _bookings[ref]


RAIL = RailSandbox()
