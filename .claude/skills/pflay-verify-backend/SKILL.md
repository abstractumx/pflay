---
name: pflay-verify-backend
description: Verify a change to the FastAPI backend — tests, migrations, the exported OpenAPI contract and the web app's generated types. Use before reporting any backend change as done.
---

# Verify the backend

```sh
cd src/backend
make install                 # once (.venv, Python 3.11)
make test                    # pytest; every booking path, signatures, replays, scoping
make openapi                 # if routes or schemas changed → shared/api-contracts/openapi.json
cd ../../apps/web && npm run api:types && npx tsc --noEmit   # regenerate src/lib/api-types.ts, check the web still types
```

- A new table or column needs an Alembic migration in `src/backend/migrations/versions/` (`make migrate` applies it on
  Postgres; dev uses SQLite).
- A new partner implements `Partner` in `app/integrations/base.py`, is chosen in `registry.py` only when its key is set,
  and has a labelled sandbox in `integrations/mock/`.
- Every booking path goes through `record()` in `domains/booking/service.py`.
- Tests run with `GEOCODER_ENABLED=false`; never hit live partner APIs from tests.
- Smoke test by hand: `make dev`, then http://localhost:8000/docs.

Report failures with their output. Then apply `pflay-guardrails` rows 1–4 and 15–16.
