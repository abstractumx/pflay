"""Sandbox galleries: art bought on a trip.

Venues (galleries, a fair, a museum shop) and works are generated for the destination city and
labelled Sandbox. Checkout is the gallery's hosted page (payment stays with the gallery); the
booking comes back by webhook with the invoice, the certificate of authenticity and the shipping
choice. Shipping updates (shipped, delivered, damaged, lost) arrive the same way.
Real partners (art affiliate programmes, art shippers) replace this; see status-and-roadmap.md.
"""

import random
import secrets
from datetime import date, timedelta

from pydantic import BaseModel

from app.core.config import get_settings
from app.integrations.base import ArtDetails, ArtShipping, FeeQuote, Offer, PartnerBooking, SearchQuery
from app.integrations.mock.partner import MockPartner, _bookings, _rng

SANDBOX_FEE_RATE = 0.05  # sandbox only; real art partners quote their own referral terms


class ArtVenue(BaseModel):
    id: str
    name: str
    kind: str  # Gallery | Art fair | Museum shop
    address: str
    city: str
    hours: str
    note: str | None = None
    sandbox: bool = True


VENUES = {
    "new york": [
        ArtVenue(id="gal-lumen", name="Galleria Lumen (sample)", kind="Gallery", address="W 24th St, Chelsea, New York, NY",
                 city="New York", hours="Tue–Sat 10:00–18:00", note="Contemporary painting; ships worldwide, insured"),
        ArtVenue(id="gal-printroom", name="Tribeca Print Room (sample)", kind="Gallery", address="Franklin St, Tribeca, New York, NY",
                 city="New York", hours="Wed–Sun 11:00–19:00", note="Editions and photography; works on paper packed for hand carry"),
        ArtVenue(id="fair-hudson", name="Hudson Art Fair (sample)", kind="Art fair", address="Pier 36, New York, NY",
                 city="New York", hours="22–25 Oct · 11:00–20:00", note="120 galleries; fair shipping desk on site"),
        ArtVenue(id="shop-museum", name="Museum design store (sample)", kind="Museum shop", address="Fifth Ave, New York, NY",
                 city="New York", hours="Daily 10:00–17:30", note="Prints and objects; tax included at the till"),
    ],
}
ARTISTS = ["Mara Ellison", "Tomás Reyes", "Aiko Watanabe", "Lena Brandt", "Kwame Asante", "Sofia Marchetti", "Elliot Park", "Noor Haddad"]
TITLES = ["Harbor at Dusk", "Untitled (Blue)", "Grid Study IV", "Afternoon Lines", "Pier Light", "Fold No. 7", "Quiet Field", "Signal"]
MEDIA = [  # medium, unique?, width, height, depth, weight, price range, hand-carry possible
    ("Oil on canvas", True, (40, 120), (40, 120), 4, (2.0, 9.0), (2800, 18000), False),
    ("Acrylic on panel", True, (30, 80), (30, 80), 3, (1.5, 5.0), (1500, 9000), False),
    ("Archival pigment print", False, (30, 70), (40, 90), 1, (0.3, 1.2), (450, 3200), True),
    ("Lithograph", False, (30, 60), (40, 76), 1, (0.2, 0.8), (600, 2600), True),
    ("Watercolour on paper", True, (20, 50), (25, 60), 1, (0.2, 0.6), (900, 4200), True),
    ("Glazed ceramic", True, (15, 35), (15, 40), 20, (1.0, 4.0), (700, 5500), False),
]


def venues_for(city: str) -> list[ArtVenue]:
    return VENUES.get(city.strip().lower(), [])


