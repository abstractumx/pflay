.PHONY: install dev test openapi migrate

install:
	/opt/homebrew/bin/python3.11 -m venv .venv || python3.11 -m venv .venv
	.venv/bin/pip install -e ".[dev]"

dev:
	.venv/bin/uvicorn app.main:app --reload --port 8000

test:
	.venv/bin/pytest -q

migrate:
	.venv/bin/alembic upgrade head

# The contract every client builds against (ADR 0003).
openapi:
	.venv/bin/python -c "import json; from app.main import app; print(json.dumps(app.openapi(), indent=2))" > ../../shared/api-contracts/openapi.json
