"""Live status, in process like the reconcile loop; moves to an arq worker on Redis with it.

Each pass deletes the segments past their end, then polls every followed feed once (ADR 0018). The loop starts
whatever `LIVE_STATUS_ENABLED` says: the flag turns off polling only, because the retention rule (deleted
`SEGMENT_GRACE_H` hours after the scheduled arrival) cannot depend on a feed being polled.
"""

import asyncio
import logging

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.domains.live_status.service import poll_all
from app.domains.trips.service import purge_expired

log = logging.getLogger("pflay.live_status")


async def tick(poll: bool) -> tuple[int, int, int]:
    """One pass: delete ended segments, then poll each followed feed if `poll`. Returns (deleted, feeds, events)."""
    async with SessionLocal() as db:
        deleted = await purge_expired(db)
        feeds, events = await poll_all(db) if poll else (0, 0)
    return deleted, feeds, events


async def run_forever() -> None:
    while True:
        await asyncio.sleep(get_settings().live_status_interval_s)
        try:
            deleted, feeds, events = await tick(get_settings().live_status_enabled)
            if deleted or events:
                log.info("live status: %d ended segment(s) deleted, %d event(s) across %d feed(s)", deleted, events, feeds)
        except Exception:
            log.exception("live status pass failed")
