# Backend

Python / FastAPI: API, background workers, ML. Postgres + Redis (SQLite and an in-memory cache in dev).

Today it runs search and booking across travel partners: `POST /v1/search`, checkout hand-off, partner webhooks, bookings, admin tracking. Payment always happens at the partner. See `docs/developers/status-and-roadmap.md` for routes and partners, and ADR 0006 for why bookings are stored here.

```sh
make install && make dev   # http://localhost:8000/docs
make test
make openapi               # → shared/api-contracts/openapi.json
```

Partners live in `app/integrations/` behind the `Partner` contract (`base.py`); `registry.py` picks the real partner when its key is set, else the sandbox one.
