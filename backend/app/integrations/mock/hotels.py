"""Sandbox hotel partners: a booking site, a hotel chain and a bed bank over one invented catalog.

Each lists the same properties the way that kind of partner does, so the merge is exercised for
real: the booking site exposes GIATA codes for some, the chain sells only its own brand with the
richest content, the bed bank renames properties, shifts their pins by tens of metres, sends no
reviews and requires hosted photo copies. Names, streets and photos are invented; every offer is
labeled Sandbox. Checkout, webhooks and status lookups are the generic sandbox ones (`partner.py`).
"""

import hashlib
import math
import random
from datetime import date, timedelta
from urllib.parse import urlencode

from app.core.config import get_settings
from app.domains.hotels.merge import room_type
from app.integrations.base import CheckoutStart, Offer, PartnerBooking, SearchQuery
from app.integrations.hotels import HotelContent, HotelPartner, HotelQuery, HotelResult, PartnerKind, Photo, RoomOffer
from app.integrations.mock.partner import MockPartner

CHAIN = "Halcyon"
# (name, brand) — brand properties are sold by the chain partner too. Invented names only.
NAMES = [("Aurora House", None), ("Linden Court", None), ("The Copper Lantern", None), ("Meridian Line", None),
         ("Casa Solenne", None), ("Northlight Rooms", None), ("Harbour & Vine", None), ("The Quiet Atlas", None),
         ("Palazzo Ventura", None), ("Wren Hall", None), (f"{CHAIN} Central", CHAIN), (f"{CHAIN} Garden", CHAIN),
         (f"{CHAIN} Suites", CHAIN), ("Ostro Boutique", None), ("Kestrel Lodge", None), ("Velvet Hours", None)]
STREETS = ["Market Street", "Station Road", "Garden Row", "Old Harbour Lane", "Linden Avenue", "Canal Walk",
           "Mill Street", "Bridge Street", "Orchard Way", "Chapel Road"]
ROOMS = [  # (class, bed word, bed description, occupancy, price factor)
    ("Standard", "double", "1 double bed", 2, 1.0), ("Superior", "queen", "1 queen bed", 2, 1.18),
    ("Deluxe", "king", "1 king bed", 2, 1.4), ("Standard", "twin", "2 single beds", 2, 1.02),
    ("Junior Suite", "king", "1 king bed + sofa bed", 3, 1.85), ("Family", "double", "1 double + 2 single beds", 4, 1.6),
]
AMENITIES = ["Free Wi-Fi", "Air conditioning", "24-hour front desk", "Fitness room", "Bar", "Restaurant", "Room service",
             "Laundry service", "Non-smoking rooms", "Elevator", "Luggage storage", "Airport shuttle (paid)",
             "Family rooms", "Accessible rooms", "Spa", "Rooftop terrace", "Parking (paid)", "Pets allowed on request"]
RULES = ["No smoking in rooms", "Quiet hours 22:00–07:00", "Photo ID and a payment card required at check-in",
         "Parties and events not allowed", "Children of all ages welcome", "Pets on request, fees may apply"]


def _seed(*parts) -> random.Random:
    return random.Random(int(hashlib.sha256("|".join(map(str, parts)).encode()).hexdigest()[:12], 16))


def _shift(lat: float, lon: float, north_m: float, east_m: float) -> tuple[float, float]:
    return lat + north_m / 111_320, lon + east_m / (111_320 * max(0.2, math.cos(math.radians(lat))))


def catalog(lat: float, lon: float, place: str, radius_km: float) -> list[dict]:
    """The invented hotels around a point (same ~1 km cell → same hotels)."""
    clat, clon = round(lat, 2), round(lon, 2)
    hotels = []
    for i, (name, brand) in enumerate(NAMES):
        h = _seed("hotel", clat, clon, i)
        dist = min(radius_km, 6) * 1000 * math.sqrt(h.random()) * 0.85
        ang = h.uniform(0, 2 * math.pi)
        hlat, hlon = _shift(clat, clon, dist * math.cos(ang), dist * math.sin(ang))
        stars = h.choice([3, 3, 4, 4, 4, 5]) if not brand else h.choice([4, 4, 5])
        hotels.append({
            "i": i, "name": name, "brand": brand, "stars": stars, "lat": hlat, "lon": hlon,
            "number": h.randint(2, 180), "street": h.choice(STREETS), "place": place.split(",")[-1].strip() or place,
            "giata": f"SBX{h.randint(1_000_000, 9_999_999)}",
            "score": round(h.uniform(7.2, 9.4), 1), "reviews": h.randint(120, 4800),
            "nightly": 55 + stars * h.uniform(32, 52), "rooms": sorted(h.sample(range(len(ROOMS)), h.randint(3, 5))),
            "amenities": h.sample(AMENITIES, h.randint(7, 12)), "seed": f"{clat}-{clon}-{i}",
        })
    return hotels