class ArtSandbox(MockPartner):
    def __init__(self) -> None:
        super().__init__("sandbox_art", "Gallery sandbox", "art")

    async def search(self, q: SearchQuery) -> list[Offer]:
        venues = venues_for(q.city or q.destination or "")
        if not venues:
            return []
        r = _rng(q, self.id)
        out = []
        for v in venues:
            if q.keyword and q.keyword not in (v.id, v.name):
                continue
            for i in range(r.randint(3, 5)):
                medium, unique, w, h, d, kg, prices, carry = r.choice(MEDIA)
                width, height = r.randint(*w), r.randint(*h)
                price = round(r.uniform(*prices) / 50) * 50
                artist, title = r.choice(ARTISTS), r.choice(TITLES)
                # Packed: frame or crate adds size and weight unless rolled / flat-packed for carry.
                packed = (width + (0 if carry else 12), height + (0 if carry else 12), d + (2 if carry else 10))
                weight = round(r.uniform(*kg) + (0.4 if carry else 3.5), 1)
                ship = round(90 + weight * 22 + price * 0.012)
                art = ArtDetails(artist=artist, title=title, year=r.randint(2015, 2026), medium=medium, width_cm=packed[0],
                                 height_cm=packed[1], depth_cm=packed[2], weight_kg=weight,
                                 edition=None if unique else f"{r.randint(1, 20)}/{r.choice([20, 25, 30, 50])}",
                                 gallery=v.name, gallery_id=v.id, ships_from="US", carry_ok=carry, ship_price=ship,
                                 ship_days=r.randint(6, 14))
                out.append(Offer(
                    id=f"{self.id}:{v.id}-{i}-{r.randint(1000, 9999)}", partner_ref=f"{v.id}:{i}", mode="art", partner=self.info,
                    provider=v.name, title=f"{artist} · {title}", subtitle=f"{medium}{', edition ' + art.edition if art.edition else ', unique'}",
                    price=float(price), currency="USD", start=None, end=None, place=f"{v.name}, {v.address}",
                    availability="Available" if r.random() < 0.8 else "Reserved until tomorrow", refundable=r.random() < 0.3,
                    checkout="hosted", art=art,
                    fee=FeeQuote(kind="referral", rate=SANDBOX_FEE_RATE, amount=round(price * SANDBOX_FEE_RATE, 2), currency="USD",
                                 added_to_price=False, note="Paid to Aether by the gallery; not added to your price (sandbox rate)"),
                    details={"Size (packed)": f"{packed[0]}×{packed[1]}×{packed[2]} cm", "Weight (packed)": f"{weight} kg"},
                ))
        return out

    def confirm_art(self, session_id: str, offer: Offer, travellers: list[dict], delivery: str) -> PartnerBooking:
        """The gallery issues invoice and certificate, and records how the work goes home."""
        booking = super().confirm(session_id, offer, travellers)
        art = offer.art
        base = f"{get_settings().api_base_url}/sandbox/{self.id}/documents/{booking.partner_ref}"
        carry = delivery == "carry" and art.carry_ok
        shipping = ArtShipping(method="carry") if carry else ArtShipping(
            method="ship", carrier="Fine-art courier (sandbox)", tracking=f"ART{secrets.token_hex(4).upper()}", status="preparing",
            price=art.ship_price, insured_value=offer.price, eta=(date.today() + timedelta(days=art.ship_days or 10)).isoformat())
        booking = booking.model_copy(update={
            "title": offer.title, "provider": offer.provider, "place": offer.place,
            "price": (offer.price or 0) + (shipping.price or 0) if shipping.method == "ship" else offer.price,
            "cancellation_rules": "Returns within 14 days at the gallery's discretion" if offer.refundable else "Final sale",
            "art": art.model_copy(update={"invoice_url": f"{base}?doc=invoice", "certificate_url": f"{base}?doc=certificate" if art.certificate else None,
                                          "shipping": shipping}),
            **({"fee_rate": offer.fee.rate, "commission": offer.fee.amount, "commission_currency": offer.fee.currency,
                "commission_status": "pending"} if offer.fee else {}),
        })
        _bookings[booking.partner_ref] = booking
        return booking

    def ship_update(self, ref: str, status: str) -> PartnerBooking:
        b = _bookings[ref]
        shipping = b.art.shipping.model_copy(update={"status": status})
        _bookings[ref] = b.model_copy(update={"art": b.art.model_copy(update={"shipping": shipping}),
                                              "status": "confirmed" if status in ("shipped", "delivered") else "changed"})
        return _bookings[ref]


ART = ArtSandbox()
