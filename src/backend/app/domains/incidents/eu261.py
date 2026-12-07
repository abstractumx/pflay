"""EU261 entitlement estimate: Regulation (EC) No 261/2004 applied to one disruption. An estimate, not legal advice.

Stateless: the client sends the flight's facts, gets the estimate, and keeps it (if at all) on its incident node in
iCloud. Sources: Art. 3 (scope), 5 (cancellation and notice), 6 (delay and care), 7 (amounts, distance bands and
the 50 % reduction), 8 (refund and rerouting), 9 (care); CJEU C-402/07 Sturgeon (3 h arrival delay counts as a
cancellation for compensation). UK flights fall under UK261 and are not estimated here. Verify with the airline or
the national enforcement body.
"""

import math
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel, Field, model_validator

EU = {"AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU",
      "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"}
EU_OUTERMOST = {"GP", "MQ", "GF", "RE", "YT", "MF"}  # EU territory with own ISO codes (Canaries, Azores, Madeira are ES / PT)
BY_AGREEMENT = {"IS", "NO", "LI", "CH"}  # EEA agreement; EU–Swiss air transport agreement
COVERED = EU | EU_OUTERMOST | BY_AGREEMENT

BANDS = {"short": (250, "1,500 km or less"), "medium": (400, "over 1,500 km within the EU, or 1,500–3,500 km"),
         "long": (600, "over 3,500 km, not within the EU")}
LIMIT_MIN = {"short": 120, "medium": 180, "long": 240}  # Art. 6(1) care and Art. 7(2) reduction thresholds

DISCLAIMER = ("Estimate under Regulation (EC) No 261/2004, not legal advice. The operating airline decides first; "
              "verify with it or with the national enforcement body.")


class Coord(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)


class Rerouting(BaseModel):
    """The alternative flight the airline offered, against the original schedule."""

    departs_earlier_min: int = Field(default=0, ge=0, description="How much earlier than the original departure")
    arrives_later_min: int = Field(ge=0, description="How much later than the original arrival, at the final destination")


class Eu261In(BaseModel):
    origin_country: str = Field(pattern=r"^[A-Za-z]{2}$", description="ISO 3166 country of the departure airport")
    destination_country: str = Field(pattern=r"^[A-Za-z]{2}$", description="Country of the final destination")
    eu_carrier: bool = Field(description="The operating airline holds an EU, EEA or Swiss operating licence")
    distance_km: float | None = Field(default=None, gt=0, le=20100, description="Great-circle distance to the final destination")
    origin: Coord | None = Field(default=None, description="Instead of distance_km: the two airports' positions")
    destination: Coord | None = None
    disruption: Literal["delay", "cancellation", "diversion"]
    arrival_delay_min: int | None = Field(default=None, ge=0, description="Delay at the final destination (delay, diversion)")
    departure_delay_min: int | None = Field(default=None, ge=0, description="For the right to care; arrival delay used if absent")
    notice_days: int | None = Field(default=None, ge=0, description="Cancellation: days before departure you were told")
    rerouting: Rerouting | None = None
    extraordinary_circumstances: bool = Field(default=False, description="Weather, air traffic control, security…")

    @model_validator(mode="after")
    def _distance(self):
        if self.distance_km is None and not (self.origin and self.destination):
            raise ValueError("Give distance_km or both airport positions (origin, destination)")
        return self


class Eu261Out(BaseModel):
    estimate: Literal[True] = True
    in_scope: bool
    scope: str
    distance_km: int
    band: Literal["short", "medium", "long"]
    band_label: str
    eligible: bool
    compensation_eur: int  # per passenger, after any reduction
    full_compensation_eur: int  # the band's amount
    reduced: bool  # Art. 7(2) halves it
    reasons: list[str]
    rights: list[str]  # care, refund, rerouting: owed even when compensation is not
    disclaimer: str = DISCLAIMER


def great_circle_km(a: Coord, b: Coord) -> float:
    la1, lo1, la2, lo2 = map(math.radians, (a.lat, a.lon, b.lat, b.lon))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371.0 * math.asin(math.sqrt(h))


def band_of(distance_km: float, intra_eu: bool) -> Literal["short", "medium", "long"]:
    if distance_km <= 1500:
        return "short"
    if intra_eu or distance_km <= 3500:
        return "medium"
    return "long"


