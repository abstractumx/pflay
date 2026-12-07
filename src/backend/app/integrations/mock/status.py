"""Sandbox status feed: a labelled stand-in for a flight and rail status provider (the real one is AE-013).

The baseline is deterministic per service (terminal, gate or platform from a hash of the feed key) and moves with
the clock: departed after the estimated departure, arrived after the estimated arrival, a baggage belt ten minutes
later. Disruptions happen only when a developer injects them with `POST /v1/admin/live/segments/{id}/sandbox`
(gate or platform, delay, cancellation, diversion, belt), the way `/sandbox-rail` drives the rail seller's feed.
Every status it returns carries `provider.mock = true`.
"""

import hashlib
import random
from datetime import UTC, datetime, timedelta

from app.integrations.status import SegmentRef, SegmentStatus, StatusProvider, StopStatus, phase_at, shifted

BELT_AFTER_MIN = 10  # a belt shows this long after landing


def now() -> datetime:
    """The sandbox clock (tests move it)."""
    return datetime.now(UTC)


class SandboxStatus(StatusProvider):
    id = "sandbox_status"
    name = "Status sandbox"
    mock = True
    modes = ("flight", "train")

    def __init__(self) -> None:
        self._overrides: dict[str, dict] = {}  # feed key → injected changes

    def inject(self, key: str, **changes) -> dict:
        """Merge injected changes into a feed (None leaves a field as it is)."""
        state = self._overrides.setdefault(key, {})
        state.update({k: v for k, v in changes.items() if v is not None})
        return state

    def clear(self) -> None:
        self._overrides.clear()

    async def fetch(self, seg: SegmentRef) -> SegmentStatus | None:
        key = self.feed_key(seg)
        r = random.Random(int(hashlib.sha256(key.encode()).hexdigest()[:12], 16))
        o = self._overrides.get(key, {})
        delay = int(o.get("delay_min", 0))
        cancelled = bool(o.get("cancelled", False))
        diverted_to = o.get("diverted_to")
        dep_at, arr_at = datetime.fromisoformat(seg.departs_at), datetime.fromisoformat(seg.arrives_at)
        clock = now()
        phase = phase_at(clock, dep_at + timedelta(minutes=delay), arr_at + timedelta(minutes=delay), cancelled,
                         bool(diverted_to))
        departed = phase in ("departed", "arrived") or (phase == "diverted" and clock >= dep_at + timedelta(minutes=delay))
        landed = phase == "arrived"  # a diverted flight never lands at its scheduled destination

        dep = StopStatus(code=seg.origin, scheduled=seg.departs_at)
        arr = StopStatus(code=seg.destination, scheduled=seg.arrives_at)
        if seg.mode == "flight":
            dep.terminal, arr.terminal = str(r.randint(1, 3)), str(r.randint(1, 3))
            dep.gate = o.get("gate") or f"{r.choice('ABCDE')}{r.randint(1, 60)}"
            arr.gate = f"{r.choice('ABCDE')}{r.randint(1, 60)}"
            belt_due = phase == "arrived" and clock >= arr_at + timedelta(minutes=delay + BELT_AFTER_MIN)
            arr.belt = o.get("belt") or (str(r.randint(1, 14)) if belt_due else None)
        else:
            dep.platform = o.get("platform") or str(r.randint(1, 20))
            arr.platform = str(r.randint(1, 20))
        if not cancelled:
            dep.estimated, arr.estimated = shifted(seg.departs_at, delay), shifted(seg.arrives_at, delay)
            dep.actual = dep.estimated if departed else None
            arr.actual = arr.estimated if landed else None
        return SegmentStatus(
            phase=phase, departure=dep, arrival=arr, departure_delay_min=0 if cancelled else delay,
            arrival_delay_min=0 if cancelled else delay, delay_min=0 if cancelled else delay,
            diverted_to=diverted_to, provider=self.info, observed_at=clock,
        )


SANDBOX_STATUS = SandboxStatus()
