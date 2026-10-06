"""Lyft: cost and ETA estimates (client-credentials OAuth), then a deep link into Lyft.

Needs LYFT_CLIENT_ID and LYFT_CLIENT_SECRET with public-API access; otherwise the rides
sandbox answers. Booking and payment happen in Lyft; the ride and our fee come back by
affiliate postback. Not yet exercised against the live API.
"""

import asyncio
from datetime import datetime, timedelta

import httpx

from app.core.config import get_settings
from app.integrations.base import CheckoutStart, Offer, Partner, SearchQuery, with_subid
from app.integrations.rides.common import endpoints, pickup_at
from app.integrations.rides.links import lyft_link, service_level

API = "https://api.lyft.com"


class LyftRides(Partner):
    id = "lyft"
    name = "Lyft"
    modes = ("cars",)

    def __init__(self, client_id: str, client_secret: str, postback_token: str | None):
        self.client_id, self.secret, self.postback_token = client_id, client_secret, postback_token

    async def search(self, q: SearchQuery) -> list[Offer]:
        if q.car_mode != "ride":
            return []
        a, b = await endpoints(q)
        async with httpx.AsyncClient(base_url=API, timeout=get_settings().partner_timeout_s) as c:
            tok = await c.post("/oauth/token", auth=(self.client_id, self.secret),
                               json={"grant_type": "client_credentials", "scope": "public"})
            tok.raise_for_status()
            c.headers["Authorization"] = f"Bearer {tok.json()['access_token']}"
            cost, eta = await asyncio.gather(
                c.get("/v1/cost", params={"start_lat": a.lat, "start_lng": a.lon, "end_lat": b.lat, "end_lng": b.lon}),
                c.get("/v1/eta", params={"lat": a.lat, "lng": a.lon}))
        cost.raise_for_status()
        etas = {e["ride_type"]: e["eta_seconds"] // 60 for e in (eta.json().get("eta_estimates", []) if eta.is_success else [])
                if e.get("eta_seconds") is not None}
        start = pickup_at(q)
        out = []
        for e in cost.json().get("cost_estimates", []):
            if e.get("estimated_cost_cents_min") is None:
                continue
            dur = round((e.get("estimated_duration_seconds") or 0) / 60)
            out.append(Offer(
                id=f"lyft:{e['ride_type']}", partner_ref=e["ride_type"], mode="cars", car_mode="ride", partner=self.info,
                provider="Lyft", title=e.get("display_name") or e["ride_type"], subtitle=f"{a.address} → {b.address}",
                service_level=service_level(e.get("display_name") or e["ride_type"]),
                price=e["estimated_cost_cents_min"] / 100, price_max=e["estimated_cost_cents_max"] / 100, currency=e.get("currency", "USD"),
                start=start, end=(datetime.fromisoformat(start) + timedelta(minutes=dur)).strftime("%Y-%m-%dT%H:%M"),
                origin=a.address, destination=b.address, duration_min=dur, eta_min=etas.get(e["ride_type"]),
                availability="Estimate" + (f" · pickup in {etas[e['ride_type']]} min" if e["ride_type"] in etas else ""),
                checkout="affiliate", handoff_url=lyft_link(a, b, e["ride_type"], self.client_id),
                details={"Distance": f"{(e.get('estimated_distance_miles') or 0) * 1.609:.1f} km"},
            ))
        return out

    async def start_checkout(self, offer: Offer, session_id: str, return_url: str) -> CheckoutStart:
        return CheckoutStart(redirect_url=with_subid(offer.handoff_url or "https://lyft.com/ride", session_id),
                             partner_session_ref=session_id)

    def manage_links(self, offer: Offer, order_id: str) -> tuple[str | None, str | None]:
        return "https://www.lyft.com/rider/rides", "https://help.lyft.com/"
