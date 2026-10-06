"""Sandbox ride-hailing and rental partners (affiliate model).

They quote prices from a simple fare model (rides) or rate table (rentals) for real-world
providers, always labelled Sandbox. Booking opens a stand-in hand-off page that shows the
provider link with the search filled in; completing it sends the same postback a real
affiliate network would, including our fee at a sandbox rate. Nothing is charged.
"""

import random
from datetime import date, datetime, timedelta
from urllib.parse import quote

import httpx

from app.core.config import get_settings
from app.core.geocode import Place, geocode
from app.integrations.base import CheckoutStart, Inclusions, Offer, PartnerBooking, SearchQuery, with_subid
from app.integrations.mock.partner import MockPartner, _rng
from app.integrations.rides.common import km_between, pickup_at
from app.integrations.rides.links import lyft_link, uber_link

SANDBOX_FEE_RATE = {"sandbox_rides": 0.04, "sandbox_rentals": 0.06}  # sandbox only; real rates come from partners


async def deliver_postback(partner_id: str, params: dict[str, str]) -> None:
    """GET the postback URL as an affiliate network would. Tests replace this."""
    async with httpx.AsyncClient(timeout=10) as client:
        await client.get(f"{get_settings().api_base_url}/v1/postbacks/{partner_id}", params=params)


def _currency(place: Place | None, text: str) -> str:
    if place and place.country:
        return {"us": "USD", "gb": "GBP", "ch": "CHF", "ca": "CAD"}.get(place.country, "EUR")
    return "USD" if any(k in text.upper() for k in ("NY", "JFK", "NEW YORK", "USA")) else "EUR"


class AffiliateSandbox(MockPartner):
    """Common checkout and postback behaviour; subclasses quote the offers."""

    car_mode: str

    def __init__(self, id: str, name: str):
        super().__init__(id, name, "cars")
        self.postback_token = get_settings().mock_webhook_secret

    async def search(self, q: SearchQuery) -> list[Offer]:
        return await self._quote(q) if q.car_mode == self.car_mode else []

    async def start_checkout(self, offer: Offer, session_id: str, return_url: str) -> CheckoutStart:
        url = f"{get_settings().api_base_url}/sandbox/{self.id}/handoff/{session_id}?return_url={quote(return_url, safe='')}"
        return CheckoutStart(redirect_url=url, partner_session_ref=session_id)

    def manage_links(self, offer: Offer, order_id: str) -> tuple[str | None, str | None]:
        base = f"{get_settings().api_base_url}/sandbox/{self.id}/manage/{order_id}"
        return base, f"{base}#cancel"

    def complete(self, session_id: str, offer: Offer, with_fee: bool) -> PartnerBooking:
        """The provider confirms: final price within the quoted range, fee only if the partner reports it."""
        booking = self.confirm(session_id, offer, [])
        r = random.Random(session_id)
        final = round(offer.price + (r.uniform(0, (offer.price_max or offer.price) - offer.price)), 2) if offer.price else None
        rate = SANDBOX_FEE_RATE[self.id]
        update = {"price": final, "car_mode": offer.car_mode, "provider": offer.provider, "service_level": offer.service_level,
                  "title": f"{offer.provider} · {offer.title}"}
        if with_fee and final is not None:
            update |= {"fee_rate": rate, "commission": round(final * rate, 2), "commission_currency": offer.currency,
                       "commission_status": "pending"}
        booking = booking.model_copy(update=update)
        self._store(booking)
        return booking

    def _store(self, booking: PartnerBooking) -> None:
        from app.integrations.mock import partner as m

        m._bookings[booking.partner_ref] = booking

    async def send_webhook(self, booking: PartnerBooking, note: str | None = None) -> None:
        """Affiliate partners report by postback, not webhook."""
        params = {"token": self.postback_token or "", "subid": booking.session_ref or "", "order_id": booking.partner_ref,
                  "status": booking.status, "currency": booking.currency or ""}
        for key, value in (("amount", booking.price), ("commission", booking.commission), ("rate", booking.fee_rate),
                           ("commission_status", booking.commission_status), ("service_level", booking.service_level)):
            if value is not None:
                params[key] = str(value)
        if booking.status in ("cancelled", "refunded") and booking.commission is not None:
            params["commission_status"] = "reversed"
        await deliver_postback(self.id, params)


