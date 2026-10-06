"""Sandbox partners: labeled mock inventory for categories without a connected partner.

They behave like a real partner end to end (hosted checkout page, signed webhook,
booking-status lookup) so the whole flow can be tested, but every offer carries
`partner.mock = True` and the UI shows it as Sandbox. No payment is taken anywhere.
"""

import hashlib
import hmac
import json
import random
import secrets
import string
from datetime import date, datetime, timedelta
from urllib.parse import quote

import httpx

from app.core.config import get_settings
from app.integrations.base import (
    CheckoutStart,
    Mode,
    Offer,
    Partner,
    PartnerBooking,
    PartnerEvent,
    SearchQuery,
    WebhookRejected,
)

SIGNATURE_HEADER = "x-sandbox-signature"

# Partner-side state: what the "partner" knows about its bookings. In memory, like a sandbox.
_bookings: dict[str, PartnerBooking] = {}  # partner ref → booking
_by_session: dict[str, str] = {}  # our checkout session id → partner ref


def sign(body: bytes) -> str:
    return hmac.new(get_settings().mock_webhook_secret.encode(), body, hashlib.sha256).hexdigest()


async def deliver(partner_id: str, body: bytes, headers: dict[str, str]) -> None:
    """Send a webhook to our own endpoint, as a partner would. Tests replace this."""
    url = f"{get_settings().api_base_url}/v1/webhooks/{partner_id}"
    async with httpx.AsyncClient(timeout=10) as client:
        await client.post(url, content=body, headers=headers)


def _rng(q: SearchQuery, salt: str) -> random.Random:
    seed = hashlib.sha256((q.model_dump_json() + salt).encode()).hexdigest()
    return random.Random(int(seed[:12], 16))


def _at(day: str, minutes: int) -> str:
    return (datetime.fromisoformat(day) + timedelta(minutes=minutes)).strftime("%Y-%m-%dT%H:%M")


def _days(q: SearchQuery) -> int:
    if not q.end_date:
        return 1
    return max(1, (date.fromisoformat(q.end_date) - date.fromisoformat(q.start_date)).days)


def _code(n: int = 6) -> str:
    return "".join(secrets.choice(string.ascii_uppercase + string.digits) for _ in range(n))


