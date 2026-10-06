"""Uber: price and pickup-time estimates, then a deep link into the Uber app.

Estimates need an Uber server token (partner access); without UBER_SERVER_TOKEN the rides
sandbox answers instead. The trip is requested and paid in Uber; the completed trip and our
affiliate fee come back by postback. Not yet exercised against the live API.
"""

import asyncio
from datetime import datetime, timedelta

import httpx

from app.core.config import get_settings
from app.integrations.base import CheckoutStart, Offer, Partner, SearchQuery, with_subid
from app.integrations.rides.common import endpoints, pickup_at
from app.integrations.rides.links import service_level, uber_link

API = "https://api.uber.com/v1.2"


class UberRides(Partner):
    id = "uber"
    name = "Uber"
    modes = ("cars",)

    def __init__(self, server_token: str, client_id: str | None, postback_token: str | None):
        self.token, self.client_id, self.postback_token = server_token, client_id, postback_token

    async def search(self, q: SearchQuery) -> list[Offer]:
        if q.car_mode != "ride":
            return []
        a, b = await endpoints(q)
        params = {"start_latitude": a.lat, "start_longitude": a.lon, "end_latitude": b.lat, "end_longitude": b.lon}
        headers = {"Authorization": f"Token {self.token}", "Accept-Language": "en_US"}
        async with httpx.AsyncClient(base_url=API, headers=headers, timeout=get_settings().partner_timeout_s) as c:
            prices, times = await asyncio.gather(
                c.get("/estimates/price", params=params),
                c.get("/estimates/time", params={"start_latitude": a.lat, "start_longitude": a.lon}))
        prices.raise_for_status()
        eta = {t["product_id"]: t["estimate"] // 60 for t in (times.json().get("times", []) if times.is_success else [])}
        start = pickup_at(q)
        out = []
        for p in prices.json().get("prices", []):
            if p.get("low_estimate") is None:
                continue  # metered products without a quote
            dur = round(p.get("duration", 0) / 60)
            out.append(Offer(
                id=f"uber:{p['product_id']}", partner_ref=p["product_id"], mode="cars", car_mode="ride", partner=self.info,
                provider="Uber", title=p.get("localized_display_name") or p["display_name"], subtitle=f"{a.address} → {b.address}",
                service_level=service_level(p["display_name"]), price=float(p["low_estimate"]), price_max=float(p["high_estimate"]),
                currency=p["currency_code"], start=start,
                end=(datetime.fromisoformat(start) + timedelta(minutes=dur)).strftime("%Y-%m-%dT%H:%M"),
                origin=a.address, destination=b.address, duration_min=dur, eta_min=eta.get(p["product_id"]),
                availability="Estimate" + (f" · pickup in {eta[p['product_id']]} min" if p["product_id"] in eta else ""),
                checkout="affiliate", handoff_url=uber_link(a, b, self.client_id, p["product_id"]),
                details={"Distance": f"{p.get('distance', 0) * 1.609:.1f} km"},
            ))
        return out

    async def start_checkout(self, offer: Offer, session_id: str, return_url: str) -> CheckoutStart:
        return CheckoutStart(redirect_url=with_subid(offer.handoff_url or "https://m.uber.com/ul/", session_id),
                             partner_session_ref=session_id)

    def manage_links(self, offer: Offer, order_id: str) -> tuple[str | None, str | None]:
        return "https://riders.uber.com/trips", "https://help.uber.com/riders"
