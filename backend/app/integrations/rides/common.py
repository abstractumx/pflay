"""Shared pieces of the ride-hailing partners."""

import math

from fastapi import HTTPException

from app.core.geocode import Place, geocode
from app.integrations.base import SearchQuery


async def endpoints(q: SearchQuery) -> tuple[Place, Place]:
    pickup, dropoff = await geocode(q.origin or ""), await geocode(q.destination or "")
    if not pickup or not dropoff:
        raise HTTPException(422, "Could not locate the pickup or drop-off address")
    return pickup, dropoff


def km_between(a: Place, b: Place) -> float:
    """Great-circle distance × 1.3, a common road-distance factor for cities."""
    p1, p2 = math.radians(a.lat), math.radians(b.lat)
    d = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(b.lon - a.lon) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(d)) * 1.3


def pickup_at(q: SearchQuery) -> str:
    return f"{q.start_date}T{(q.start_time or '00:00')[:5]}"
