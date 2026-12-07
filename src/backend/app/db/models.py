"""Booking tables (full bookings, travellers included, ADR 0006) and followed trip segments (identifiers only, ADR 0018)."""

import uuid
from datetime import UTC, datetime

from sqlalchemy import JSON, DateTime, Float, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


def _id() -> str:
    return uuid.uuid4().hex


def _now() -> datetime:
    return datetime.now(UTC)


class CheckoutSession(Base):
    """One hand-off to a partner checkout. Payment happens at the partner, never here."""

    __tablename__ = "checkout_sessions"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    user_id: Mapped[str] = mapped_column(String(128), index=True)
    partner_id: Mapped[str] = mapped_column(String(64))
    mode: Mapped[str] = mapped_column(String(16))
    offer: Mapped[dict] = mapped_column(JSON)  # snapshot of the offer the user chose
    # created → redirected (hosted checkout) | external (deep link) → completed | failed
    state: Mapped[str] = mapped_column(String(16), default="created")
    partner_session_ref: Mapped[str | None] = mapped_column(String(128), index=True)
    booking_id: Mapped[str | None] = mapped_column(ForeignKey("bookings.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, onupdate=_now)


class Booking(Base):
    __tablename__ = "bookings"
    __table_args__ = (UniqueConstraint("partner_id", "partner_ref"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    user_id: Mapped[str | None] = mapped_column(String(128), index=True)  # None until matched to a session
    session_id: Mapped[str | None] = mapped_column(String(32))
    partner_id: Mapped[str] = mapped_column(String(64))
    partner_name: Mapped[str] = mapped_column(String(128))
    partner_ref: Mapped[str] = mapped_column(String(128))  # partner's booking/order id
    confirmation_code: Mapped[str | None] = mapped_column(String(64))
    mode: Mapped[str] = mapped_column(String(16))  # flights | hotels | trains | cars | events
    title: Mapped[str] = mapped_column(String(256))
    start: Mapped[str | None] = mapped_column(String(32))  # local ISO time at the place of travel
    end: Mapped[str | None] = mapped_column(String(32))
    origin: Mapped[str | None] = mapped_column(String(128))
    destination: Mapped[str | None] = mapped_column(String(128))
    place: Mapped[str | None] = mapped_column(String(256))  # property, venue or pickup desk
    travellers: Mapped[list] = mapped_column(JSON, default=list)  # passengers or guests
    price: Mapped[float | None] = mapped_column(Float)
    currency: Mapped[str | None] = mapped_column(String(3))
    # pending | confirmed | changed | cancelled | refunded
    status: Mapped[str] = mapped_column(String(16), default="pending")
    cancellation_rules: Mapped[str | None] = mapped_column(Text)
    manage_url: Mapped[str | None] = mapped_column(String(1024))
    cancel_url: Mapped[str | None] = mapped_column(String(1024))
    car_mode: Mapped[str | None] = mapped_column(String(8))  # cars: rent | ride
    provider: Mapped[str | None] = mapped_column(String(64))  # Uber, SIXT… when not the partner itself
    service_level: Mapped[str | None] = mapped_column(String(64))  # ride level or rental vehicle class
    # Our affiliate fee, only as the partner reports it (never computed here).
    fee_rate: Mapped[float | None] = mapped_column(Float)
    commission: Mapped[float | None] = mapped_column(Float)
    commission_currency: Mapped[str | None] = mapped_column(String(3))
    commission_status: Mapped[str | None] = mapped_column(String(16))  # pending | approved | reversed
    # Hotels: hotel, room, dates, guest and room counts, nightly price, meal plan (StayDetails). No guest names.
    stay: Mapped[dict | None] = mapped_column(JSON)
    rail: Mapped[dict | None] = mapped_column(JSON)  # trains: legs and connections, with station ids
    ticket: Mapped[dict | None] = mapped_column(JSON)  # trains: reference, coach, seat, links, cancel deadline, live delay
    art: Mapped[dict | None] = mapped_column(JSON)  # art: the work, invoice, certificate, shipping status
    source: Mapped[str] = mapped_column(String(16))  # webhook | postback | status_api | manual
    raw: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, onupdate=_now)

    events: Mapped[list["BookingEvent"]] = relationship(
        back_populates="booking", order_by="BookingEvent.created_at", lazy="selectin"
    )


class BookingEvent(Base):
    """Status history and webhook log; the unique partner event id makes replays harmless."""

    __tablename__ = "booking_events"
    __table_args__ = (UniqueConstraint("partner_id", "partner_event_id"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    booking_id: Mapped[str] = mapped_column(ForeignKey("bookings.id"), index=True)
    partner_id: Mapped[str] = mapped_column(String(64))
    partner_event_id: Mapped[str | None] = mapped_column(String(128))
    status: Mapped[str] = mapped_column(String(16))
    source: Mapped[str] = mapped_column(String(16))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    booking: Mapped[Booking] = relationship(back_populates="events")


class HotelPhoto(Base):
    """A partner photo PFLAY serves from its own store, for partners that forbid hotlinking."""

    __tablename__ = "hotel_photos"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)  # sha256 of the source URL, truncated
    partner_id: Mapped[str] = mapped_column(String(64))
    source_url: Mapped[str] = mapped_column(String(2048))
    credit: Mapped[str] = mapped_column(String(256))
    content_type: Mapped[str | None] = mapped_column(String(64))
    stored: Mapped[bool] = mapped_column(default=False)  # copy saved under settings.media_dir
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class StationRequest(Base):
    """A station the directory lacks: a data gap to fill, never a free-text trip."""

    __tablename__ = "station_requests"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    user_id: Mapped[str] = mapped_column(String(128))
    query: Mapped[str] = mapped_column(String(256))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class TripSegment(Base):
    """A flight or train the user follows live (ADR 0018). Identifiers only: no names, documents, notes, seats,
    prices or free text. Deleted by the user, or by the live status worker once `expires_at` has passed."""

    __tablename__ = "trip_segments"
    __table_args__ = (UniqueConstraint("user_id", "mode", "carrier", "number", "service_date", "origin"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    user_id: Mapped[str] = mapped_column(String(128), index=True)
    trip_key: Mapped[str | None] = mapped_column(String(64), index=True)  # opaque client id grouping a trip's segments
    mode: Mapped[str] = mapped_column(String(8))  # flight | train
    carrier: Mapped[str] = mapped_column(String(8))  # IATA / ICAO airline code, or the train's service prefix
    number: Mapped[str] = mapped_column(String(8))
    service_date: Mapped[str] = mapped_column(String(10))  # local date of the scheduled departure
    origin: Mapped[str] = mapped_column(String(64))  # IATA code or station id
    destination: Mapped[str] = mapped_column(String(64))
    departs_at: Mapped[str] = mapped_column(String(32))  # scheduled, local ISO time with offset
    arrives_at: Mapped[str] = mapped_column(String(32))
    # Trains booked through Explore with a live seller feed: the booking whose operator updates answer.
    booking_id: Mapped[str | None] = mapped_column(ForeignKey("bookings.id", ondelete="SET NULL"))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)  # UTC: arrival + grace
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
