"""Build the station directory and the Amtrak timetable used by train search.

Sources (downloaded unless a local path is given):
- Trainline EU stations (https://github.com/trainline-eu/stations), ODbL: European stations with UIC
  and national codes and names in 18 languages (used as aliases). Any public derivative of this
  database must also be published under ODbL, with attribution.
- Amtrak GTFS (https://content.amtrak.com/content/gtfs/GTFS.zip): US / Canada-border stations and
  the published timetable (no fares).

Output: app/data/stations.json.gz and app/data/amtrak_timetable.json.gz.
Run: .venv/bin/python scripts/build_stations.py [--trainline stations.csv] [--amtrak GTFS.zip]
"""

import argparse
import csv
import gzip
import io
import json
import sys
import urllib.request
import zipfile
from pathlib import Path

TRAINLINE = "https://raw.githubusercontent.com/trainline-eu/stations/master/stations.csv"
AMTRAK = "https://content.amtrak.com/content/gtfs/GTFS.zip"
OUT = Path(__file__).resolve().parent.parent / "app" / "data"
NATIONAL = {"sncf_id": "SNCF", "db_id": "DB", "trenitalia_id": "Trenitalia", "renfe_id": "Renfe", "cff_id": "SBB",
            "obb_id": "ÖBB", "ntv_id": "Italo", "atoc_id": "ATOC", "benerail_id": "Benerail", "entur_id": "Entur"}


def fetch(src: str) -> bytes:
    if Path(src).exists():
        return Path(src).read_bytes()
    print(f"downloading {src}", file=sys.stderr)
    with urllib.request.urlopen(src, timeout=120) as r:
        return r.read()


def trainline(raw: bytes) -> list[dict]:
    rows = list(csv.DictReader(io.StringIO(raw.decode("utf-8")), delimiter=";"))
    by_id = {r["id"]: r for r in rows}
    out = []
    for r in rows:
        if r["is_suggestable"] != "t" or r["is_city"] == "t" or not r["latitude"]:
            continue
        if not (r["uic"] or r["uic8_sncf"] or any(r.get(k) for k in NATIONAL)):
            continue  # bus-only stops (FlixBus, Busbud…) are not train stations
        parent = by_id.get(r["parent_station_id"] or "")
        city = parent["name"] if parent and parent["is_city"] == "t" else None
        names = {r[k].strip() for k in r if k.startswith("info:") and r[k].strip()} - {r["name"]}
        codes = {label: r[k] for k, label in NATIONAL.items() if r.get(k)}
        out.append({
            "id": f"eu:{r['id']}", "name": r["name"], "city": city, "country": r["country"],
            "uic": r["uic"] or r["uic8_sncf"] or None, "codes": codes, "lat": round(float(r["latitude"]), 5),
            "lon": round(float(r["longitude"]), 5), "tz": r["time_zone"], "main": r["is_main_station"] == "t",
            "airport": r["is_airport"] == "t", "aliases": sorted(names), "source": "Trainline EU (ODbL)",
        })
    return out


# GTFS has no city field; the busiest Amtrak stations get their city and common names by hand.
AMTRAK_CITY = {
    "NYP": ("New York", ["New York Penn Station", "Penn Station", "Moynihan Train Hall"]),
    "BOS": ("Boston", ["Boston South Station"]), "BBY": ("Boston", ["Boston Back Bay"]),
    "WAS": ("Washington", ["Washington Union Station", "Union Station DC"]), "PHL": ("Philadelphia", ["Philadelphia 30th Street"]),
    "NWK": ("Newark", ["Newark Penn Station"]), "EWR": ("Newark", ["Newark Liberty Airport"]), "BAL": ("Baltimore", ["Baltimore Penn Station"]),
    "CHI": ("Chicago", ["Chicago Union Station"]), "LAX": ("Los Angeles", ["Los Angeles Union Station"]),
    "STM": ("Stamford", []), "NHV": ("New Haven", ["New Haven Union Station"]), "PVD": ("Providence", []),
    "ALB": ("Albany", ["Albany Rensselaer"]), "SEA": ("Seattle", ["Seattle King Street"]), "PDX": ("Portland", ["Portland Union Station"]),
    "SAC": ("Sacramento", []), "EMY": ("Emeryville", ["San Francisco"]), "SAN": ("San Diego", ["San Diego Santa Fe Depot"]),
    "MTR": ("Montreal", ["Montréal Gare Centrale"]), "TWO": ("Toronto", ["Toronto Union Station"]),
}


def amtrak(raw: bytes) -> tuple[list[dict], dict]:
    z = zipfile.ZipFile(io.BytesIO(raw))
    read = lambda name: list(csv.DictReader(io.TextIOWrapper(z.open(name), "utf-8-sig")))  # noqa: E731
    stations = []
    for s in read("stops.txt"):
        name = s["stop_name"].replace(" Amtrak Station", "").replace(" Station", "")
        city, extra = AMTRAK_CITY.get(s["stop_id"], (None, []))
        stations.append({
            "id": f"us-amtrak:{s['stop_id']}", "name": s["stop_name"], "city": city, "country": "CA" if s["stop_id"] in ("MTR", "TWO") else "US",
            "uic": None, "codes": {"Amtrak": s["stop_code"] or s["stop_id"]}, "lat": round(float(s["stop_lat"]), 5),
            "lon": round(float(s["stop_lon"]), 5), "tz": s["stop_timezone"], "main": False, "airport": False,
            "aliases": ([name] if name != s["stop_name"] else []) + extra, "source": "Amtrak GTFS",
        })
    routes = {r["route_id"]: r["route_long_name"] or r["route_short_name"] for r in read("routes.txt")}
    calendar = {c["service_id"]: {"days": "".join(c[d] for d in ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")),
                                  "start": c["start_date"], "end": c["end_date"]} for c in read("calendar.txt")}
    exceptions: dict[str, dict[str, str]] = {}
    if "calendar_dates.txt" in z.namelist():
        for e in read("calendar_dates.txt"):
            exceptions.setdefault(e["service_id"], {})[e["date"]] = e["exception_type"]
    trips = {t["trip_id"]: {"route": routes.get(t["route_id"], ""), "number": t.get("trip_short_name") or "",
                            "service": t["service_id"], "stops": []} for t in read("trips.txt")}
    for st in read("stop_times.txt"):
        if st["trip_id"] in trips:
            trips[st["trip_id"]]["stops"].append((int(st["stop_sequence"]), st["stop_id"], st["arrival_time"], st["departure_time"]))
    for t in trips.values():
        t["stops"] = [s[1:] for s in sorted(t["stops"])]
    return stations, {"calendar": calendar, "exceptions": exceptions, "trips": list(trips.values())}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--trainline", default=TRAINLINE)
    ap.add_argument("--amtrak", default=AMTRAK)
    a = ap.parse_args()
    eu = trainline(fetch(a.trainline))
    us, timetable = amtrak(fetch(a.amtrak))
    OUT.mkdir(parents=True, exist_ok=True)
    with gzip.open(OUT / "stations.json.gz", "wt", encoding="utf-8") as f:
        json.dump({"sources": ["Trainline EU stations, ODbL (github.com/trainline-eu/stations)", "Amtrak GTFS"],
                   "stations": eu + us}, f, ensure_ascii=False, separators=(",", ":"))
    with gzip.open(OUT / "amtrak_timetable.json.gz", "wt", encoding="utf-8") as f:
        json.dump(timetable, f, separators=(",", ":"))
    print(f"{len(eu)} European + {len(us)} Amtrak stations; {len(timetable['trips'])} Amtrak trips", file=sys.stderr)


if __name__ == "__main__":
    main()
