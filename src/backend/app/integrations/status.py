"""The contract every live status provider implements (flight and rail status feeds).

A provider is asked about one segment by its identifiers (mode, carrier, number, service date, endpoints and
scheduled times) and answers with the segment's current status. It never learns who travels: the user's link to a
segment stays in the `trip_segments` table, and the status is cached per feed, shared by everyone on that service
(ADR 0018). A real flight feed (AE-013) joins `registry.status_provider()` once its key is set; until then the
labelled sandbox answers, and its status carries `provider.mock = true`.
"""

from abc import ABC, abstractmethod
from datetime import datetime, timedelta
from typing import Literal

from pydantic import BaseModel

from app.integrations.base import PartnerInfo

SegmentMode = Literal["flight", "train"]
Phase = Literal["scheduled", "departed", "arrived", "cancelled", "diverted"]


class SegmentRef(BaseModel):
    """What a provider needs to find a segment: identifiers only, never who travels."""

    mode: SegmentMode
    carrier: str  # flights: IATA (2) or ICAO (3) airline code; trains: the operator's service prefix (FR, ICE, TGV…)
    number: str
    service_date: str  # YYYY-MM-DD, local date of the scheduled departure
    origin: str  # flights: IATA airport code; trains: station id from the directory (domains/stations)
    destination: str
    departs_at: str  # scheduled, local ISO time with its UTC offset
    arrives_at: str
    booking_id: str | None = None  # trains booked through Explore: the seller's operator feed answers


class StopStatus(BaseModel):
    code: str  # IATA code or station id
    scheduled: str  # local ISO time with offset
    estimated: str | None = None
    actual: str | None = None
    terminal: str | None = None
    gate: str | None = None  # flights
    platform: str | None = None  # trains
    belt: str | None = None  # flights, arrival only


class SegmentStatus(BaseModel):
    phase: Phase
    departure: StopStatus
    arrival: StopStatus
    departure_delay_min: int = 0
    arrival_delay_min: int = 0
    delay_min: int = 0  # headline delay: departure until it leaves, arrival after
    diverted_to: str | None = None  # IATA code or station id
    provider: PartnerInfo  # mock = sandbox feed, never shown as live
    observed_at: datetime


class StatusProvider(ABC):
    id: str
    name: str
    mock: bool = False
    modes: tuple[SegmentMode, ...]

    @property
    def info(self) -> PartnerInfo:
        return PartnerInfo(id=self.id, name=self.name, mock=self.mock)

    async def info_for(self, seg: SegmentRef) -> PartnerInfo:
        """The label of `seg`'s feed before it has answered. A provider that relays someone else's feed overrides it."""
        return self.info

    def feed_key(self, seg: SegmentRef) -> str:
        """One feed per service: everyone on the same flight or train shares its poll and its cache entry."""
        return f"{self.id}:{seg.mode}:{seg.carrier}{seg.number}:{seg.service_date}:{seg.origin}"

    @abstractmethod
    async def fetch(self, seg: SegmentRef) -> SegmentStatus | None:
        """The segment's current status, or None when the feed knows nothing about it."""


def shifted(iso: str, minutes: int) -> str:
    return (datetime.fromisoformat(iso) + timedelta(minutes=minutes)).isoformat(timespec="minutes")


def phase_at(now: datetime, departs: datetime, arrives: datetime, cancelled: bool, diverted: bool) -> Phase:
    """Where the segment is, from its estimated times (delay included)."""
    if cancelled:
        return "cancelled"
    if diverted:
        return "diverted"
    if now >= arrives:
        return "arrived"
    if now >= departs:
        return "departed"
    return "scheduled"
