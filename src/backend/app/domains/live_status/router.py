from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import current_user, require_admin
from app.db.models import TripSegment
from app.db.session import get_db
from app.domains.live_status import service
from app.domains.live_status.schemas import LiveSegmentOut, SandboxFeedIn, StatusEvent
from app.domains.trips import service as trips
from app.integrations.mock.status import SANDBOX_STATUS, SandboxStatus

router = APIRouter(tags=["live"])


@router.get("/live/segments", response_model=list[LiveSegmentOut])
async def live_segments(trip_key: str | None = None, user: str = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """The user's followed segments with their current status and the last few events. Sandbox feeds say so."""
    return [await service.live_view(seg, limit=10) for seg in await trips.active_segments(db, user, trip_key)]


@router.get("/live/segments/{segment_id}", response_model=LiveSegmentOut)
async def live_segment(segment_id: str, user: str = Depends(current_user), db: AsyncSession = Depends(get_db)):
    return await service.live_view(await trips.own_segment(db, user, segment_id))


@router.post("/live/segments/{segment_id}/refresh", response_model=LiveSegmentOut)
async def refresh_segment(segment_id: str, user: str = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Ask the feed now (at most once per LIVE_STATUS_MIN_REFRESH_S per service, shared by everyone on it)."""
    seg = await trips.own_segment(db, user, segment_id)
    await service.poll(trips.ref_of(seg))
    return await service.live_view(seg)


@router.get("/live/events", response_model=list[StatusEvent])
async def live_events(since: datetime | None = Query(default=None, description="Only events observed after this time"),
                      trip_key: str | None = None, user: str = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Recent status events across the user's segments, newest first. The client decides what reaches the timeline."""
    return await service.recent_events(db, user, since, trip_key)


@router.post("/admin/live/segments/{segment_id}/sandbox", response_model=LiveSegmentOut, tags=["admin"],
             dependencies=[Depends(require_admin)])
async def sandbox_feed(segment_id: str, body: SandboxFeedIn, db: AsyncSession = Depends(get_db)):
    """Make the sandbox status feed report a gate or platform change, a delay, a cancellation, a diversion or a belt.
    Booked trains read the seller's feed: drive those with /v1/admin/bookings/{id}/sandbox-rail."""
    seg = await db.get(TripSegment, segment_id)
    if not seg:
        raise HTTPException(404, "Segment not found")
    ref = trips.ref_of(seg)
    provider, feed = service.feed_of(ref)
    if not isinstance(provider, SandboxStatus):
        raise HTTPException(404, "This segment is not on the sandbox feed (booked trains: /v1/admin/bookings/{id}/sandbox-rail)")
    if seg.mode == "train" and (body.gate or body.belt):
        raise HTTPException(422, "Trains have platforms, not gates or belts")
    if seg.mode == "flight" and body.platform:
        raise HTTPException(422, "Flights have gates, not platforms")
    changes = body.model_dump()
    if changes["diverted_to"] and seg.mode == "flight":
        changes["diverted_to"] = changes["diverted_to"].upper()
    SANDBOX_STATUS.inject(feed, **changes)
    await service.poll(ref, force=True)
    return await service.live_view(seg)
