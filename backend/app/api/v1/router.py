from fastapi import APIRouter

from app.domains.booking.router import router as booking
from app.domains.hotels.router import router as hotels
from app.domains.search.router import router as search
from app.domains.stations.router import router as stations
from app.domains.art.router import router as art

api = APIRouter(prefix="/v1")
api.include_router(search)
api.include_router(booking)
api.include_router(hotels)
api.include_router(stations)
api.include_router(art)
