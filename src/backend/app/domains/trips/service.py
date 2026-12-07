"""Segments the user follows live: the only trip data PFLAY's server holds (ADR 0018).

A segment is a flight or a train by its identifiers. It belongs to the signed-in user, is deleted on request (one
segment or a whole trip key) and expires `segment_grace_h` hours after its scheduled arrival, when the live status
worker purges it. The trip itself (title, people, notes, documents, spend) lives in the user's iCloud.
"""

import re
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.models import Booking, TripSegment
from app.domains.stations.directory import directory
from app.domains.trips.schemas import SegmentIn
from app.integrations.base import RailDetails
from app.integrations.status import SegmentRef


def utcnow() -> datetime:
    return datetime.now(UTC)


def ref_of(seg: TripSegment) -> SegmentRef:
    return SegmentRef(mode=seg.mode, carrier=seg.carrier, number=seg.number, service_date=seg.service_date,
                      origin=seg.origin, destination=seg.destination, departs_at=seg.departs_at,
                      arrives_at=seg.arrives_at, booking_id=seg.booking_id)


async def subscribe(db: AsyncSession, user: str, body: SegmentIn, booking_id: str | None = None) -> tuple[TripSegment, bool]:
    """Follow a segment; the same service followed again updates its times and trip key. Returns (segment, created)."""
    if body.mode == "train":
        d = directory()
        for sid in (body.origin, body.destination):
            if not d.get(sid):
                raise HTTPException(422, f"{sid} is not a station in the directory (/v1/stations)")
    expires = body.arrives_at.astimezone(UTC) + timedelta(hours=get_settings().segment_grace_h)
    if expires <= utcnow():
        raise HTTPException(422, "This segment has already ended")
    service_date = body.departs_at.date().isoformat()
    seg = await db.scalar(select(TripSegment).where(
        TripSegment.user_id == user, TripSegment.mode == body.mode, TripSegment.carrier == body.carrier,
        TripSegment.number == body.number, TripSegment.service_date == service_date, TripSegment.origin == body.origin))
    created = seg is None
    if created:
        count = await db.scalar(select(func.count()).select_from(TripSegment).where(TripSegment.user_id == user))
        if count >= get_settings().max_segments_per_user:
            raise HTTPException(409, "Too many followed segments; delete ended trips first")
        seg = TripSegment(user_id=user, mode=body.mode, carrier=body.carrier, number=body.number,
                          service_date=service_date, origin=body.origin)
        db.add(seg)
    seg.destination = body.destination
    seg.departs_at = body.departs_at.isoformat(timespec="minutes")
    seg.arrives_at = body.arrives_at.isoformat(timespec="minutes")
    seg.expires_at = expires
    seg.trip_key = body.trip_key or seg.trip_key
    seg.booking_id = booking_id or seg.booking_id
    await db.commit()
    await db.refresh(seg)
    return seg, created


def split_train_number(number: str, operator: str) -> tuple[str, str]:
    """"FR 9615" → ("FR", "9615"); "Empire Service 283" (Amtrak) → ("AMTRAK", "283")."""
    m = re.fullmatch(r"([A-Za-z]{1,8})\s*(\d{1,6})", number.strip())
    if m:
        return m.group(1).upper(), m.group(2)
    digits = re.search(r"(\d{1,6})\s*$", number)
    prefix = re.sub(r"[^A-Z]", "", operator.upper())[:8]
    if not digits or not prefix:
        raise HTTPException(422, f"Train {number} has no number a live feed can follow")
    return prefix, digits.group(1)


def _local(iso: str, station_id: str) -> datetime:
    station = directory().get(station_id)
    try:
        tz = ZoneInfo(station.tz) if station and station.tz else UTC
    except (KeyError, ValueError):
        tz = UTC
    return datetime.fromisoformat(iso).replace(tzinfo=tz)


async def subscribe_booking(db: AsyncSession, user: str, booking_id: str, trip_key: str | None) -> list[TripSegment]:
    """Follow every leg of a train booked through Explore. Only identifiers are copied: no traveller, seat or price.
    When the seller reports live updates (`rail.live`), the legs read them from the booking (ADR 0006)."""
    b = await db.get(Booking, booking_id)
    if not b or b.user_id != user:
        raise HTTPException(404, "Booking not found")
    if b.mode != "trains" or not b.rail:
        raise HTTPException(422, "Only train bookings carry the legs a live feed follows")
    if b.status in ("cancelled", "refunded"):
        raise HTTPException(409, f"This booking is {b.status}")
    rail = RailDetails(**b.rail)
    out = []
    for leg in rail.legs:
        carrier, number = split_train_number(leg.number, leg.operator)
        body = SegmentIn(mode="train", carrier=carrier, number=number, origin=leg.origin_id,
                         destination=leg.destination_id, departs_at=_local(leg.depart, leg.origin_id),
                         arrives_at=_local(leg.arrive, leg.destination_id), trip_key=trip_key)
        seg, _ = await subscribe(db, user, body, booking_id=b.id if rail.live else None)
        out.append(seg)
    return out


async def own_segment(db: AsyncSession, user: str, segment_id: str) -> TripSegment:
    seg = await db.get(TripSegment, segment_id)
    if not seg or seg.user_id != user or _expired(seg):
        raise HTTPException(404, "Segment not found")
    return seg


def _expired(seg: TripSegment) -> bool:
    exp = seg.expires_at if seg.expires_at.tzinfo else seg.expires_at.replace(tzinfo=UTC)
    return exp <= utcnow()


async def active_segments(db: AsyncSession, user: str | None = None, trip_key: str | None = None) -> list[TripSegment]:
    q = select(TripSegment).where(TripSegment.expires_at > utcnow()).order_by(TripSegment.departs_at)
    if user is not None:
        q = q.where(TripSegment.user_id == user)
    if trip_key:
        q = q.where(TripSegment.trip_key == trip_key)
    return list((await db.scalars(q)).all())


async def delete_segment(db: AsyncSession, user: str, segment_id: str) -> None:
    seg = await db.get(TripSegment, segment_id)
    if not seg or seg.user_id != user:
        raise HTTPException(404, "Segment not found")
    await db.delete(seg)
    await db.commit()


async def delete_trip(db: AsyncSession, user: str, trip_key: str) -> int:
    res = await db.execute(delete(TripSegment).where(TripSegment.user_id == user, TripSegment.trip_key == trip_key))
    await db.commit()
    return res.rowcount or 0


async def purge_expired(db: AsyncSession) -> int:
    """Segments past their end are deleted, not archived: the trip's history is the user's, in iCloud."""
    res = await db.execute(delete(TripSegment).where(TripSegment.expires_at <= utcnow()))
    await db.commit()
    return res.rowcount or 0
