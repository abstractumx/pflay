from fastapi import APIRouter, Query

from app.integrations.mock.art import ArtVenue, venues_for

router = APIRouter(tags=["art"])


@router.get("/art/venues", response_model=list[ArtVenue])
async def art_venues(city: str = Query(min_length=2, max_length=80)):
    """Galleries, fairs and museum shops at the destination (sandbox list until a discovery partner is connected)."""
    return venues_for(city)
