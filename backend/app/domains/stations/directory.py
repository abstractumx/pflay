"""The station directory: one index for every train search (spec: Trains, station boxes).

Built by scripts/build_stations.py from Trainline EU stations (ODbL) and Amtrak GTFS. A station
that is not here cannot be searched; the picker offers "request station" instead.
Matching: every word of the query must start a word of the station's name, city or aliases
("Milan Central" and "MI Centrale" both find Milano Centrale); exact codes (UIC, national, Amtrak) win.
"""

import bisect
import gzip
import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

from pydantic import BaseModel

DATA = Path(__file__).resolve().parents[2] / "data" / "stations.json.gz"


class Station(BaseModel):
    id: str
    name: str
    city: str | None
    country: str
    uic: str | None
    codes: dict[str, str]
    lat: float
    lon: float
    tz: str
    main: bool
    airport: bool
    aliases: list[str]
    source: str


def words(s: str) -> list[str]:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return [w for w in re.split(r"[^a-z0-9]+", s) if w]


class Directory:
    def __init__(self, stations: list[Station], sources: list[str]):
        self.stations, self.sources = stations, sources
        self.by_id = {s.id: s for s in stations}
        self.by_code: dict[str, list[int]] = {}
        pairs: list[tuple[str, int]] = []
        self.name_words: list[set[str]] = []
        for i, s in enumerate(stations):
            own = set(words(s.name))
            self.name_words.append(own)
            every = own | set(words(s.city or "")) | {w for a in s.aliases for w in words(a)}
            pairs += [(w, i) for w in every]
            for code in {s.uic, *s.codes.values()} - {None}:
                self.by_code.setdefault(code.upper(), []).append(i)
        pairs.sort()
        self.words = [p[0] for p in pairs]
        self.owners = [p[1] for p in pairs]

    def _starting(self, prefix: str) -> set[int]:
        lo = bisect.bisect_left(self.words, prefix)
        hi = bisect.bisect_left(self.words, prefix + "￿")
        return set(self.owners[lo:hi])

    def search(self, q: str, limit: int = 8) -> list[Station]:
        qw = words(q)
        if not qw:
            return []
        exact = self.by_code.get(q.strip().upper(), [])
        hits = None
        for w in sorted(qw, key=len, reverse=True):  # longest word first narrows fastest
            found = self._starting(w)
            hits = found if hits is None else hits & found
            if not hits:
                break
        joined = " ".join(qw)

        def score(i: int) -> float:
            s, own = self.stations[i], self.name_words[i]
            in_name = all(any(n.startswith(w) for n in own) for w in qw)
            return (1000 * (i in exact) + 100 * in_name + 60 * s.main + 40 * (" ".join(words(s.name)).startswith(joined))
                    + 20 * (words(s.name)[:1] == qw[:1]) - len(s.name) / 50)

        ranked = sorted(set(exact) | (hits or set()), key=score, reverse=True)
        return [self.stations[i] for i in ranked[:limit]]

    def get(self, station_id: str) -> Station | None:
        return self.by_id.get(station_id)


@lru_cache
def directory() -> Directory:
    data = json.load(gzip.open(DATA, "rt", encoding="utf-8"))
    return Directory([Station(**s) for s in data["stations"]], data["sources"])
