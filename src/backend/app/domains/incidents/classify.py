"""Status events → incident candidates. Stateless: the server suggests, the client decides and writes the node.

The server never stores an incident (ADR 0018). Some events qualify by themselves (a cancellation, a diversion, a
long delay); others depend on what only the device knows: the traveller's buffer to the next phase, a missed bag,
money spent. Those come back as `client_decides` with the web rule that settles them (`apps/web/src/lib/journey.ts`).
"""

from typing import Literal

from pydantic import BaseModel, Field

from app.domains.live_status.schemas import StatusEvent

IncidentKind = Literal["Delay", "Cancellation", "Missed connection", "Bag", "Medical", "Theft", "Refusal at security", "Other"]
Severity = Literal["Low", "Medium", "High", "Critical"]

FLIGHT_DELAY_INCIDENT_MIN = 180  # EU261 compensation threshold at arrival
TRAIN_DELAY_INCIDENT_MIN = 60  # EU rail passenger rights (Reg. 2021/782 Art. 19): partial refund from 60 min


class IncidentCandidate(BaseModel):
    event_id: str
    segment_id: str | None
    outcome: Literal["incident", "client_decides", "status"]
    kind: IncidentKind | None  # what to file it as if it becomes an incident
    severity: Severity | None  # suggested; the client recomputes it from the impact on the next phase
    reason: str
    client_rule: str | None = None  # the web rule that decides a `client_decides` event
    eu261: bool = False  # worth an EU261 estimate (POST /v1/incidents/eu261)


class ClassifyIn(BaseModel):
    events: list[StatusEvent] = Field(max_length=200)


def classify(e: StatusEvent) -> IncidentCandidate:
    base = {"event_id": e.id, "segment_id": e.segment_id}
    flight = e.mode == "flight"
    if e.kind == "cancellation":
        return IncidentCandidate(**base, outcome="incident", kind="Cancellation", severity="High", eu261=flight,
                                 reason="A cancellation changes the plan by itself")
    if e.kind == "diversion":
        return IncidentCandidate(**base, outcome="incident", kind="Other", severity="High", eu261=flight,
                                 reason=f"Diverted to {e.after}: the arrival and the next phase move")
    if e.kind == "delay":
        delay, was = e.delay_min or 0, int(e.before or 0)
        if delay <= was:
            return IncidentCandidate(**base, outcome="status", kind=None, severity=None,
                                     reason="The delay shrank or cleared; a status update on the segment")
        threshold = FLIGHT_DELAY_INCIDENT_MIN if flight else TRAIN_DELAY_INCIDENT_MIN
        if delay >= threshold:
            why = ("3 h or more: EU261 compensation possible (check with the arrival delay)" if flight
                   else "60 min or more: EU rail passenger rights may give a partial refund (verify with the carrier)")
            return IncidentCandidate(**base, outcome="incident", kind="Delay", severity="High", eu261=flight, reason=why)
        return IncidentCandidate(
            **base, outcome="client_decides", kind="Delay", severity=None,
            reason="An incident only if it makes the next connection tight or missed, or costs money",
            client_rule="flightGapAlert (lib/gaps.ts)" if flight else "railChangeQualifies(missedConnection, cash, blocksNext)")
    if e.kind in ("gate_change", "platform_change"):
        return IncidentCandidate(
            **base, outcome="client_decides", kind="Delay", severity=None,
            reason="A status change unless it hurt: a tight buffer, a missed bag or money spent",
            client_rule="gateChangeQualifies(bufferMin, missedBag, cash)" if flight
            else "railChangeQualifies(missedConnection, cash, blocksNext)")
    return IncidentCandidate(**base, outcome="status", kind=None, severity=None,
                             reason="Baggage belt: information; a missing bag is reported by the traveller as a Bag incident")
