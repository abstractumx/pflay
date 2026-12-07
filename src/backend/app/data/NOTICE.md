# Data notices: `src/backend/app/data/`

The data files in this folder come from third-party open data. Keep this notice next to them.

## `stations.json.gz`: Open Database License (ODbL) 1.0

Contains information from **Trainline EU stations** (<https://github.com/trainline-eu/stations>), which is made
available here under the **Open Database License (ODbL) 1.0**: <https://opendatacommons.org/licenses/odbl/1-0/>.

`stations.json.gz` is a derivative database of Trainline EU stations. It keeps the European stations, their UIC and
national codes, and their names in 18 languages, which are used as search aliases. PFLAY publishes this derivative
database under the ODbL 1.0. The script that builds it, [`scripts/build_stations.py`](../../scripts/build_stations.py),
documents how it is produced. If you publicly redistribute this file, or a database derived from it, keep this notice,
publish it under the ODbL 1.0 and credit Trainline EU stations.

The file also contains US and Canada-border station records taken from Amtrak's GTFS feed (see below).

## `amtrak_timetable.json.gz`, and the Amtrak records in `stations.json.gz`

These are derived from Amtrak's published GTFS feed (<https://content.amtrak.com/content/gtfs/GTFS.zip>). They hold
stations and the published timetable, with no fares. This data does not come from Trainline EU stations, and PFLAY
does not license it: Amtrak's terms for its GTFS feed apply.

**[To complete]** (owner): confirm Amtrak's terms of use for the GTFS feed, and whether its station records may sit in
the ODbL-licensed `stations.json.gz`.