class MockPartner(Partner):
    mock = True

    def __init__(self, id: str, name: str, mode: Mode):
        self.id, self.name, self.modes = id, name, (mode,)

    # Search ---------------------------------------------------------------

    async def search(self, q: SearchQuery) -> list[Offer]:
        r = _rng(q, self.id)
        build = getattr(self, f"_{q.mode}")
        return [build(q, r, i) for i in range(r.randint(6, 9))]

    def _offer(self, q: SearchQuery, i: int, details: dict[str, str], **kw) -> Offer:
        return Offer(id=f"{self.id}:{q.mode}-{i}-{_code(4)}", partner_ref=f"{q.mode}-{i}", mode=q.mode,
                     partner=self.info, checkout="hosted", details={"Travellers": str(q.travellers), **details}, **kw)

    def _flights(self, q: SearchQuery, r: random.Random, i: int) -> Offer:
        carrier = r.choice(["ITA Airways", "Delta", "United", "Lufthansa", "Air France", "Emirates", "KLM"])
        stops = r.choice([0, 0, 1, 1, 2])
        dur = r.randint(480, 620) + stops * r.randint(90, 200)
        dep = r.randint(6 * 60, 21 * 60)
        o, d = (q.origin or "MXP").upper(), (q.destination or "JFK").upper()
        via = r.sample(["FRA", "CDG", "AMS", "LHR", "ZRH", "MUC"], stops)
        return self._offer(q, i, title=carrier, subtitle=f"{o} → {d}" + (f" · via {', '.join(via)}" if via else ""), route=[o, *via, d],
                           price=round(r.uniform(420, 1150) * q.travellers, 2), currency="EUR",
                           start=_at(q.start_date, dep), end=_at(q.start_date, dep + dur), origin=o, destination=d,
                           duration_min=dur, stops=stops, availability=f"{r.randint(1, 9)} seats left",
                           refundable=r.random() < 0.35, details={"Cabin": "Economy", "Bags": r.choice(["1 checked", "Cabin only"])})

    def _events(self, q: SearchQuery, r: random.Random, i: int) -> Offer:
        city = q.city or q.destination or "New York"
        name = r.choice(["Knicks vs Celtics", "Hamilton", "Jazz at Lincoln Center", "MoMA late night", "Comedy Cellar",
                         "New York Philharmonic", "Broadway: Chicago"])
        if q.keyword:
            name = f"{q.keyword.title()} · {name}"
        day = (date.fromisoformat(q.start_date) + timedelta(days=r.randint(0, max(0, _days(q) - 1)))).isoformat()
        return self._offer(q, i, title=name, subtitle=city, price=round(r.uniform(35, 260) * q.travellers, 2), currency="USD",
                           start=_at(day, r.choice([18 * 60, 19 * 60 + 30, 20 * 60])), end=None, place=f"{r.choice(['Madison Square Garden', 'Lincoln Center', 'Richard Rodgers Theatre', 'Blue Note'])}, {city}",
                           availability=r.choice(["On sale", "Few left"]), refundable=False, details={"Tickets": str(q.travellers)})

    # Checkout and bookings ------------------------------------------------

    async def start_checkout(self, offer: Offer, session_id: str, return_url: str) -> CheckoutStart:
        url = f"{get_settings().api_base_url}/sandbox/{self.id}/checkout/{session_id}?return_url={quote(return_url, safe='')}"
        return CheckoutStart(redirect_url=url, partner_session_ref=f"sbx_{session_id}")

    def confirm(self, session_id: str, offer: Offer, travellers: list[dict]) -> PartnerBooking:
        """Called by the sandbox checkout page when the user confirms."""
        ref = f"{self.id.upper()}-{_code(8)}"
        booking = PartnerBooking(
            partner_ref=ref, confirmation_code=_code(), session_ref=session_id, status="confirmed", mode=offer.mode,
            title=offer.title + (f" · {offer.subtitle}" if offer.subtitle else ""), start=offer.start, end=offer.end,
            origin=offer.origin, destination=offer.destination, place=offer.place,
            travellers=[] if offer.stay else travellers,  # hotel guest data stays at the partner
            price=offer.price, currency=offer.currency,
            cancellation_rules=offer.details.get("Cancellation")
            or ("Free cancellation until 24 h before start" if offer.refundable else "Non-refundable"),
            manage_url=f"{get_settings().api_base_url}/sandbox/{self.id}/manage/{ref}",
            cancel_url=f"{get_settings().api_base_url}/sandbox/{self.id}/manage/{ref}#cancel",
            stay=offer.stay, raw={"sandbox": True, "offer": offer.partner_ref},
        )
        self._store(booking)
        _by_session[session_id] = ref
        return booking

    def _store(self, booking: PartnerBooking) -> None:
        _bookings[booking.partner_ref] = booking

    def set_status(self, ref: str, status: str) -> PartnerBooking:
        booking = _bookings[ref].model_copy(update={"status": status})
        _bookings[ref] = booking
        return booking

    def get(self, ref: str) -> PartnerBooking | None:
        return _bookings.get(ref)

    async def send_webhook(self, booking: PartnerBooking, note: str | None = None) -> None:
        body = json.dumps({"id": f"evt_{_code(12)}", "type": "booking.updated", "note": note,
                           "booking": booking.model_dump()}).encode()
        await deliver(self.id, body, {"content-type": "application/json", SIGNATURE_HEADER: sign(body)})

    async def fetch_booking(self, session_id: str, partner_session_ref: str | None) -> PartnerBooking | None:
        ref = _by_session.get(session_id)
        return _bookings.get(ref) if ref else None

    async def refresh(self, existing: PartnerBooking) -> PartnerBooking | None:
        return _bookings.get(existing.partner_ref)

    def parse_webhook(self, headers: dict[str, str], body: bytes) -> list[PartnerEvent]:
        given = headers.get(SIGNATURE_HEADER, "")
        if not given or not hmac.compare_digest(given, sign(body)):
            raise WebhookRejected("bad sandbox signature")
        data = json.loads(body)
        return [PartnerEvent(event_id=data["id"], booking=PartnerBooking(**data["booking"]), note=data.get("note"))]


SANDBOX = {
    "flights": MockPartner("sandbox_air", "Air sandbox", "flights"),
    "events": MockPartner("sandbox_events", "Events sandbox", "events"),
}
