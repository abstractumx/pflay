from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.integrations.base import ArtDetails, Offer, RailDetails, StayDetails, TicketDetails


class BookingEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    status: str
    source: str
    note: str | None
    created_at: datetime


class BookingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    user_id: str | None
    partner_id: str
    partner_name: str
    partner_ref: str
    confirmation_code: str | None
    mode: str
    title: str
    start: str | None
    end: str | None
    origin: str | None
    destination: str | None
    place: str | None
    travellers: list[dict]
    price: float | None
    currency: str | None
    status: str
    cancellation_rules: str | None
    manage_url: str | None
    cancel_url: str | None
    car_mode: str | None
    provider: str | None
    service_level: str | None
    fee_rate: float | None
    commission: float | None
    commission_currency: str | None
    commission_status: str | None
    stay: StayDetails | None = None
    rail: RailDetails | None = None
    ticket: TicketDetails | None = None
    art: ArtDetails | None = None
    source: str
    created_at: datetime
    updated_at: datetime
    events: list[BookingEventOut]


class CheckoutIn(BaseModel):
    offer_id: str


class CheckoutOut(BaseModel):
    session_id: str
    redirect_url: str
    checkout: Literal["hosted", "deep_link", "affiliate"]


class SessionOut(BaseModel):
    id: str
    state: str
    partner_id: str
    mode: str
    offer: Offer
    booking: BookingOut | None


class ManualConfirmIn(BaseModel):
    """For deep-link partners that send no callback: the user reports the booking."""

    confirmation_code: str = Field(min_length=3, max_length=64)
    travellers: list[str] = []


class AbandonIn(BaseModel):
    outcome: Literal["cancelled", "failed"]


class SandboxStatusIn(BaseModel):
    status: Literal["confirmed", "changed", "cancelled", "refunded"]
