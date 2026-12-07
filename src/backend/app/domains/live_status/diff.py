"""Turn two polls of a feed into typed status events. Pure: no I/O, no clock.

First sight of a feed is the baseline: its gate, platform and times are not changes, but a cancellation, a
diversion or a delay already on the board are reported. After that every poll is compared with the previous one.
A delay is compared with the last delay reported, not the last poll, so a slow drift (+3, +6, +9) still surfaces
once it has moved by `step_min`; the headline delay is the departure's until the service leaves, the arrival's after.
"""

import uuid

from app.domains.live_status.schemas import StatusEvent
from app.integrations.status import SegmentStatus, StopStatus


def _gate(s: StopStatus) -> str | None:
    if not s.gate:
        return None
    return f"T{s.terminal} {s.gate}" if s.terminal else s.gate


def _delay_text(before: int, after: int) -> str:
    if after == 0:
        return f"Back on time (was +{before} min)"
    return f"Delay +{after} min" + (f" (was +{before} min)" if before else "")


def diff(prev: SegmentStatus | None, cur: SegmentStatus, mode: str, step_min: int = 5,
         reported_delay: int | None = None) -> tuple[list[StatusEvent], int]:
    """Events between two polls, and the headline delay reported so far (pass it back on the next poll)."""
    out: list[StatusEvent] = []

    def add(kind: str, text: str, before=None, after=None, **kw) -> None:
        out.append(StatusEvent(id=uuid.uuid4().hex, kind=kind, mode=mode, before=before, after=after, text=text,
                               observed_at=cur.observed_at, provider=cur.provider, **kw))

    endpoint = "departure" if cur.phase == "scheduled" else "arrival"

    if prev is None:
        if cur.phase == "cancelled":
            add("cancellation", "Cancelled")
        if cur.diverted_to:
            add("diversion", f"Diverted to {cur.diverted_to}", after=cur.diverted_to)
        if cur.phase != "cancelled" and cur.delay_min >= step_min:
            add("delay", _delay_text(0, cur.delay_min), before="0", after=str(cur.delay_min), endpoint=endpoint,
                delay_min=cur.delay_min)
            return out, cur.delay_min
        return out, 0

    if cur.phase == "cancelled" and prev.phase != "cancelled":
        add("cancellation", "Cancelled")
    if cur.diverted_to and cur.diverted_to != prev.diverted_to:
        add("diversion", f"Diverted to {cur.diverted_to}", before=prev.diverted_to, after=cur.diverted_to)
    if cur.phase != "cancelled":
        before, after = _gate(prev.departure), _gate(cur.departure)
        if before and after and before != after:
            add("gate_change", f"Gate {before} → {after}", before, after)
        before, after = prev.departure.platform, cur.departure.platform
        if before and after and before != after:
            add("platform_change", f"Platform {before} → {after}", before, after)
        if cur.arrival.belt and cur.arrival.belt != prev.arrival.belt:
            add("baggage_belt", f"Baggage belt {cur.arrival.belt}", prev.arrival.belt, cur.arrival.belt)
    was = prev.delay_min if reported_delay is None else reported_delay
    if cur.phase != "cancelled" and abs(cur.delay_min - was) >= step_min:
        add("delay", _delay_text(was, cur.delay_min), str(was), str(cur.delay_min), endpoint=endpoint,
            delay_min=cur.delay_min)
        return out, cur.delay_min
    return out, was
