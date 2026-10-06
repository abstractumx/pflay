"""Address → coordinates, for ride deep links and price estimates. Cached for a day.

Nominatim matches structured addresses better than names glued to them ("The Greenwich Hotel,
377 Greenwich St, …" fails, "377 Greenwich St, …" works), so a miss retries with leading parts,
then trailing parts, removed. Calls are spaced 1.1 s apart, per Nominatim's usage policy.
"""

import asyncio
import hashlib
import time

import httpx
from pydantic import BaseModel

from app.core.cache import cache
from app.core.config import get_settings

_lock = asyncio.Lock()
_last = 0.0
MAX_TRIES = 4


class Place(BaseModel):
    address: str
    lat: float
    lon: float
    country: str | None = None  # ISO 3166-1 alpha-2, lower case


def variants(address: str) -> list[str]:
    parts = [p.strip() for p in address.split(",") if p.strip()]
    out = [", ".join(parts)]
    # Drop a leading name only when a street number follows ("The Greenwich Hotel, 377 Greenwich St"),
    # so "JFK Terminal 1, Jamaica, NY" never falls back to the neighbourhood "Jamaica, NY".
    out += [", ".join(parts[i:]) for i in range(1, len(parts) - 1) if parts[i][:1].isdigit()]
    out += [", ".join(parts[:i]) for i in range(len(parts) - 1, 0, -1)]  # then drop trailing city / state
    return list(dict.fromkeys(v for v in out if v))[:MAX_TRIES]


async def _lookup(client: httpx.AsyncClient, q: str) -> dict | None:
    global _last
    async with _lock:
        wait = 1.1 - (time.monotonic() - _last)
        if wait > 0:
            await asyncio.sleep(wait)
        _last = time.monotonic()
        r = await client.get(get_settings().geocoder_url, params={"q": q, "format": "jsonv2", "limit": 1, "addressdetails": 1})
    r.raise_for_status()
    rows = r.json()
    return rows[0] if rows else None


async def geocode(address: str) -> Place | None:
    if not get_settings().geocoder_enabled or not address.strip():
        return None
    key = "geo:" + hashlib.sha256(address.strip().lower().encode()).hexdigest()
    if hit := await cache.get(key):
        return Place(**hit) if hit.get("lat") is not None else None
    row = None
    try:
        async with httpx.AsyncClient(timeout=5, headers={"User-Agent": "Aether/0.1 (travel app; dev)"}) as c:
            for q in variants(address):
                if row := await _lookup(c, q):
                    break
    except httpx.HTTPError:
        return None  # not cached: try again next time
    place = Place(address=address, lat=float(row["lat"]), lon=float(row["lon"]),
                  country=(row.get("address") or {}).get("country_code")) if row else None
    await cache.set(key, place.model_dump() if place else {"lat": None}, 86400)
    return place
