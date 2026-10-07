"""The contract every travel partner adapter implements.

Search returns normalized offers. Checkout always hands the user to the partner
(hosted checkout or deep link), so card data never reaches Aether. Bookings come back
through the partner's webhook, its booking-status API, or a manual confirmation.
"""

from abc import ABC, abstractmethod
from typing import Literal

from pydantic import BaseModel, Field, model_validator

Mode = Literal["flights", "hotels", "trains", "cars", "events", "art"]
BookingStatus = Literal["pending", "confirmed", "changed", "cancelled", "refunded"]
CarMode = Literal["rent", "ride"]  # rental cars and ride-hailing never share a result list
CommissionStatus = Literal["pending", "approved", "reversed"]


class SearchQuery(BaseModel):
    mode: Mode
    origin: str | None = None  # IATA code, station or city
    destination: str | None = None
    city: str | None = None  # hotels, cars (pickup), events
    start_date: str  # YYYY-MM-DD
    end_date: str | None = None
    travellers: int = Field(default=1, ge=1, le=9)
    keyword: str | None = None  # events
    # Cars: the user picks rent or ride before anything is searched.
    car_mode: CarMode | None = None
    start_time: str | None = None  # HH:MM local: ride pickup time, rental pickup time
    end_time: str | None = None  # HH:MM local: rental return time
    dropoff: str | None = None  # rental return location when different from pickup (`city`)
    # Trains: station ids from the directory (/v1/stations). Free text never reaches a train search.
    origin_id: str | None = None
    destination_id: str | None = None

    @model_validator(mode="after")
    def _cars_need_a_mode(self):
        if self.mode == "cars" and not self.car_mode:
            raise ValueError("Cars search needs car_mode: 'rent' or 'ride'")
        if self.mode == "trains" and not (self.origin_id and self.destination_id):
            raise ValueError("Trains search needs origin_id and destination_id from the station directory")
        return self


class Inclusions(BaseModel):
    """What a rental price includes, as the provider states it."""

    insurance: str | None = None
    mileage: str | None = None
    deposit: str | None = None


class RailLeg(BaseModel):
    operator: str
    number: str  # train number as the operator shows it, e.g. "FR 9615"
    origin_id: str
    origin: str
    destination_id: str
    destination: str
    depart: str  # local ISO time
    arrive: str
    platform_from: str | None = None
    platform_to: str | None = None


class RailConnection(BaseModel):
    """The free time between two trains, judged like a flight connection gap."""

    station_id: str
    station: str
    arrive: str
    depart: str
    gap_min: int  # arrival → next departure
    minimum: int  # minimum transfer time at this station
    walk_min: int | None = None  # platform to platform, when the feed has platforms
    walk_note: str | None = None
    buffer_min: int  # gap − minimum − walk
    status: Literal["safe", "tight"]


class RailDetails(BaseModel):
    legs: list[RailLeg]
    connections: list[RailConnection] = []
    changes: int = 0
    travel_class: str  # "Standard", "First", "2nd"…
    refund_rule: str
    seller: str  # who takes the payment (Trainline, Rail Europe, the carrier…)
    apple_pay: bool = False  # only when the seller offers it
    pet_rule: str | None = None
    luggage_rule: str | None = None
    live: bool = False  # the operator feed reports delays and platforms


class FeeQuote(BaseModel):
    """Aether's fee as the partner quotes it before redirect; shown as its own line."""

    kind: Literal["referral", "service"]  # referral: paid to Aether by the seller; service: added to your total
    rate: float | None = None
    amount: float | None = None
    currency: str | None = None
    added_to_price: bool = False
    note: str | None = None


class ArtShipping(BaseModel):
    method: Literal["carry", "ship"]
    carrier: str | None = None
    tracking: str | None = None
    status: Literal["preparing", "shipped", "delivered", "damaged", "lost"] | None = None
    price: float | None = None
    insured_value: float | None = None
    eta: str | None = None  # YYYY-MM-DD


