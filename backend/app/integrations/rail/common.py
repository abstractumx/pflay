"""Rules shared by every rail partner: connection gaps, judged like the flight free-time gaps."""

import math
from datetime import datetime

from app.domains.stations.directory import Station
from app.integrations.base import RailConnection, RailLeg

# A change is "tight" when the buffer left after the station's minimum transfer and the walk is under
# this many minutes (flights use 45 min, web lib/gaps.ts; a platform change needs far less).
TIGHT_BUFFER_MIN = 10


def minimum_transfer(station: Station) -> int:
    return 15 if station.id.startswith("us-amtrak:") else 10 if station.main else 6


def walk_between(platform_a: str | None, platform_b: str | None) -> tuple[int | None, str | None]:
    if not platform_a or not platform_b:
        return None, None  # the feed has no platforms
    if platform_a == platform_b:
        return 1, f"Same platform {platform_a}"
    try:
        steps = abs(int("".join(c for c in platform_a if c.isdigit())) - int("".join(c for c in platform_b if c.isdigit())))
    except ValueError:
        steps = 4
    minutes = min(12, 3 + steps // 3)
    return minutes, f"Platform {platform_a} → {platform_b}, about {minutes} min walk"


def connection(arriving: RailLeg, leaving: RailLeg, station: Station) -> RailConnection:
    gap = int((datetime.fromisoformat(leaving.depart) - datetime.fromisoformat(arriving.arrive)).total_seconds() // 60)
    walk, note = walk_between(arriving.platform_to, leaving.platform_from)
    minimum = minimum_transfer(station)
    buffer = gap - minimum - (walk or 0)
    return RailConnection(station_id=station.id, station=station.name, arrive=arriving.arrive, depart=leaving.depart, gap_min=gap,
                          minimum=minimum, walk_min=walk, walk_note=note, buffer_min=buffer,
                          status="tight" if buffer < TIGHT_BUFFER_MIN else "safe")


def km(a: Station, b: Station) -> float:
    p1, p2 = math.radians(a.lat), math.radians(b.lat)
    d = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(b.lon - a.lon) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(d))


def cancel_deadline(rule: str, depart: str) -> str | None:
    from datetime import timedelta

    if rule.startswith("Non-refundable"):
        return None
    when = datetime.fromisoformat(depart) - (timedelta(hours=1) if "1 h before" in rule else timedelta(0))
    return when.strftime("%Y-%m-%dT%H:%M")
