# Architecture decision records

One file per decision, numbered in order: `NNNN-short-title.md`. A record is never edited after it is accepted; a later decision that changes it gets a new number and marks the old one "Superseded by NNNN".

Template:

```markdown
# NNNN. Title

Status: Proposed | Accepted | Superseded by NNNN
Date: YYYY-MM-DD

## Context
What forces the decision.

## Decision
What we do.

## Consequences
What gets easier, what gets harder, what we must now do.
```

| # | Decision | Status |
| --- | --- | --- |
| [0001](0001-apple-native-web-first.md) | Apple-only native client; web app first, then iOS | Accepted |
| [0002](0002-icloud-data-residency.md) | Personal data in the user's CloudKit private DB; Sign in with Apple only | Accepted |
| [0003](0003-backend-stack.md) | Backend in Python / FastAPI with Postgres and Redis | Accepted |
| [0004](0004-journey-timeline-single-record.md) | The Journey Timeline is the single record | Accepted |
