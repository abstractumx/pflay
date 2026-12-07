import re
from datetime import UTC, datetime, timedelta
from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator, model_validator

TRIP_KEY = r"^[A-Za-z0-9_-]{1,64}$"
FLIGHT_CARRIER = re.compile(r"^(?:[A-Z0-9]{2}|[A-Z]{3})$")  # IATA (2) or ICAO (3)
FLIGHT_NUMBER = re.compile(r"^[0-9]{1,4}[A-Z]?$")
TRAIN_CARRIER = re.compile(r"^[A-Z]{1,8}$")  # the service prefix the operator shows: FR, ICE, TGV, AMTRAK…
TRAIN_NUMBER = re.compile(r"^[0-9]{1,6}$")
AIRPORT = re.compile(r"^[A-Z]{3}$")


class SegmentIn(BaseModel):
    """A segment to follow live. Identifiers only: any other field (a name, a seat, a note, a price) is refused."""

    model_config = ConfigDict(extra="forbid")

    mode: Literal["flight", "train"]
    carrier: str = Field(min_length=1, max_length=8)
    number: str = Field(min_length=1, max_length=8)
    origin: str = Field(min_length=3, max_length=64, description="IATA code (flight) or station id (train)")
    destination: str = Field(min_length=3, max_length=64)
    departs_at: AwareDatetime = Field(description="Scheduled departure, local time with its UTC offset")
    arrives_at: AwareDatetime
    trip_key: str | None = Field(default=None, pattern=TRIP_KEY,
                                 description="Opaque client id grouping a trip's segments; never a title")

    @field_validator("carrier", "number")
    @classmethod
    def _upper(cls, v: str) -> str:
        return v.strip().upper().replace(" ", "")

    @model_validator(mode="after")
    def _identifiers(self):
        if self.mode == "flight":
            self.origin, self.destination = self.origin.strip().upper(), self.destination.strip().upper()
            if not FLIGHT_CARRIER.match(self.carrier) or not FLIGHT_NUMBER.match(self.number):
                raise ValueError("A flight is an airline code (AZ, DAL) and a flight number (610)")
            if not AIRPORT.match(self.origin) or not AIRPORT.match(self.destination):
                raise ValueError("Flight origin and destination are IATA airport codes")
        elif not TRAIN_CARRIER.match(self.carrier) or not TRAIN_NUMBER.match(self.number):
            raise ValueError("A train is the service prefix (FR, ICE) and the train number (9615)")
        if self.origin == self.destination:
            raise ValueError("Origin and destination are the same")
        span = self.arrives_at - self.departs_at
        if span <= timedelta(0) or span > timedelta(hours=36):
            raise ValueError("Arrival must come after departure, within 36 hours")
        return self


class FromBookingIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    booking_id: str = Field(max_length=32)
    trip_key: str | None = Field(default=None, pattern=TRIP_KEY)


class SegmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    trip_key: str | None
    mode: Literal["flight", "train"]
    carrier: str
    number: str
    service_date: str
    origin: str
    destination: str
    departs_at: str
    arrives_at: str
    booking_id: str | None
    expires_at: datetime
    created_at: datetime

    @field_validator("expires_at", "created_at")
    @classmethod
    def _utc(cls, v: datetime) -> datetime:
        return v if v.tzinfo else v.replace(tzinfo=UTC)  # SQLite hands back naive UTC


class DeletedOut(BaseModel):
    deleted: int