class HotelSandbox(MockPartner, HotelPartner):
    """One sandbox hotel partner; `kind` decides which listings it has and how it words them."""

    def __init__(self, id: str, name: str, kind: PartnerKind, commission_rate: float, reports_commission: bool):
        super().__init__(id, name, "hotels")
        self.kind, self.commission_rate, self.reports_commission = kind, commission_rate, reports_commission

    async def search(self, q: SearchQuery) -> list[Offer]:
        return []  # hotels are searched through `search_hotels`

    def _sells(self, h: dict) -> bool:
        if self.kind == "hotel_chain":
            return h["brand"] == CHAIN
        if self.kind == "bed_bank":
            return h["i"] % 3 != 1
        return h["i"] % 5 != 3

    # Content --------------------------------------------------------------

    def _photos(self, h: dict) -> list[Photo]:
        n = {"hotel_chain": 6, "booking_site": 4, "bed_bank": 3}[self.kind]
        credit = {"hotel_chain": f"Photo: {CHAIN} Hotels website (sandbox)", "booking_site": f"Photo: {self.name}",
                  "bed_bank": f"Photo: {self.name}"}[self.kind]
        captions = ["Facade", "Lobby", "Room", "Bathroom", "Breakfast room", "Terrace"]
        base = get_settings().api_base_url
        return [Photo(url=f"{base}/sandbox/{self.id}/photos/{h['seed']}-{k}.svg", caption=captions[k], credit=credit,
                      hosting="copy" if self.kind == "bed_bank" else "hotlink") for k in range(n)]

    def _content(self, h: dict) -> HotelContent:
        lat, lon, name = h["lat"], h["lon"], h["name"]
        address = f"{h['number']} {h['street']}, {h['place']}"
        if self.kind == "bed_bank":  # renamed, re-addressed and pinned a little off, like real bed bank feeds
            j = _seed("jitter", h["seed"])
            lat, lon = _shift(lat, lon, j.uniform(-45, 45), j.uniform(-45, 45))
            name = f"{name.upper()} HOTEL"
            address = f"{h['street'].replace('Street', 'St.').replace('Road', 'Rd.')} {h['number']}, {h['place'].upper()}"
        elif self.kind == "hotel_chain":
            name = f"{name} Hotel"
        stars = h["stars"]
        desc = {
            "hotel_chain": f"{name} is a {stars}-star {CHAIN} property on {h['street']}, a short walk from the centre of "
                           f"{h['place']}. Rooms are quiet and soundproofed, breakfast is cooked to order, and members get "
                           f"late check-out on request. Sandbox content: the property is invented.",
            "booking_site": f"{stars}-star hotel in {h['place']}, {h['number']} {h['street']}. Guests rate the location and "
                            f"the staff highly. Sandbox content: the property is invented.",
            "bed_bank": None,
        }[self.kind]
        return HotelContent(
            partner_ref=f"{self.id[:3].upper()}{h['seed'].replace('.', '').replace('-', '')}",
            name=name, address=address, lat=round(lat, 6), lon=round(lon, 6), stars=stars,
            review_score=None if self.kind == "bed_bank" else h["score"] if self.kind == "booking_site" else round(h["score"] - 0.2, 1),
            review_count=None if self.kind == "bed_bank" else h["reviews"] if self.kind == "booking_site" else h["reviews"] // 4,
            description=desc, amenities=h["amenities"] if self.kind != "bed_bank" else h["amenities"][:5],
            house_rules=RULES[:4] if self.kind != "bed_bank" else [],
            check_in_time="15:00" if self.kind != "bed_bank" else "14:00", check_out_time="11:00",
            cancellation_summary="Policy depends on the rate: refundable rates cancel free until 2 days before arrival.",
            photos=self._photos(h), phone="+00 000 000 000" if self.kind == "hotel_chain" else None,
            codes={"giata": h["giata"]} if self.kind == "hotel_chain" or (self.kind == "booking_site" and h["i"] % 2 == 0) else {},
        )

    # Rates ----------------------------------------------------------------

    def _rates(self, h: dict, q: HotelQuery) -> list[RoomOffer]:
        r = _seed("rates", self.id, h["seed"], q.check_in, q.check_out, q.guests, q.rooms)
        per_room = math.ceil(q.guests / q.rooms)
        free_until = (date.fromisoformat(q.check_in) - timedelta(days=2)).isoformat()
        out = []
        for k in h["rooms"]:
            cls, bed_word, bed, occupancy, factor = ROOMS[k]
            if occupancy < per_room or r.random() < (0.25 if self.kind == "bed_bank" else 0.1):
                continue
            base = h["nightly"] * factor * {"booking_site": 1.0, "hotel_chain": 0.97, "bed_bank": 0.93}[self.kind]
            name = {"booking_site": f"{cls} {bed_word.title()} Room", "hotel_chain": f"{cls} Room, {bed.capitalize()}",
                    "bed_bank": f"{cls.upper()} {bed_word.upper()}"}[self.kind]
            if cls in ("Junior Suite", "Family") and self.kind != "bed_bank":
                name = f"{cls} ({bed})"
            plans = {"booking_site": [("Room only", False, 0.92), ("Room only", True, 1.0), ("Breakfast included", True, 1.12)],
                     "hotel_chain": [("Breakfast included", True, 1.02), ("Room only", False, 0.9)],
                     "bed_bank": [("Room only", False, 0.88), ("Half board", True, 1.15)]}[self.kind]
            for j, (meal, refundable, mult) in enumerate(plans):
                if j == 2 and r.random() < 0.5:
                    continue
                nightly = round(base * mult * r.uniform(0.96, 1.04), 2) * q.rooms
                total = round(nightly * q.nights, 2)
                out.append(RoomOffer(
                    partner_ref=hashlib.sha256(f"{self.id}|{h['seed']}|{k}|{j}|{q.model_dump_json()}".encode()).hexdigest()[:16],
                    room_name=name, room_type=room_type(name, bed), bed_type=bed, max_occupancy=occupancy, rooms=q.rooms,
                    price_per_night=round(total / q.nights, 2), total=total, currency="EUR",
                    taxes_included=round(total * 0.1 / 1.1, 2) if self.kind == "booking_site" else None,
                    fees_at_property=round(2.5 * q.guests * q.nights, 2) if self.kind == "hotel_chain" else None,
                    meal_plan=meal, refundable=refundable,
                    cancellation=f"Free cancellation until {free_until} 23:59 (property time)" if refundable else "Non-refundable",
                    available=r.randint(1, 6),
                ))
        return out

    async def search_hotels(self, q: HotelQuery) -> list[HotelResult]:
        results = []
        for h in catalog(q.lat, q.lon, q.place, q.radius_km):
            if not self._sells(h):
                continue
            offers = self._rates(h, q)
            if offers:
                results.append(HotelResult(content=self._content(h), offers=offers))
        return results

    # Checkout: the partner's page opens with the stay filled in from the link ---------------

    def deep_link(self, offer: Offer, session_id: str, return_url: str) -> str:
        s = offer.stay
        params = {"return_url": return_url, "aid": "aether", "hotel": s.hotel_name, "room": s.room_name,
                  "check_in": s.check_in, "check_out": s.check_out, "guests": s.guests, "rooms": s.rooms,
                  "rate": offer.partner_ref}
        return f"{get_settings().api_base_url}/sandbox/{self.id}/checkout/{session_id}?{urlencode(params)}"

    async def start_checkout(self, offer: Offer, session_id: str, return_url: str) -> CheckoutStart:
        return CheckoutStart(redirect_url=self.deep_link(offer, session_id, return_url), partner_session_ref=f"sbx_{session_id}")

    def confirm(self, session_id: str, offer: Offer, travellers: list[dict]) -> PartnerBooking:
        booking = super().confirm(session_id, offer, travellers)
        if self.reports_commission and booking.price is not None:  # this partner's booking report includes our fee
            booking = booking.model_copy(update={
                "fee_rate": self.commission_rate, "commission": round(booking.price * self.commission_rate, 2),
                "commission_currency": booking.currency, "commission_status": "pending"})  # approved after the stay
            self._store(booking)
        return booking


HOTEL_SANDBOXES = [
    HotelSandbox("sandbox_stays", "Stays sandbox", "booking_site", 0.04, reports_commission=True),
    HotelSandbox("sandbox_chain", f"{CHAIN} Hotels sandbox", "hotel_chain", 0.03, reports_commission=False),
    HotelSandbox("sandbox_bedbank", "Bedbank sandbox", "bed_bank", 0.06, reports_commission=True),
]
