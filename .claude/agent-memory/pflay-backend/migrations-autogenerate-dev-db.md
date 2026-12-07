---
name: migrations-autogenerate-dev-db
description: Alembic autogenerate against src/backend/pflay.db shows no changes because the running dev server already created the tables; write the migration by hand or autogenerate against a scratch SQLite DB
metadata:
  type: feedback
---

Do not trust `alembic revision --autogenerate` against the default `DATABASE_URL` (`src/backend/pflay.db`) while
`make dev` runs: uvicorn `--reload` restarts on every model edit and the dev lifespan calls `create_all()`, so the
new table already exists and autogenerate finds nothing.

**Why:** hit on AE-009 (`trip_segments`); an empty migration would have passed `make test` (tests use `create_all`,
not Alembic) and broken Postgres.

**How to apply:** write the migration by hand from the model, then check it on a scratch DB in the scratchpad:
`DATABASE_URL=sqlite+aiosqlite:///<scratch>/mig.db .venv/bin/alembic upgrade head`, `downgrade -1`, `upgrade head`,
then `alembic check` must say "No new upgrade operations detected". See also [[test-process-globals]].
