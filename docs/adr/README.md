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
| [0006](0006-bookings-stored-server-side.md) | Bookings (travellers included) stored on PFLAY's server; payment stays with the partner. Amends 0002. 0005 is reserved for the CloudKit sync choice | Accepted |
| [0007](0007-hotel-search-merge-and-stay-data.md) | Hotel search merges the same property across partners; hotel bookings keep the stay but no guest names; non-hotlinkable partner photos served from PFLAY's copy. Narrows 0006 | Accepted |
| [0008](0008-business-operations-library-and-wheel.md) | Business operations library is static app content read on the server; process state, runs and reviews are Business Journey entries that the matrix, operations journal and operating wheel derive from | Accepted; library part amended by 0009 |
| [0009](0009-agent-knowledge-outside-the-app.md) | The Business machine holds structure and state only (every function × operation cell has a process, one seven-stage wheel with Archive); the imported library and tools are agent knowledge in `agents/knowledge`. Amends 0008 | Accepted; event wiring amended by 0012 |
| [0010](0010-ai-agent-team.md) | AI agent team: engineering and business agents as Claude Code subagents (roles in `.claude/agents`, skills in `.claude/skills`, project memory in `.claude/agent-memory`), organised in `agents/` (charter, roster, machine CLI, checks); business agents prepare and draft, the owner records | Accepted |
| [0011](0011-overdue-triage-and-agent-decision-batches.md) | Overdue triage as Business Journey entries (reschedule, reassign, escalate) on one escalation ladder; agent decisions come back as one batch the owner checks and records. Amends 0010 | Accepted |
| [0012](0012-live-event-flow-between-processes.md) | Processes hand work on through live events: `on` / `emits` / `raises` on every card; closing a run starts a run of every listening process (one hop); every event has a sender and a receiver or is external or an outcome. Amends 0009 | Accepted |
| [0013](0013-wallet-portfolios-per-branch.md) | Wallet is a multi-portfolio wallet: Personal plus one portfolio per branch, credentials and a read-only money view; moving a pass charges its spend to that branch (`chargeTo`, `companySpendFor`); no money held, no card numbers | Accepted |
| [0014](0014-agents-do-the-work-one-human-approves.md) | Every process step has a mode (agent, approve, two-person, human); one named person approves, two for money and signatures; approvals are Business Journey entries with one inbox per person; operation skills and `ops-approval` for the agents. Amends 0010, 0011 | Accepted |
| [0015](0015-kpi-measurement-live-or-labelled-sample.md) | KPIs are measured from one catalogue (`lib/kpis.ts`): every KPI has a unit, direction, target and band; live from PFLAY's records where it holds the data, else a labelled sample series; KPI dashboard `/business/kpis`. Amends 0008, 0009 | Accepted |
| [0016](0016-sphere-map-three-js.md) | Sphere map of the Business machine: processes on a 3D shell by function, dependencies from the event wiring, branches on an inner globe, relations on selection; `three` added, client-only (`next/dynamic`, `ssr: false`) | Accepted |
| [0017](0017-development-sector-local-board.md) | Development sector (SEC-07): one route handler, `GET /api/dev/board`, reads git, the PMO board and log, the agent team and Claude Code's session and run records, read only and cached 15 s; local tool, 404 in a production build unless `PFLAY_DEVBOARD=1`; costs are labelled estimates at Claude API list prices | Accepted |
| [0018](0018-trip-domains-under-icloud-residency.md) | Trip domains under iCloud residency: the server keeps only followed segments' identifiers (deleted on request or 12 h after arrival), live status per service in the cache with a labelled sandbox feed and booked trains read from the seller's feed; incidents and costs are stateless (classification, EU261 estimate, receipts parsed in memory, sample rates). Applies 0002, relies on 0006 | Accepted |
| [0019](0019-backend-under-src.md) | The backend lives in `src/backend/` and is run from inside it; the Python package stays `app`; contract export, CI and the Development board follow the new path | Accepted |
