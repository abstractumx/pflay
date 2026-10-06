"""Duffel: flights. Search through offer requests, checkout through Duffel Links (Duffel's
hosted checkout, so Duffel takes the payment), bookings back through order webhooks.

Enabled when DUFFEL_TOKEN is set (a test-mode token works). Not yet exercised against the
live API from this repo: check request and webhook shapes against Duffel's docs on first run.
"""

import hashlib
import hmac
import json
import re

import httpx

from app.core.config import get_settings
from app.integrations.base import (
    CheckoutStart,
    Offer,
    Partner,
    PartnerBooking,
    PartnerEvent,
    SearchQuery,
    WebhookRejected,
)

API = "https://api.duffel.com"


def _minutes(iso: str | None) -> int | None:
    """ISO 8601 duration (PT8H45M, P1DT2H) → minutes."""
    m = re.fullmatch(r"P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?", iso or "")
    if not m:
        return None
    d, h, mi = (int(x or 0) for x in m.groups())
    return d * 1440 + h * 60 + mi


def _local(ts: str | None) -> str | None:
    return ts[:16] if ts else None  # Duffel times are local to the airport: "2026-10-21T14:35:00"


class DuffelPartner(Partner):
    id = "duffel"
    name = "Duffel"
    modes = ("flights",)

    def __init__(self, token: str, webhook_secret: str | None):
        self.token, self.webhook_secret = token, webhook_secret

    def _client(self) -> httpx.AsyncClient:
        return httpx.AsyncClient(base_url=API, timeout=get_settings().partner_timeout_s, headers={
            "Authorization": f"Bearer {self.token}", "Duffel-Version": "v2", "Accept": "application/json"})

    async def search(self, q: SearchQuery) -> list[Offer]:
        if not (q.origin and q.destination):
            return []
        slices = [{"origin": q.origin.upper(), "destination": q.destination.upper(), "departure_date": q.start_date}]
        if q.end_date:
            slices.append({"origin": q.destination.upper(), "destination": q.origin.upper(), "departure_date": q.end_date})
        body = {"data": {"slices": slices, "passengers": [{"type": "adult"}] * q.travellers, "cabin_class": "economy"}}
        async with self._client() as c:
            r = await c.post("/air/offer_requests", params={"return_offers": "true", "supplier_timeout": "8000"}, json=body)
            r.raise_for_status()
        return [self._offer(o) for o in r.json()["data"].get("offers", [])[:30]]

    def _offer(self, o: dict) -> Offer:
        out = o["slices"][0]
        segs = out["segments"]
        return Offer(
            id=f"duffel:{o['id']}", partner_ref=o["id"], mode="flights", partner=self.info,
            title=o["owner"]["name"],
            subtitle=" · ".join(f"{s['marketing_carrier']['iata_code']} {s['marketing_carrier_flight_number']}" for s in segs),
            price=float(o["total_amount"]), currency=o["total_currency"],
            start=_local(segs[0]["departing_at"]), end=_local(segs[-1]["arriving_at"]),
            origin=out["origin"]["iata_code"], destination=out["destination"]["iata_code"],
            duration_min=_minutes(out.get("duration")), stops=len(segs) - 1,
            route=[out["origin"]["iata_code"], *[(s.get("destination") or {}).get("iata_code") for s in segs[:-1]],
                   out["destination"]["iata_code"]],
            availability="Bookable until " + (o.get("expires_at") or "")[:16].replace("T", " "),
            refundable=((o.get("conditions") or {}).get("refund_before_departure") or {}).get("allowed"),
            checkout="hosted", details={"Return": "Yes" if len(o["slices"]) > 1 else "No"},
        )

    async def start_checkout(self, offer: Offer, session_id: str, return_url: str) -> CheckoutStart:
        # Duffel Links is Duffel's hosted flow; the traveller confirms the flight and pays there.
        sep = "&" if "?" in return_url else "?"
        body = {"data": {"reference": session_id, "traveller_currency": offer.currency or "EUR",
                         "success_url": return_url, "failure_url": f"{return_url}{sep}outcome=failed",
                         "abandonment_url": f"{return_url}{sep}outcome=cancelled"}}
        async with self._client() as c:
            r = await c.post("/links/sessions", json=body)
            r.raise_for_status()
        return CheckoutStart(redirect_url=r.json()["data"]["url"], partner_session_ref=session_id)

    def _booking(self, order: dict, status: str | None = None) -> PartnerBooking:
        out = order["slices"][0]
        segs = out["segments"]
        meta = order.get("metadata") or {}
        return PartnerBooking(
            partner_ref=order["id"], confirmation_code=order.get("booking_reference"),
            session_ref=meta.get("aether_session") or meta.get("reference") or order.get("links_session_reference"),
            status=status or ("cancelled" if order.get("cancelled_at") else "confirmed"), mode="flights",
            title=f"{order['owner']['name']} · {out['origin']['iata_code']} → {out['destination']['iata_code']}",
            start=_local(segs[0]["departing_at"]), end=_local(segs[-1]["arriving_at"]),
            origin=out["origin"]["iata_code"], destination=out["destination"]["iata_code"],
            travellers=[{"name": f"{p.get('given_name', '')} {p.get('family_name', '')}".strip(), "type": p.get("type")}
                        for p in order.get("passengers", [])],
            price=float(order["total_amount"]), currency=order["total_currency"],
            cancellation_rules=json.dumps(order.get("conditions") or {}), raw=order,
        )

    async def _order(self, order_id: str) -> PartnerBooking | None:
        async with self._client() as c:
            r = await c.get(f"/air/orders/{order_id}")
            if r.status_code == 404:
                return None
            r.raise_for_status()
        return self._booking(r.json()["data"])

    async def fetch_booking(self, session_id: str, partner_session_ref: str | None) -> PartnerBooking | None:
        # Links reports the order through webhooks; a direct lookup needs the order id.
        if partner_session_ref and partner_session_ref.startswith("ord_"):
            return await self._order(partner_session_ref)
        return None

    async def refresh(self, existing: PartnerBooking) -> PartnerBooking | None:
        return await self._order(existing.partner_ref)

    def parse_webhook(self, headers: dict[str, str], body: bytes) -> list[PartnerEvent]:
        # X-Duffel-Signature: t=<timestamp>,v1=<hex hmac-sha256 of "<t>.<body>">
        if not self.webhook_secret:
            raise WebhookRejected("DUFFEL_WEBHOOK_SECRET not set")
        parts = dict(p.split("=", 1) for p in headers.get("x-duffel-signature", "").split(",") if "=" in p)
        expected = hmac.new(self.webhook_secret.encode(), f"{parts.get('t', '')}.".encode() + body, hashlib.sha256).hexdigest()
        if not parts.get("v1") or not hmac.compare_digest(parts["v1"], expected):
            raise WebhookRejected("bad Duffel signature")
        evt = json.loads(body)
        obj = (evt.get("data") or {}).get("object") or {}
        kind = evt.get("type", "")
        if not obj.get("slices"):
            return []  # not an order payload (e.g. ping); acknowledged, nothing stored
        status = ("changed" if "change" in kind else "refunded" if "refund" in kind
                  else "cancelled" if "cancel" in kind or obj.get("cancelled_at") else "confirmed")
        return [PartnerEvent(event_id=evt["id"], booking=self._booking(obj, status), note=kind)]
