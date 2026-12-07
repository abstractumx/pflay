from pathlib import Path
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import current_user
from app.core.config import get_settings
from app.db.models import HotelPhoto
from app.db.session import get_db
from app.domains.hotels import service
from app.domains.hotels.service import HotelPage, HotelSearchResponse
from app.integrations.hotels import HotelQuery

router = APIRouter(prefix="/hotels", tags=["hotels"])


@router.post("/search", response_model=HotelSearchResponse)
async def search(q: HotelQuery, _: str = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Every connected hotel partner at once; the same property from several partners is one card."""
    return await service.search_hotels(db, q)


@router.get("/{hotel_id}", response_model=HotelPage)
async def hotel(hotel_id: str, q: Annotated[HotelQuery, Query()], _: str = Depends(current_user),
                db: AsyncSession = Depends(get_db)):
    """One hotel for the searched stay: merged content, photos, and room offers grouped by room type."""
    page = await service.hotel_page(db, q, hotel_id)
    if not page:
        raise HTTPException(404, "Hotel not found for this search; it may have no rooms for these dates")
    return page


async def fetch_source(url: str) -> tuple[bytes, str]:
    """Download the partner's original once. Tests replace this."""
    async with httpx.AsyncClient(timeout=get_settings().partner_timeout_s, follow_redirects=True) as c:
        r = await c.get(url)
        r.raise_for_status()
        return r.content, r.headers.get("content-type", "application/octet-stream").split(";")[0]


@router.get("/photos/{photo_id}", response_class=FileResponse)
async def photo(photo_id: str, db: AsyncSession = Depends(get_db)):
    """Our hosted copy of a partner photo that may not be hotlinked. Public, like any image URL."""
    row = await db.get(HotelPhoto, photo_id)
    if not row:
        raise HTTPException(404, "Unknown photo")
    path = Path(get_settings().media_dir) / "hotel-photos" / photo_id
    if not (row.stored and path.exists()):
        try:
            body, content_type = await fetch_source(row.source_url)
        except httpx.HTTPError as e:
            raise HTTPException(502, f"Partner photo unavailable: {type(e).__name__}") from e
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(body)
        row.stored, row.content_type = True, content_type
        await db.commit()
    return FileResponse(path, media_type=row.content_type, headers={"cache-control": "public, max-age=604800"})