def estimate(q: Eu261In) -> Eu261Out:
    o, d = q.origin_country.upper(), q.destination_country.upper()
    distance = q.distance_km if q.distance_km is not None else great_circle_km(q.origin, q.destination)  # type: ignore[arg-type]
    band = band_of(distance, o in COVERED and d in COVERED)
    full, label = BANDS[band]
    limit = LIMIT_MIN[band]
    reasons: list[str] = []

    if o in COVERED:
        in_scope, scope = True, "Departs from an airport where the regulation applies (Art. 3(1)(a))"
    elif d in COVERED and q.eu_carrier:
        in_scope, scope = True, "Arrives in the EU, EEA or Switzerland on an EU carrier (Art. 3(1)(b))"
    else:
        in_scope, scope = False, "Neither departs from the EU, EEA or Switzerland nor arrives there on an EU carrier"
        if "GB" in (o, d):
            reasons.append("UK flights fall under UK261, which this estimate does not cover")

    eligible = reduced = False
    rights: list[str] = []
    if in_scope and q.disruption in ("delay", "diversion"):
        if q.arrival_delay_min is None:
            raise HTTPException(422, "A delay or diversion needs arrival_delay_min at the final destination")
        if q.arrival_delay_min >= 180:
            eligible = True
            reasons.append("Arrived 3 h or more late at the final destination (CJEU C-402/07 Sturgeon)")
            if band == "long" and q.arrival_delay_min < 240:
                reduced = True
                reasons.append("Over 3,500 km and under 4 h late: compensation halved (Art. 7(2)(c))")
        else:
            reasons.append("Arrived less than 3 h late: no compensation")
        waited = q.departure_delay_min if q.departure_delay_min is not None else q.arrival_delay_min
        if waited >= limit:
            rights.append(f"Care from {limit // 60} h of delay: meals and refreshments, two calls or messages, a hotel "
                          "and transfer if the new departure is the next day (Art. 6, 9)")
        if waited >= 300:
            rights.append("Delay of 5 h or more: refund of the ticket if you no longer travel (Art. 6(1)(iii), 8(1)(a))")
        if q.disruption == "diversion":
            rights.append("Landed at another airport serving the same area: the airline pays the transfer to the "
                          "booked airport or a nearby place you agree on (Art. 8(3))")
    elif in_scope:  # cancellation
        if q.notice_days is None:
            raise HTTPException(422, "A cancellation needs notice_days: how many days before departure you were told")
        rr = q.rerouting
        if q.notice_days >= 14:
            reasons.append("Told 14 days or more before departure: no compensation (Art. 5(1)(c)(i))")
        elif rr and q.notice_days >= 7 and rr.departs_earlier_min <= 120 and rr.arrives_later_min < 240:
            reasons.append("Told 7–13 days before and rerouted within 2 h earlier / under 4 h later: no compensation (Art. 5(1)(c)(ii))")
        elif rr and q.notice_days < 7 and rr.departs_earlier_min <= 60 and rr.arrives_later_min < 120:
            reasons.append("Told under 7 days before and rerouted within 1 h earlier / under 2 h later: no compensation (Art. 5(1)(c)(iii))")
        else:
            eligible = True
            reasons.append(f"Cancelled with {q.notice_days} day(s) notice and no rerouting inside the Art. 5(1)(c) window")
            if rr and rr.arrives_later_min <= limit:
                reduced = True
                reasons.append(f"Rerouted, arriving within {limit // 60} h of the original arrival: compensation halved (Art. 7(2))")
        rights += ["Choice of a refund, rerouting at the earliest opportunity, or rerouting later at your convenience (Art. 8)",
                   "Care while you wait for the rerouting: meals and refreshments, two calls or messages, a hotel and "
                   "transfer if needed (Art. 9)"]

    if eligible and q.extraordinary_circumstances:
        eligible = reduced = False
        reasons.append("Extraordinary circumstances remove compensation; care, refund and rerouting are still owed (Art. 5(3))")
    compensation = (full // 2 if reduced else full) if eligible else 0
    return Eu261Out(in_scope=in_scope, scope=scope, distance_km=round(distance), band=band, band_label=label,
                    eligible=eligible, compensation_eur=compensation, full_compensation_eur=full, reduced=reduced,
                    reasons=reasons, rights=rights)
