# Backend

Python / FastAPI: API, background workers, ML. Postgres + Redis (SQLite and an in-memory cache in dev).

Today it runs search and booking across travel partners: `POST /v1/search`, checkout hand-off, partner webhooks, bookings, admin tracking. Payment always happens at the partner. See `docs/developers/status-and-roadmap.md` for routes and partners, and ADR 0006 for why bookings are stored here.

It also runs the four trip domains under ADR 0018: `trips` (segments a user follows, identifiers only, deleted 12 h after arrival), `live_status` (a polling worker that caches status per service and records gate, platform, delay, cancellation, diversion and belt events; labelled sandbox feed until a real one is keyed), and the stateless `incidents` (candidates, EU261 estimate) and `costs` (receipts parsed in memory, sample currency rates). The personal trip record stays in the user's iCloud.

```sh
make install && make dev   # http://localhost:8000/docs
make test
make openapi               # → shared/api-contracts/openapi.json
```

Partners live in `app/integrations/` behind the `Partner` contract (`base.py`); `registry.py` picks the real partner when its key is set, else the sandbox one. Status feeds implement `StatusProvider` (`status.py`) and rates `RatesProvider` (`fx.py`), with labelled stand-ins in `mock/`. Workers (`app/workers/`) run in process; tests turn them off (`RECONCILE_ENABLED`, `LIVE_STATUS_ENABLED`).
