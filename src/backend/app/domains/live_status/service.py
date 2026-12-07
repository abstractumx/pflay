"""Live status: poll each followed segment's feed, keep its current status in the cache, diff, keep the events.

The cache (Redis with REDIS_URL, process memory otherwise) holds, per feed, the current status, the headline delay
last reported and the recent events. A feed is one service (a flight or a train on a day), shared by everyone who
follows it, so nothing in the cache names a user. The user's link to a feed is their `trip_segments` row.
Notifications (push, Live Activities) are a later step: they will read these events.
"""

import asyncio
import logging
from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache
from app.core.config import get_settings
from app.db.models import TripSegment
from app.domains.live_status.diff import diff
from app.domains.live_status.feeds import BOOKING_FEED
from app.domains.live_status.schemas import LiveSegmentOut, StatusEvent
from app.domains.trips import service as trips
from app.domains.trips.schemas import SegmentOut
from app.integrations.registry import status_provider
from app.integrations.status import SegmentRef, SegmentStatus, StatusProvider

log = logging.getLogger("pflay.live_status")
_locks: dict[str, asyncio.Lock] = {}  # one poll at a time per feed in this process


def provider_for(ref: SegmentRef) -> StatusProvider:
    """Booked trains with a live seller feed read it from the booking; everything else asks the status provider."""
    if ref.mode == "train" and ref.booking_id:
        return BOOKING_FEED
    return status_provider()


def feed_of(ref: SegmentRef) -> tuple[StatusProvider, str]:
    p = provider_for(ref)
    return p, p.feed_key(ref)


async def current(feed: str) -> tuple[SegmentStatus | None, int | None]:
    raw = await cache.get(f"live:status:{feed}")
    if not raw:
        return None, None
    return SegmentStatus(**raw["status"]), raw.get("reported_delay")


async def events_of(feed: str) -> list[StatusEvent]:
    return [StatusEvent(**e) for e in await cache.get(f"live:events:{feed}") or []]


async def poll(ref: SegmentRef, force: bool = False) -> tuple[SegmentStatus | None, list[StatusEvent]]:
    """Ask the feed for the segment now (unless it was asked within `live_status_min_refresh_s`), diff, store."""
    s = get_settings()
    provider, feed = feed_of(ref)
    async with _locks.setdefault(feed, asyncio.Lock()):
        prev, reported = await current(feed)
        if prev and not force and await cache.get(f"live:polled:{feed}"):
            return prev, []
        cur = await provider.fetch(ref)
        if cur is None:
            return prev, []
        events, reported = diff(prev, cur, ref.mode, s.live_delay_step_min, reported)
        await cache.set(f"live:status:{feed}", {"status": cur.model_dump(mode="json"), "reported_delay": reported},
                        s.live_cache_ttl_s)
        if events:
            kept = (await cache.get(f"live:events:{feed}") or []) + [e.model_dump(mode="json") for e in events]
            await cache.set(f"live:events:{feed}", kept[-s.live_events_keep:], s.live_cache_ttl_s)
        if s.live_status_min_refresh_s > 0:
            await cache.set(f"live:polled:{feed}", True, s.live_status_min_refresh_s)
        return cur, events


async def poll_all(db: AsyncSession) -> tuple[int, int]:
    """Poll each followed feed once. Returns (feeds, events). Ended segments are deleted by the worker's pass
    (`app/workers/live_status.py`), polling or not."""
    feeds: dict[str, SegmentRef] = {}
    for seg in await trips.active_segments(db):
        ref = trips.ref_of(seg)
        feeds.setdefault(feed_of(ref)[1], ref)
    found = 0
    for ref in feeds.values():
        try:
            found += len((await poll(ref))[1])
        except Exception:
            log.exception("live status: one feed failed to poll")
    for key in [k for k, lock in _locks.items() if k not in feeds and not lock.locked()]:
        del _locks[key]
    return len(feeds), found


async def live_view(seg: TripSegment, limit: int | None = None) -> LiveSegmentOut:
    """The segment with its feed's current status (asked once if the feed has not answered yet) and recent events."""
    ref = trips.ref_of(seg)
    provider, feed = feed_of(ref)
    status, _ = await current(feed)
    if status is None:
        status, _ = await poll(ref)
    events = [e.model_copy(update={"segment_id": seg.id}) for e in reversed(await events_of(feed))]
    label = status.provider if status else await provider.info_for(ref)  # a feed not answering yet keeps its mock flag
    return LiveSegmentOut(segment=SegmentOut.model_validate(seg), provider=label, status=status,
                          events=events[:limit] if limit else events)


async def recent_events(db: AsyncSession, user: str, since: datetime | None, trip_key: str | None) -> list[StatusEvent]:
    since = since.replace(tzinfo=UTC) if since and not since.tzinfo else since
    out: list[StatusEvent] = []
    for seg in await trips.active_segments(db, user, trip_key):
        _, feed = feed_of(trips.ref_of(seg))
        out += [e.model_copy(update={"segment_id": seg.id}) for e in await events_of(feed)
                if not since or e.observed_at > since]
    return sorted(out, key=lambda e: e.observed_at, reverse=True)
