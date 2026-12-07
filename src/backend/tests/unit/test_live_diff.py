"""The live status worker's diff: typed events between two polls, baseline on first sight, delay drift."""

from datetime import UTC, datetime

from app.domains.live_status.diff import diff
from app.integrations.base import PartnerInfo
from app.integrations.status import SegmentStatus, StopStatus

SANDBOX = PartnerInfo(id="sandbox_status", name="Status sandbox", mock=True)
AT = datetime(2027, 3, 10, 9, 0, tzinfo=UTC)


def st(phase="scheduled", gate="B38", terminal="1", platform=None, belt=None, dep_delay=0, arr_delay=None,
       diverted_to=None) -> SegmentStatus:
    arr_delay = dep_delay if arr_delay is None else arr_delay
    headline = dep_delay if phase == "scheduled" else arr_delay
    return SegmentStatus(
        phase=phase, departure=StopStatus(code="MXP", scheduled="2027-03-10T11:00+01:00", gate=gate, terminal=terminal,
                                          platform=platform),
        arrival=StopStatus(code="JFK", scheduled="2027-03-10T14:00-05:00", belt=belt),
        departure_delay_min=dep_delay, arrival_delay_min=arr_delay, delay_min=headline, diverted_to=diverted_to,
        provider=SANDBOX, observed_at=AT)


def kinds(events):
    return [e.kind for e in events]


def test_first_sight_is_the_baseline():
    events, reported = diff(None, st(), "flight")
    assert events == [] and reported == 0  # a gate on first sight is not a change
    events, reported = diff(None, st(dep_delay=40), "flight")
    assert kinds(events) == ["delay"] and events[0].delay_min == 40 and reported == 40
    assert kinds(diff(None, st(phase="cancelled"), "flight")[0]) == ["cancellation"]


def test_gate_platform_and_belt_changes():
    [e], _ = diff(st(), st(gate="B42"), "flight")
    assert (e.kind, e.before, e.after, e.text) == ("gate_change", "T1 B38", "T1 B42", "Gate T1 B38 → T1 B42")
    assert e.provider.mock and e.mode == "flight" and e.observed_at == AT
    [e], _ = diff(st(gate=None, platform="5"), st(gate=None, platform="7"), "train")
    assert (e.kind, e.before, e.after) == ("platform_change", "5", "7")
    [e], _ = diff(st(phase="arrived"), st(phase="arrived", belt="7"), "flight")
    assert (e.kind, e.after, e.text) == ("baggage_belt", "7", "Baggage belt 7")
    assert diff(st(phase="arrived", belt="7"), st(phase="arrived", belt="7"), "flight")[0] == []


def test_delay_drift_is_measured_against_the_last_report():
    prev, reported = st(), 0
    for minutes, expect in [(3, []), (6, ["delay"]), (9, []), (12, ["delay"]), (0, ["delay"])]:
        cur = st(dep_delay=minutes)
        events, reported = diff(prev, cur, "flight", 5, reported)
        assert kinds(events) == expect, minutes
        prev = cur
    assert events[0].text == "Back on time (was +12 min)" and reported == 0


def test_departure_delay_carries_into_the_arrival_without_a_second_event():
    events, reported = diff(st(), st(dep_delay=25), "flight", 5, 0)
    assert events[0].endpoint == "departure" and reported == 25
    events, reported = diff(st(dep_delay=25), st(phase="departed", dep_delay=25, arr_delay=25), "flight", 5, reported)
    assert events == []
    [e], reported = diff(st(phase="departed", dep_delay=25), st(phase="departed", dep_delay=25, arr_delay=10),
                         "flight", 5, reported)
    assert (e.endpoint, e.before, e.after, e.text) == ("arrival", "25", "10", "Delay +10 min (was +25 min)")


def test_cancellation_and_diversion():
    events, _ = diff(st(dep_delay=30), st(phase="cancelled", dep_delay=0), "flight", 5, 30)
    assert kinds(events) == ["cancellation"]  # no "back on time" for a cancelled flight
    [e], _ = diff(st(phase="departed"), st(phase="diverted", diverted_to="BGY"), "flight")
    assert (e.kind, e.after, e.text) == ("diversion", "BGY", "Diverted to BGY")