class ArtDetails(BaseModel):
    """An artwork bought on a trip: what it is, and what getting it home involves."""

    artist: str
    title: str
    year: int | None = None
    medium: str
    width_cm: float
    height_cm: float
    depth_cm: float  # packed depth (frame or crate included)
    weight_kg: float  # packed weight
    edition: str | None = None  # "3/25" for prints and photographs; None for a unique work
    certificate: bool = True  # certificate of authenticity issued by the gallery
    gallery: str
    gallery_id: str
    ships_from: str  # ISO country of the gallery
    carry_ok: bool  # the gallery packs it for hand carry (rolled or small)
    ship_price: float | None = None  # gallery's insured shipping quote to the traveller's home
    ship_days: int | None = None
    invoice_url: str | None = None  # after purchase
    certificate_url: str | None = None
    shipping: ArtShipping | None = None


class TicketDetails(BaseModel):
    reference: str | None = None  # ticket / booking reference on the ticket itself
    coach: str | None = None
    seat: str | None = None
    wallet_url: str | None = None
    pdf_url: str | None = None
    cancel_by: str | None = None  # local ISO time: last moment to cancel under the refund rule
    delay_min: int | None = None  # live, from the operator feed
    platform: str | None = None  # live departure platform
    payer: str = "You"


class StayDetails(BaseModel):
    """Carried on a hotel room's `Offer` so checkout and the booking keep hotel, room and guests."""

    hotel_id: str  # Aether hotel id (merged across partners)
    hotel_name: str
    address: str
    lat: float
    lon: float
    room_name: str
    room_type: str
    bed_type: str | None = None
    meal_plan: str
    check_in: str
    check_out: str
    check_in_time: str | None = None
    check_out_time: str | None = None
    nights: int
    guests: int
    rooms: int
    price_per_night: float
    taxes_included: float | None = None
    fees_at_property: float | None = None


class PartnerInfo(BaseModel):
    id: str
    name: str
    mock: bool  # sandbox inventory, never shown as live


class Offer(BaseModel):
    id: str  # Aether offer id: "<partner>:<partner offer id>"
    partner_ref: str  # the partner's own offer id
    mode: Mode
    partner: PartnerInfo
    title: str  # carrier, property, operator, rental company or event
    subtitle: str | None = None
    price: float | None  # total for all travellers; None when the partner does not quote one
    currency: str | None
    start: str | None  # local ISO time
    end: str | None
    origin: str | None = None
    destination: str | None = None
    place: str | None = None
    duration_min: int | None = None
    stops: int | None = None
    route: list[str] | None = None  # flights: airport codes in flight order, e.g. ["MXP", "FRA", "JFK"]
    provider: str | None = None  # who delivers the service (Uber, SIXT…) when it differs from the partner
    car_mode: CarMode | None = None
    service_level: str | None = None  # ride: Standard | XL | Premium; rental: vehicle class
    eta_min: int | None = None  # ride: minutes until the car reaches the pickup
    price_max: float | None = None  # upper end when the provider quotes an estimate range (rides)
    inclusions: Inclusions | None = None  # rentals
    handoff_url: str | None = None  # affiliate: provider link with the search applied (session id added at checkout)
    availability: str  # e.g. "4 seats left", "Available", "On sale"
    refundable: bool | None = None
    # hosted: partner checkout that reports back; deep_link: no report, the user confirms;
    # affiliate: provider's app or site, the booking and our fee come back by affiliate postback.
    checkout: Literal["hosted", "deep_link", "affiliate"]
    details: dict[str, str] = {}
    stay: StayDetails | None = None  # hotels: the room offer's hotel, room, dates and guests
    rail: RailDetails | None = None  # trains: legs, connections, class, refund rule, seller
    fee: FeeQuote | None = None  # Aether's fee as quoted, shown before redirect
    art: ArtDetails | None = None  # art: the work, its size and weight, shipping quote


