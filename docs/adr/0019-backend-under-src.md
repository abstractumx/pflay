# 0019. The backend lives in `src/backend/`

Status: Accepted
Date: 2026-12-04

## Context
The owner moved the FastAPI service from `backend/` to `src/backend/` (an empty `src/frontend/` sits beside it; the
web app stays in `apps/web`). The move had rewritten every import to a package path that does not exist, and the
Makefile, CI and docs still pointed at the old folder, so the service could not start.

## Decision
- **The service's folder is `src/backend/`.** Everything is run from inside it (`make install | dev | test | openapi |
  migrate`), exactly as before.
- **The Python package stays `app`.** Imports are `from app.… import …`, not a path from the repository root: the
  server, pytest, Alembic and the contract export all start in `src/backend/`, and `pyproject.toml` packages `app*`.
- `make openapi` writes to `../../shared/api-contracts/openapi.json`; CI uses `working-directory: src/backend`.
- The Development board files commits under both `backend/` (history) and `src/backend/` in the backend area.

## Consequences
- A moved virtualenv does not work (it holds absolute paths): run `make install` again after a move.
- `src/backend/.env` is the local settings file (never committed); `.env.example` beside it lists every partner key.
- Older ADRs and status-log entries keep the path that was true when they were written.
- Moving the web app under `src/frontend/` is not decided; it would need its own ADR (CI, agents and docs name
  `apps/web`).
