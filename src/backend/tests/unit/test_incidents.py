"""Incident candidates from status events, and the EU261 estimate (Regulation (EC) No 261/2004)."""

from datetime import UTC, datetime

import pytest
from fastapi import HTTPException

from app.domains.incidents.classify import classify
from app.domains.incidents.eu261 import Coord, Eu261In, band_of, estimate
from app.domains.live_status.schemas import StatusEvent
from app.integrations.base import PartnerInfo


def ev(kind, mode="flight", **kw) -> StatusEvent:
    return StatusEvent(id="e1", kind=kind, mode=mode, text=kind, observed_at=datetime(2027, 3, 10, tzinfo=UTC),
                       provider=PartnerInfo(id="sandbox_status", name="Status sandbox", mock=True), **kw)


def q(**kw) -> Eu261In:
    return Eu261In(**{"origin_country": "IT", "destination_country": "FR", "eu_carrier": True, "distance_km": 800,
                      "disruption": "delay", **kw})


def test_classify_leaves_buffer_rules_to_the_client():
    c = classify(ev("cancellation"))
    assert (c.outcome, c.kind, c.severity, c.eu261) == ("incident", "Cancellation", "High", True)
    assert classify(ev("cancellation", mode="train")).eu261 is False
    gate = classify(ev("gate_change", before="T1 B38", after="T1 B42"))
    assert gate.outcome == "client_decides" and "gateChangeQualifies" in gate.client_rule
    assert "railChangeQualifies" in classify(ev("platform_change", mode="train")).client_rule
    assert classify(ev("delay", before="0", after="40", delay_min=40)).outcome == "client_decides"
    long = classify(ev("delay", before="40", after="190", delay_min=190))
    assert (long.outcome, long.kind, long.eu261) == ("incident", "Delay", True)
    assert classify(ev("delay", mode="train", before="0", after="65", delay_min=65)).outcome == "incident"
    assert classify(ev("delay", before="40", after="0", delay_min=0)).outcome == "status"
    assert classify(ev("baggage_belt", after="7")).outcome == "status"
    assert classify(ev("diversion", after="BGY")).kind == "Other"


def test_distance_bands():
    assert band_of(1500, True) == "short" and band_of(1501, False) == "medium"
    assert band_of(3500, False) == "medium" and band_of(3501, False) == "long"
    assert band_of(9350, True) == "medium"  # Paris → Réunion: intra-EU, over 1,500 km
    mxp_jfk = estimate(q(distance_km=None, origin=Coord(lat=45.63, lon=8.72), destination=Coord(lat=40.64, lon=-73.78),
                         destination_country="US", arrival_delay_min=200))
    assert mxp_jfk.band == "long" and 6300 < mxp_jfk.distance_km < 6500
    assert (mxp_jfk.compensation_eur, mxp_jfk.reduced) == (300, True)  # long haul, 3–4 h late: halved


def test_delay_compensation_and_care():
    late = estimate(q(arrival_delay_min=185))
    assert late.estimate and late.eligible and late.compensation_eur == 250 and "not legal advice" in late.disclaimer
    assert any("Care" in r for r in late.rights)
    assert estimate(q(arrival_delay_min=179)).compensation_eur == 0
    assert estimate(q(arrival_delay_min=300, distance_km=2000)).compensation_eur == 400
    five = estimate(q(arrival_delay_min=320, departure_delay_min=310))
    assert any("refund" in r for r in five.rights)
    weather = estimate(q(arrival_delay_min=400, extraordinary_circumstances=True))
    assert weather.compensation_eur == 0 and not weather.eligible and weather.rights


def test_cancellation_notice_and_rerouting():
    c = dict(disruption="cancellation", distance_km=2000)
    assert estimate(q(**c, notice_days=14)).compensation_eur == 0
    assert estimate(q(**c, notice_days=10, rerouting={"departs_earlier_min": 60, "arrives_later_min": 180})).compensation_eur == 0
    assert estimate(q(**c, notice_days=10, rerouting={"departs_earlier_min": 60, "arrives_later_min": 300})).compensation_eur == 400
    assert estimate(q(**c, notice_days=3, rerouting={"departs_earlier_min": 30, "arrives_later_min": 100})).compensation_eur == 0
    halved = estimate(q(**c, notice_days=3, rerouting={"departs_earlier_min": 30, "arrives_later_min": 150}))
    assert (halved.compensation_eur, halved.reduced) == (200, True)  # medium band: within 3 h of the original arrival
    assert estimate(q(**c, notice_days=1)).compensation_eur == 400
    assert len(estimate(q(**c, notice_days=1)).rights) == 2
    with pytest.raises(HTTPException):
        estimate(q(disruption="cancellation"))


def test_scope():
    assert estimate(q(origin_country="US", destination_country="IT", eu_carrier=False, arrival_delay_min=200)).in_scope is False
    assert estimate(q(origin_country="US", destination_country="IT", eu_carrier=True, arrival_delay_min=200)).eligible
    assert estimate(q(origin_country="IT", destination_country="US", eu_carrier=False, arrival_delay_min=200)).eligible
    assert estimate(q(origin_country="CH", destination_country="US", eu_carrier=False, arrival_delay_min=200)).in_scope
    uk = estimate(q(origin_country="GB", destination_country="US", eu_carrier=False, arrival_delay_min=200))
    assert not uk.in_scope and "UK261" in uk.reasons[0]
