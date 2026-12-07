from fastapi import APIRouter, Depends, Path, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import current_user
from app.db.session import get_db
from app.domains.trips import service
from app.domains.trips.schemas import TRIP_KEY, DeletedOut, FromBookingIn, SegmentIn, SegmentOut

router = APIRouter(tags=["trips"])


@router.post("/trips/segments", response_model=SegmentOut, status_code=201)
async def follow_segment(body: SegmentIn, response: Response, user: str = Depends(current_user),
                         db: AsyncSession = Depends(get_db)):
    """Follow a flight or train live. Identifiers only (ADR 0018); following the same service again updates it (200)."""
    seg, created = await service.subscribe(db, user, body)
    if not created:
        response.status_code = 200
    return seg


@router.post("/trips/segments/from-booking", response_model=list[SegmentOut], status_code=201)
async def follow_booking(body: FromBookingIn, user: str = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Follow every leg of a train booked through Explore; legs with a live seller feed read it from the booking."""
    return await service.subscribe_booking(db, user, body.booking_id, body.trip_key)


@router.get("/trips/segments", response_model=list[SegmentOut])
async def followed_segments(trip_key: str | None = None, user: str = Depends(current_user),
                            db: AsyncSession = Depends(get_db)):
    return await service.active_segments(db, user, trip_key)


@router.get("/trips/segments/{segment_id}", response_model=SegmentOut)
async def followed_segment(segment_id: str, user: str = Depends(current_user), db: AsyncSession = Depends(get_db)):
    return await service.own_segment(db, user, segment_id)


@router.delete("/trips/segments/{segment_id}", status_code=204)
async def unfollow_segment(segment_id: str, user: str = Depends(current_user), db: AsyncSession = Depends(get_db)):
    await service.delete_segment(db, user, segment_id)
    return Response(status_code=204)


@router.delete("/trips/{trip_key}", response_model=DeletedOut)
async def forget_trip(trip_key: str = Path(pattern=TRIP_KEY), user: str = Depends(current_user),
                      db: AsyncSession = Depends(get_db)):
    """Delete every followed segment of a trip from PFLAY's server."""
    return DeletedOut(deleted=await service.delete_trip(db, user, trip_key))
