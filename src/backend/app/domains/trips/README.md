# trips

The segments a user follows live, and nothing else of the trip ([ADR 0018](../../../../docs/adr/0018-trip-domains-under-icloud-residency.md)). The trip itself (title, travellers, phases, the Journey Timeline, documents, spend) lives in the user's iCloud (ADR 0002, spec §9).

A segment (`trip_segments`, `app/db/models.py`) is a flight or a train by its identifiers: mode, carrier code and number, local service date, origin and destination (IATA codes; train station ids from `domains/stations`), scheduled departure and arrival as local ISO times with offset, an optional opaque `trip_key` and, for trains booked through Explore with a live seller feed, the `booking_id`. No names, documents, notes, seats, prices or free text: `SegmentIn` forbids extra fields, and `tests/integration/test_live_status.py` pins the table's columns (widening it needs an ADR).

| Route | |
| --- | --- |
| `POST /v1/trips/segments` | Follow a segment (201); the same service again updates its times and trip key (200) |
| `POST /v1/trips/segments/from-booking` | Follow every leg of a train booked through Explore; only identifiers are copied |
| `GET /v1/trips/segments[?trip_key=]`, `GET /v1/trips/segments/{id}` | The user's active segments |
| `DELETE /v1/trips/segments/{id}`, `DELETE /v1/trips/{trip_key}` | Delete one segment, or every segment of a trip |

A segment belongs to the signed-in user (`X-Dev-User` until Sign in with Apple), at most `MAX_SEGMENTS_PER_USER`, and is deleted by the live status worker `SEGMENT_GRACE_H` (12) hours after its scheduled arrival. Nothing is archived.
