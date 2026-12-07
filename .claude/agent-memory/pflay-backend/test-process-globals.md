---
name: test-process-globals
description: Process-wide state in backend tests (cache, sandbox partners, sandbox status feed, lru_cache settings) and the clock - fixture resets, dates relative to now, never fixed future dates
metadata:
  type: feedback
---

`app.core.cache.cache`, the mock partners' `_bookings` and `SANDBOX_STATUS` (injected feed changes) live for the whole
pytest process; only the database is dropped per test. The `client` fixture in `tests/conftest.py` clears the cache
and the sandbox feed. Background loops never start in tests (httpx's ASGITransport skips the lifespan; conftest also
sets `RECONCILE_ENABLED=false`, `LIVE_STATUS_ENABLED=false`) and `LIVE_STATUS_MIN_REFRESH_S=0` so every poll runs.

**Why:** live status keys its cache by service (flight number + date), so two tests following the same flight would
see each other's status and events without the reset. Fixed future dates (2027-03-10 in the AE-009 tests) are a time
bomb: the day after, following the segment returns 422 "already ended" and CI goes red (reviewer finding, 2026-12-07).

**How to apply:**
- Build trip dates from the real clock (`datetime.now(UTC).date() + timedelta(days=30)`) and write the offsets out.
  Where the server applies a station's time zone, compute the expected offset with `ZoneInfo` (DST moves it).
- Move time by monkeypatching `app.integrations.mock.status.now` or `app.domains.trips.service.utcnow`, never by
  sleeping. When adding a new process-wide store, clear it in the fixture.
- A pytest plugin (`-p`) that imports `app.*` at load time runs before conftest sets the env, so `get_settings()`
  (lru_cache) caches the wrong settings; import inside a hook such as `pytest_sessionstart` instead.

Related: [[migrations-autogenerate-dev-db]].
