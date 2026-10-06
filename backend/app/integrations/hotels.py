"""The hotel side of the partner contract. Spec: product doc §5.2–5.3.

A hotel partner (booking site, hotel chain or bed bank) answers one search with its
properties near a point, each with public content and the room offers it can sell for the
dates. Aether merges the same property across partners (`app/domains/hotels/merge.py`),
and the user books one room offer at the partner that sells it: payment, deposit and guest
data stay there. Our revenue is the partner's affiliate fee on the confirmed stay.
"""

from abc import abstractmethod
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.integrations.base import Offer, Partner, SearchQuery, StayDetails  # noqa: F401  (re-exported)

PartnerKind = Literal["booking_site", "hotel_chain", "bed_bank"]


class HotelQuery(BaseModel):
    place: str = Field(min_length=1, max_length=200)  # city or area, as the user picked it: "Brera, Milan"
    lat: float = Field(ge=-90, le=90)  # search point; distances are measured from here
    lon: float = Field(ge=-180, le=180)
    check_in: str  # YYYY-MM-DD
    check_out: str
    guests: int = Field(default=2, ge=1, le=16)
    rooms: int = Field(default=1, ge=1, le=8)
    radius_km: float = Field(default=5, gt=0, le=50)

    @model_validator(mode="after")
    def _dates(self) -> "HotelQuery":
        if self.check_out <= self.check_in:
            raise ValueError("check_out must be after check_in")
        if self.rooms > self.guests:
            raise ValueError("at least one guest per room")
        return self

    @property
    def nights(self) -> int:
        from datetime import date

        return (date.fromisoformat(self.check_out) - date.fromisoformat(self.check_in)).days


class Photo(BaseModel):
    url: str  # where the partner publishes it
    caption: str | None = None
    credit: str  # shown under the photo: "Photo: Expedia", "Photo: hotel website"
    # hotlink: the browser may load `url` directly. copy: the partner requires a hosted copy,
    # so Aether serves it from its own photo store (`/v1/hotels/photos/{id}`).
    hosting: Literal["hotlink", "copy"] = "hotlink"


class HotelContent(BaseModel):
    """Public property content as one partner publishes it."""

    partner_ref: str  # the partner's property id
    name: str
    address: str
    lat: float
    lon: float
    stars: float | None = None  # official classification, 0–5
    review_score: float | None = None  # normalized to 0–10
    review_count: int | None = None
    description: str | None = None
    amenities: list[str] = []
    house_rules: list[str] = []
    check_in_time: str | None = None  # "15:00"
    check_out_time: str | None = None
    cancellation_summary: str | None = None  # the property's general policy; each room offer carries its own rule
    photos: list[Photo] = []
    phone: str | None = None
    # Shared property codes when the partner exposes them (GIATA is the industry mapping key).
    codes: dict[str, str] = {}


class RoomOffer(BaseModel):
    partner_ref: str  # the partner's rate or offer id
    room_name: str  # as the partner names it: "Deluxe King Room"
    room_type: str  # normalized for comparing across partners: "deluxe-king"
    bed_type: str | None = None
    max_occupancy: int
    rooms: int  # how many of this room the offer is for
    price_per_night: float  # all rooms, averaged over the stay
    total: float  # what the user pays the partner for the stay, all rooms
    currency: str
    # Taxes and fees when the partner returns them. `included` = already in `total`;
    # `excluded` = paid at the property on top of `total` (e.g. city tax).
    taxes_included: float | None = None
    fees_at_property: float | None = None
    meal_plan: str = "Room only"
    refundable: bool
    cancellation: str  # "Free cancellation until 19 Oct 23:59", "Non-refundable"
    available: int | None = None  # rooms left, when the partner says


class HotelResult(BaseModel):
    content: HotelContent
    offers: list[RoomOffer]


class HotelPartner(Partner):
    kind: PartnerKind
    modes = ("hotels",)
    commission_rate: float  # affiliate fee as a share of the final price the partner reports (0.04 = 4 %)

    @abstractmethod
    async def search_hotels(self, q: HotelQuery) -> list[HotelResult]: ...

    def deep_link(self, content: HotelContent, offer: RoomOffer, q: HotelQuery, session_id: str, return_url: str) -> str:
        """The partner's checkout URL with hotel, dates, room and guests filled in."""
        raise NotImplementedError

    async def search(self, q: SearchQuery) -> list[Offer]:
        """The flat `/v1/search` view of hotel inventory is not used for hotels; Explore uses `/v1/hotels/search`."""
        return []