class CheckoutStart(BaseModel):
    redirect_url: str
    partner_session_ref: str | None = None


class PartnerBooking(BaseModel):
    """A booking as the partner reports it."""

    partner_ref: str
    confirmation_code: str | None = None
    session_ref: str | None = None  # links the booking back to our checkout session
    status: BookingStatus
    mode: Mode
    title: str
    start: str | None = None
    end: str | None = None
    origin: str | None = None
    destination: str | None = None
    place: str | None = None
    travellers: list[dict] = []
    price: float | None = None
    currency: str | None = None
    cancellation_rules: str | None = None
    manage_url: str | None = None
    cancel_url: str | None = None
    car_mode: CarMode | None = None
    provider: str | None = None
    service_level: str | None = None
    # Our affiliate fee, only as the partner reports it. Never computed or assumed by Aether.
    fee_rate: float | None = None  # e.g. 0.05 for 5 %
    commission: float | None = None
    commission_currency: str | None = None
    commission_status: CommissionStatus | None = None
    stay: StayDetails | None = None  # hotels: hotel, room, dates and guest count as booked (no guest names)
    rail: RailDetails | None = None  # trains: what was booked, with station ids
    ticket: TicketDetails | None = None  # trains: reference, coach, seat, Wallet / PDF, cancel deadline, live delay
    art: ArtDetails | None = None  # art: invoice, certificate, shipping and its status
    raw: dict = {}


class Postback(BaseModel):
    """Server-to-server conversion report from an affiliate network or partner.

    Networks (Impact, Awin, Partnerize…) let us template the postback URL with their macros,
    so every affiliate partner reports in this one shape. `subid` is our checkout session id,
    passed in the outbound link.
    """

    token: str
    subid: str
    order_id: str  # partner's confirmation or trip id
    status: BookingStatus = "confirmed"
    amount: float | None = None  # final gross price
    currency: str | None = None
    commission: float | None = None  # our fee, if the partner has confirmed it
    rate: float | None = None  # our fee rate, if reported
    commission_status: CommissionStatus | None = None
    service_level: str | None = None
    start: str | None = None


class PartnerEvent(BaseModel):
    event_id: str
    booking: PartnerBooking
    note: str | None = None


def with_subid(url: str, session_id: str) -> str:
    """Add our checkout session id so the provider's postback can name it.

    With a signed affiliate program the outbound link is the network's tracking URL wrapping
    this one, carrying the session id as its sub-id (e.g. Impact `subId1`); swap that in here.
    """
    return f"{url}{'&' if '?' in url else '?'}partner_ref={session_id}"


class WebhookRejected(Exception):
    """Bad or missing signature; the request is answered 401 and nothing is stored."""


class Partner(ABC):
    id: str
    name: str
    modes: tuple[Mode, ...]
    mock: bool = False
    has_webhooks: bool = True

    @property
    def info(self) -> PartnerInfo:
        return PartnerInfo(id=self.id, name=self.name, mock=self.mock)

    @abstractmethod
    async def search(self, q: SearchQuery) -> list[Offer]: ...

    @abstractmethod
    async def start_checkout(self, offer: Offer, session_id: str, return_url: str) -> CheckoutStart: ...

    async def fetch_booking(self, session_id: str, partner_session_ref: str | None) -> PartnerBooking | None:
        """Ask the partner for the booking made in this checkout session, if any."""
        return None

    async def refresh(self, existing: PartnerBooking) -> PartnerBooking | None:
        """Current state of an existing booking, for partners without webhooks."""
        return None

    def parse_webhook(self, headers: dict[str, str], body: bytes) -> list[PartnerEvent]:
        raise WebhookRejected(f"{self.id} does not send webhooks")

    # Affiliate partners: the shared token their postbacks carry; None = no postbacks.
    postback_token: str | None = None

    def manage_links(self, offer: Offer, order_id: str) -> tuple[str | None, str | None]:
        """Where the traveller manages or cancels this booking at the provider."""
        return None, None