class RideSandbox(AffiliateSandbox):
    car_mode = "ride"
    # provider → [(product, level, fare multiplier, seats)]
    PRODUCTS = {
        "Uber": [("UberX", "Standard", 1.0, 4), ("UberXL", "XL", 1.55, 6), ("Uber Black", "Premium", 2.3, 4)],
        "Lyft": [("Lyft", "Standard", 0.96, 4), ("Lyft XL", "XL", 1.5, 6), ("Lyft Lux Black", "Premium", 2.2, 4)],
        "Curb": [("Taxi", "Standard", 1.05, 4)],
    }

    async def _quote(self, q: SearchQuery) -> list[Offer]:
        r = _rng(q, self.id)
        a, b = await geocode(q.origin or ""), await geocode(q.destination or "")
        km = km_between(a, b) if a and b else r.uniform(8, 35)
        minutes = round(km / 24 * 60 + 5)
        currency = _currency(a, q.origin or "")
        start = pickup_at(q)
        end = (datetime.fromisoformat(start) + timedelta(minutes=minutes)).strftime("%Y-%m-%dT%H:%M")
        out = []
        for provider, products in self.PRODUCTS.items():
            for i, (name, level, mult, seats) in enumerate(products):
                fare = (2.55 + 1.75 * km + 0.35 * minutes) * mult * r.uniform(0.95, 1.08)
                eta = r.randint(2, 7) + (4 if level == "Premium" else 2 if level == "XL" else 0)
                link = (uber_link(a or q.origin or "", b or q.destination or "") if provider == "Uber"
                        else lyft_link(a, b, ("lyft", "lyft_plus", "lyft_lux")[i]) if provider == "Lyft" else "https://gocurb.com/")
                out.append(Offer(
                    id=f"{self.id}:{provider.lower()}-{level.lower()}-{r.randint(1000, 9999)}", partner_ref=f"{provider}:{name}",
                    mode="cars", car_mode="ride", partner=self.info, provider=provider, title=name,
                    subtitle=f"{q.origin} → {q.destination}", service_level=level,
                    price=round(fare, 2), price_max=round(fare * 1.18, 2), currency=currency, start=start, end=end,
                    origin=q.origin, destination=q.destination, duration_min=minutes, eta_min=eta,
                    availability=f"Pickup in {eta} min", checkout="affiliate", handoff_url=link,
                    details={"Seats": str(seats), "Distance": f"{km:.1f} km"},
                ))
        return out


class RentalSandbox(AffiliateSandbox):
    car_mode = "rent"
    # class → (example, base daily rate, deposit)
    CLASSES = [("Economy", "Fiat 500 or similar", 34, 250), ("Compact", "VW Golf or similar", 42, 300),
               ("SUV", "Toyota RAV4 or similar", 68, 400), ("Premium", "BMW 3 Series or similar", 89, 600),
               ("Van", "Ford Transit 9-seat or similar", 104, 500)]
    PROVIDERS = {"SIXT": 1.08, "Hertz": 1.0, "Avis": 1.02, "Europcar": 0.95, "Enterprise": 0.97}
    LINKS = {"SIXT": "https://www.sixt.com/", "Hertz": "https://www.hertz.com/", "Avis": "https://www.avis.com/",
             "Europcar": "https://www.europcar.com/", "Enterprise": "https://www.enterprise.com/"}

    async def _quote(self, q: SearchQuery) -> list[Offer]:
        r = _rng(q, self.id)
        where = q.city or "JFK Airport"
        back = q.dropoff or where
        days = max(1, (date.fromisoformat(q.end_date or q.start_date) - date.fromisoformat(q.start_date)).days)
        currency = _currency(await geocode(where), where)
        sym = {"USD": "$", "EUR": "€", "GBP": "£"}.get(currency, "")
        one_way = 0.0 if back == where else round(r.uniform(45, 120), 2)
        out = []
        for provider, factor in self.PROVIDERS.items():
            for cls, car, daily, deposit in r.sample(self.CLASSES, 2):
                full = r.random() < 0.4
                total = round((daily * factor * r.uniform(0.9, 1.15) + (14 if full else 0)) * days + one_way, 2)
                out.append(Offer(
                    id=f"{self.id}:{provider.lower()}-{cls.lower()}-{r.randint(1000, 9999)}", partner_ref=f"{provider}:{cls}",
                    mode="cars", car_mode="rent", partner=self.info, provider=provider, title=car, subtitle=cls,
                    service_level=cls, price=total, currency=currency,
                    start=f"{q.start_date}T{q.start_time or '10:00'}", end=f"{q.end_date or q.start_date}T{q.end_time or '10:00'}",
                    origin=where, destination=back, place=f"{provider} counter · {where}",
                    availability=r.choice(["Available", "Few left"]), refundable=r.random() < 0.7,
                    inclusions=Inclusions(
                        insurance="Full protection, no excess" if full else f"Collision damage waiver, {sym}{r.choice([900, 1200, 1500])} excess",
                        mileage=r.choice(["Unlimited", "Unlimited", "300 km/day"]), deposit=f"{sym}{deposit} card hold at pickup"),
                    checkout="affiliate", handoff_url=self.LINKS[provider],
                    details={"Days": str(days), **({"One-way fee": f"{sym}{one_way:.0f}"} if one_way else {}),
                             "Return": back, "Transmission": r.choice(["Automatic", "Manual"]) if currency == "EUR" else "Automatic"},
                ))
        return out


def provider_link(offer: Offer, session_id: str) -> str:
    return with_subid(offer.handoff_url or "", session_id) if offer.handoff_url else ""


RIDES = RideSandbox("sandbox_rides", "Rides sandbox")
RENTALS = RentalSandbox("sandbox_rentals", "Rentals sandbox")
