"""One property, many partners: decide which partner listings are the same hotel.

Match order, strongest first:
1. A shared property code (GIATA, when partners expose it) is the same hotel.
2. Same street number and street within 250 m, with names that agree.
3. Within 100 m with names that agree closely and no distinguishing word on one side only
   ("Garden", "Suites", "Express"…), so a brand's two neighbouring properties stay apart.

A partner never lists the same property twice, so two listings from one partner never merge.
Pure functions: no I/O, tested in tests/unit/test_hotel_merge.py.
"""

import hashlib
import math
import re
import unicodedata
from dataclasses import dataclass, field

from app.integrations.hotels import HotelContent, RoomOffer

GENERIC = {"hotel", "hotels", "the", "and", "by", "a", "an", "at", "of", "de", "la", "le", "il", "el", "hôtel", "albergo"}
# Words that tell a brand's sibling properties apart: never ignored when only one side has them.
DISTINGUISHING = {"garden", "inn", "suites", "suite", "express", "residence", "residences", "tower", "towers", "plaza",
                  "airport", "annex", "boutique", "apartments", "hostel", "north", "south", "east", "west", "central", "downtown"}
CODE_KEYS = ("giata",)


def fold(s: str) -> str:
    return unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()


def tokens(name: str) -> set[str]:
    return {t for t in re.split(r"[^a-z0-9]+", fold(name)) if t and t not in GENERIC}


def km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(min(1, a)))


def _street(address: str) -> tuple[str | None, set[str]]:
    """'12 Via Brera, Milan' → ('12', {'via', 'brera'}); the first comma part is the street line."""
    line = fold(address.split(",")[0])
    number = re.search(r"\b(\d+[a-z]?)\b", line)
    words = {w for w in re.split(r"[^a-z]+", line) if len(w) > 1}
    return (number.group(1) if number else None), words


def name_score(a: str, b: str) -> float:
    """Average of Jaccard and containment over meaningful name tokens, 0–1."""
    ta, tb = tokens(a), tokens(b)
    if not ta or not tb:
        return 0.0
    common = len(ta & tb)
    return (common / len(ta | tb) + common / min(len(ta), len(tb))) / 2


def _distinguished(a: str, b: str) -> bool:
    return bool((tokens(a) ^ tokens(b)) & DISTINGUISHING)


def same_property(a: HotelContent, b: HotelContent) -> bool:
    for k in CODE_KEYS:
        if a.codes.get(k) and b.codes.get(k):
            return a.codes[k] == b.codes[k]  # both coded: the code decides, either way
    d = km(a.lat, a.lon, b.lat, b.lon)
    score = name_score(a.name, b.name)
    (na, wa), (nb, wb) = _street(a.address), _street(b.address)
    if na and na == nb and len(wa & wb) >= 1 and d <= 0.25 and score >= 0.5 and not _distinguished(a.name, b.name):
        return True
    return d <= 0.1 and score >= 0.75 and not _distinguished(a.name, b.name)


@dataclass
class Listing:
    partner_id: str
    content: HotelContent
    offers: list[RoomOffer]

    @property
    def key(self) -> str:
        return f"{self.partner_id}:{self.content.partner_ref}"


@dataclass
class Cluster:
    listings: list[Listing] = field(default_factory=list)

    @property
    def aliases(self) -> list[str]:
        """Every id this hotel answers to: its code, and one per partner listing, so a page link
        still resolves when a different set of partners answers the next search."""
        ids = [f"g-{c}" for c in {l.content.codes.get("giata") for l in self.listings} if c]
        return ids + [hotel_id_for(l.key) for l in self.listings]

    @property
    def id(self) -> str:
        return self.aliases[0]


def hotel_id_for(listing_key: str) -> str:
    return "h-" + hashlib.sha256(listing_key.encode()).hexdigest()[:12]


def merge(listings: list[Listing]) -> list[Cluster]:
    """Union-find over pairwise matches, never joining two listings of one partner."""
    parent = list(range(len(listings)))

    def root(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    members: dict[int, set[str]] = {i: {l.partner_id} for i, l in enumerate(listings)}
    for i in range(len(listings)):
        for j in range(i + 1, len(listings)):
            ri, rj = root(i), root(j)
            if ri == rj or members[ri] & members[rj]:
                continue
            if same_property(listings[i].content, listings[j].content):
                parent[rj] = ri
                members[ri] |= members.pop(rj)
    groups: dict[int, Cluster] = {}
    for i, l in enumerate(listings):
        groups.setdefault(root(i), Cluster()).listings.append(l)
    return list(groups.values())


ROOM_CLASSES = ("junior suite", "suite", "studio", "family", "executive", "deluxe", "superior", "classic", "standard", "economy")
BEDS = ("king", "queen", "double", "twin", "single", "bunk")


def room_type(name: str, bed: str | None = None) -> str:
    """Normalized room type for comparing offers across partners: 'Deluxe Room, 1 King Bed' → 'deluxe-king'."""
    text = fold(f"{name} {bed or ''}")
    cls = next((c for c in ROOM_CLASSES if c in text), "standard")
    kind = next((b for b in BEDS if re.search(rf"\b{b}s?\b", text)), "")
    if kind == "single" and re.search(r"\b(2|two)\s+single", text):  # "2 single beds" is a twin room
        kind = "twin"
    return "-".join(x.replace(" ", "-") for x in (cls, kind) if x)
