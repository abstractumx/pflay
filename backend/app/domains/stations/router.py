from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import current_user, require_admin
from app.db.models import StationRequest
from app.db.session import get_db
from app.domains.stations.directory import Station, directory

router = APIRouter(tags=["stations"])


@router.get("/stations", response_model=list[Station])
async def search_stations(q: str = Query(min_length=1, max_length=80), limit: int = Query(8, ge=1, le=20)):
    """Station picker: canonical stations only; aliases and codes match, the result is always a directory station."""
    return directory().search(q, limit)


@router.get("/stations/{station_id}", response_model=Station)
async def get_station(station_id: str):
    s = directory().get(station_id)
    if not s:
        raise HTTPException(404, "Station not in the directory")
    return s


class StationRequestIn(BaseModel):
    query: str = Field(min_length=2, max_length=256)
    note: str | None = Field(default=None, max_length=1000)


@router.post("/stations/requests", status_code=201)
async def request_station(body: StationRequestIn, user: str = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """A missing station is a data gap to fix in the directory; it never becomes a free-text trip."""
    db.add(StationRequest(user_id=user, query=body.query.strip(), note=body.note))
    await db.commit()
    return {"received": True}


class StationRequestOut(BaseModel):
    id: str
    user_id: str
    query: str
    note: str | None


@router.get("/admin/station-requests", response_model=list[StationRequestOut], dependencies=[Depends(require_admin)])
async def station_requests(db: AsyncSession = Depends(get_db)):
    rows = await db.scalars(select(StationRequest).order_by(StationRequest.created_at.desc()).limit(200))
    return [StationRequestOut(id=r.id, user_id=r.user_id, query=r.query, note=r.note) for r in rows.all()]
