"""Ticketmaster Discovery API: events. Search is live with a free API key; tickets are
bought on Ticketmaster's own site (deep link), which sends no booking callback to us, so
the user confirms the booking on return and status follows the event's on-sale state.
"""

import httpx

from app.core.config import get_settings
from app.integrations.base import CheckoutStart, Offer, Partner, PartnerBooking, SearchQuery

API = "https://app.ticketmaster.com/discovery/v2"
EVENT_STATUS = {"cancelled": "cancelled", "postponed": "changed", "rescheduled": "changed"}


class TicketmasterPartner(Partner):
    id = "ticketmaster"
    name = "Ticketmaster"
    modes = ("events",)
    has_webhooks = False

    def __init__(self, key: str):
        self.key = key

    async def _get(self, path: str, **params) -> dict:
        async with httpx.AsyncClient(timeout=get_settings().partner_timeout_s) as c:
            r = await c.get(f"{API}{path}", params={"apikey": self.key, **params})
            r.raise_for_status()
            return r.json()

    async def search(self, q: SearchQuery) -> list[Offer]:
        params = {"size": 30, "sort": "date,asc", "startDateTime": f"{q.start_date}T00:00:00Z",
                  "endDateTime": f"{q.end_date or q.start_date}T23:59:59Z"}
        if q.city or q.destination:
            params["city"] = q.city or q.destination
        if q.keyword:
            params["keyword"] = q.keyword
        data = await self._get("/events.json", **params)
        return [self._offer(e, q) for e in (data.get("_embedded") or {}).get("events", [])]

    def _offer(self, e: dict, q: SearchQuery) -> Offer:
        start = e.get("dates", {}).get("start", {})
        venue = ((e.get("_embedded") or {}).get("venues") or [{}])[0]
        price = (e.get("priceRanges") or [{}])[0]
        status = e.get("dates", {}).get("status", {}).get("code", "onsale")
        return Offer(
            id=f"ticketmaster:{e['id']}", partner_ref=e["id"], mode="events", partner=self.info, title=e["name"],
            subtitle=" · ".join(c["segment"]["name"] for c in e.get("classifications", [])[:1] if c.get("segment")) or None,
            price=price.get("min") * q.travellers if price.get("min") is not None else None, currency=price.get("currency"),
            start=f"{start['localDate']}T{start.get('localTime', '00:00')[:5]}" if start.get("localDate") else None, end=None,
            place=", ".join(x for x in [venue.get("name"), (venue.get("city") or {}).get("name")] if x) or None,
            availability={"onsale": "On sale", "offsale": "Off sale"}.get(status, status.title()),
            refundable=None, checkout="deep_link", details={"From": f"{price.get('min')} {price.get('currency')} each"} if price else {},
        )

    async def start_checkout(self, offer: Offer, session_id: str, return_url: str) -> CheckoutStart:
        data = await self._get(f"/events/{offer.partner_ref}.json")
        return CheckoutStart(redirect_url=data["url"], partner_session_ref=offer.partner_ref)

    async def refresh(self, existing: PartnerBooking) -> PartnerBooking | None:
        event_id = existing.raw.get("event_id")
        if not event_id:
            return None
        data = await self._get(f"/events/{event_id}.json")
        code = data.get("dates", {}).get("status", {}).get("code", "")
        status = EVENT_STATUS.get(code)
        return existing.model_copy(update={"status": status}) if status else existing
