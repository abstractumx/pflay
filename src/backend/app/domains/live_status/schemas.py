from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.domains.trips.schemas import SegmentOut
from app.integrations.base import PartnerInfo
from app.integrations.status import SegmentStatus

EventKind = Literal["gate_change", "platform_change", "delay", "cancellation", "diversion", "baggage_belt"]


class StatusEvent(BaseModel):
    """A change on a feed, found by diffing two polls. Stored per feed (no user); `segment_id` is filled on read."""

    id: str
    kind: EventKind
    mode: Literal["flight", "train"]
    endpoint: Literal["departure", "arrival"] | None = None  # delay: which time moved
    before: str | None = None
    after: str | None = None
    delay_min: int | None = None  # delay: the new headline delay
    text: str  # "Gate T1 B38 → T1 B42", "Delay +25 min", "Cancelled"
    observed_at: datetime
    provider: PartnerInfo  # mock = sandbox feed, never shown as live
    segment_id: str | None = None


class LiveSegmentOut(BaseModel):
    segment: SegmentOut
    provider: PartnerInfo  # which feed answers this segment, sandbox or not
    status: SegmentStatus | None  # None until the feed has answered
    events: list[StatusEvent]  # newest first


class SandboxFeedIn(BaseModel):
    """What the sandbox feed should report next (flights: gate, belt, diversion; trains: platform)."""

    model_config = ConfigDict(extra="forbid")

    gate: str | None = Field(default=None, max_length=8)
    platform: str | None = Field(default=None, max_length=8)
    delay_min: int | None = Field(default=None, ge=0, le=1440)
    cancelled: bool | None = None
    diverted_to: str | None = Field(default=None, max_length=64)
    belt: str | None = Field(default=None, max_length=8)
