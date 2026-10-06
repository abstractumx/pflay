"""In-process loop for now; moves to an arq worker on Redis when the backend runs in Docker."""

import asyncio
import logging

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.domains.booking.service import reconcile

log = logging.getLogger("aether.reconcile")


async def run_forever() -> None:
    while True:
        await asyncio.sleep(get_settings().reconcile_interval_s)
        try:
            async with SessionLocal() as db:
                if found := await reconcile(db):
                    log.info("reconcile recorded %d booking(s) from partner status APIs", found)
        except Exception:
            log.exception("reconcile pass failed")
