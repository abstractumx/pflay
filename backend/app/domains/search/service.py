"""Fan a search out to every partner of the category and merge the results."""

import asyncio
import hashlib
import time
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel

from app.core.cache import cache
from app.domains.stations.directory import directory
from app.core.config import get_settings
from app.integrations.base import Offer, Partner, SearchQuery
from app.integrations.registry import partners_for


class PartnerStatus(BaseModel):
    id: str
    name: str
    mock: bool
    status: Literal["ok", "timeout", "error"]
    latency_ms: int
    count: int
    error: str | None = None


class SearchResponse(BaseModel):
    query: SearchQuery
    offers: list[Offer]
    partners: list[PartnerStatus]
    cached: bool = False


async def _ask(p: Partner, q: SearchQuery) -> tuple[list[Offer], PartnerStatus]:
    t0 = time.monotonic()
    status, error, offers = "ok", None, []
    try:
        offers = await asyncio.wait_for(p.search(q), get_settings().partner_timeout_s)
    except TimeoutError:
        status, error = "timeout", f"no answer in {get_settings().partner_timeout_s:.0f} s"
    except HTTPException:
        raise  # a problem with the query itself (e.g. an address we cannot locate)
    except Exception as e:  # one partner failing never fails the search
        status, error = "error", f"{type(e).__name__}: {e}"[:200]
    ms = int((time.monotonic() - t0) * 1000)
    return offers, PartnerStatus(id=p.id, name=p.name, mock=p.mock, status=status, latency_ms=ms, count=len(offers), error=error)


def _check_stations(q: SearchQuery) -> None:
    """No train search without two directory stations (spec: station boxes, not free text)."""
    d = directory()
    for label, sid in (("From", q.origin_id), ("To", q.destination_id)):
        if not d.get(sid or ""):
            raise HTTPException(422, f"{label} is not a station in the directory")
    q.origin, q.destination = d.get(q.origin_id).name, d.get(q.destination_id).name


async def search(q: SearchQuery) -> SearchResponse:
    if q.mode == "trains":
        _check_stations(q)
    s = get_settings()
    key = "search:" + hashlib.sha256(q.model_dump_json().encode()).hexdigest()
    if hit := await cache.get(key):
        return SearchResponse(**hit, cached=True)
    answers = await asyncio.gather(*(_ask(p, q) for p in partners_for(q.mode, q.car_mode)))
    if q.mode == "trains":  # rail partners serve their own regions; hide the ones that had nothing to say
        answers = [a for a in answers if a[0] or a[1].status != "ok"] or answers
    offers = [o for found, _ in answers for o in found]
    # Snapshot every offer so checkout books exactly what the user saw.
    for o in offers:
        await cache.set(f"offer:{o.id}", o.model_dump(), s.offer_ttl_s)
    res = SearchResponse(query=q, offers=offers, partners=[st for _, st in answers])
    await cache.set(key, res.model_dump(exclude={"cached"}), s.search_cache_s)
    return res


async def offer_snapshot(offer_id: str) -> Offer | None:
    data = await cache.get(f"offer:{offer_id}")
    return Offer(**data) if data else None
