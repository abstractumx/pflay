# Architecture

PFLAY is Apple-native and private by design: the user's personal travel record lives in their own iCloud, and PFLAY's backend handles only what must be shared or live. Clients sign in with Apple, read and write the timeline through CloudKit, and call the backend for status feeds, search, booking, the Stay Channel relay and push.

## System overview

```mermaid
flowchart LR
  subgraph Device["User's devices"]
    IOS["iOS app (SwiftUI)"]
    WEB["Web app (Next.js)"]
    WATCH["Watch / widgets (V1+)"]
  end

  subgraph Apple["Apple"]
    SIWA["Sign in with Apple"]
    CK[("CloudKit private DB\nJourney Timeline, documents,\nnotes, encounters, expenses")]
    APNS["APNs / Live Activities"]
    WK["WeatherKit"]
  end

  subgraph Backend["PFLAY backend (FastAPI)"]
    API["REST API /api/v1"]
    WORK["Workers\nstatus polling, email parsing, alerts"]
    PG[("Postgres\nnon-personal state")]
    RD[("Redis\ncache, queues")]
  end

  subgraph Ext["External providers"]
    FLT["Flight / rail status"]
    SUP["Search and booking suppliers"]
    PMS["Property systems / email-SMS bridge"]
  end

  IOS & WEB --> SIWA
  IOS --> CK
  WEB -- CloudKit JS --> CK
  WATCH --> CK
  IOS & WEB --> API
  API --> PG & RD
  WORK --> RD
  WORK --> FLT & SUP
  API --> SUP & PMS
  WORK --> APNS --> IOS
  API --> WK
```

The arrow that matters: **clients write the timeline to CloudKit, not to the backend.** The backend sees trip identifiers and live data, never the timeline itself (spec §9, [ADR 0002](../adr/0002-icloud-data-residency.md)). One exception: bookings made through Explore are stored server-side with their travellers, so partner webhooks and admin tracking work ([ADR 0006](../adr/0006-bookings-stored-server-side.md)); hotel bookings keep the stay but no guest names ([ADR 0007](../adr/0007-hotel-search-merge-and-stay-data.md)).

## Where data lives

| Data | Store | Why |
| --- | --- | --- |
| Journey Timeline nodes, branches | CloudKit private DB | Personal record; syncs across the user's devices |
| Documents (passport, visas, insurance) | CloudKit private DB, end-to-end encrypted | Sensitive; PFLAY never needs it server-side |
| Notes, encounters, events, expenses, pack inventory, declared sections | CloudKit private DB | Personal |
| Photos and videos attached to nodes | CloudKit private DB (`CKAsset`) | Personal; today in-memory object URLs only, nothing uploaded |
| Followed segments (mode, carrier and number, service date, origin, destination, scheduled times, optional booking id) | Backend (`trip_segments`) | The live status worker must know what to poll; identifiers only, deleted on request or 12 h after arrival ([ADR 0018](../adr/0018-trip-domains-under-icloud-residency.md)) |
| Live flight and rail status, recent status events | Backend (Redis or in-memory cache, per service) | Polled from providers, shared across users on the same flight; no user in the cache ([ADR 0018](../adr/0018-trip-domains-under-icloud-residency.md)) |
| Receipts sent for parsing, amounts sent for conversion | Nowhere: read in memory for one request | Request-scoped helpers; nothing written to disk, database or logs ([ADR 0018](../adr/0018-trip-domains-under-icloud-residency.md)) |
| Search results, checkout sessions, bookings with their travellers | Backend | Partner integrations, webhooks and postbacks run server-side ([ADR 0006](../adr/0006-bookings-stored-server-side.md)). Payment never reaches PFLAY: it stays in the partner's checkout |
| Stay Channel messages | Backend relay | Two parties (guest and property); end-to-end encrypted between PFLAY apps |
| Push tokens, alert throttling | Backend | Needed to send APNs and Live Activity updates |
| Company records (Business sector: plan, branches, assets, contracts, budgets, Business Journey) | Undecided; in memory today | Shared by a team, so neither the private database nor the booking exception fits; needs an ADR (see [status-and-roadmap.md](status-and-roadmap.md#open-technical-questions)) |

If iCloud is off, the timeline stays on the device with a banner saying nothing syncs (§9).

## Clients

iOS has five tabs over one shared trip object: Explore, Trips (Command Center), Wallet, Insights, Profile. The web app has seven sectors: Explore, Trips, Insights, Wallet, Services, Business, with Profile pinned last (07); Trips, Services and Business get a second nav column (Trips: Live and Dossier; Services: On trip; Business: Plan, Operate, Company). Trips opens by default when a trip is within 24 hours or under way (§3).

| | Web (`apps/web`) | iOS (`apps/ios`) |
| --- | --- | --- |
| UI | Next.js 16 App Router, React 19, Tailwind v4 | SwiftUI, iOS 18+ |
| State | `TripProvider` in `src/lib/store.tsx` (trip) and `BusinessProvider` in `src/lib/businessStore.tsx` (company), in memory | `TripStore` in `Core/Store/TripStore.swift` (trip), in memory; screens not yet ported read `SampleData` or values in the view |
| Persistence today | None (reload resets) | None |
| Persistence target | CloudKit JS for the timeline, REST for live data | CloudKit + offline cache in `Core/Persistence` |
| Live behavior today | Simulated in the store (one gate change B38 → B42, raised as an alert in the ticker) | Simulated in the store (the same gate change, raised as an alert banner on the Command Center); the Stay Channel reply is still faked in its view |
| Times and ETAs | One module, `src/lib/schedule.ts`; walk and drive times are sample Apple Maps estimates (live ETAs need MapKit JS) | `Core/Models/Schedule.swift`, ported from `schedule.ts`, for the store and the screens on it; `SampleData` (relative to launch) for the rest (target: `MKDirections`) |
| Maps (Atlas, Explore route preview) | Projected on the server with d3-geo from the `world-atlas` 110m TopoJSON (`src/lib/worldmap.ts`); the client receives rounded SVG paths, never the TopoJSON | Not built (target: MapKit overlays or a pre-rendered shape set) |

The web app is ahead: it has the shared store, the git-tree Journey Timeline with manual nodes and deletion, Events (§5.16), pack inventory, archive, declared sections, phase rail, connections and free time, the alert ticker, the emergency line (with nearest jail), structured incidents with claim states and status nodes, Insights computed from trip history, the Atlas world map, Explore over the backend (flights, hotels, trains, cars, events) with Bookings, the Services sector (Laundry, Food, Art, Gaming 21+, Connect 18+) and the Business sector. iOS has the shared trip store and the git-tree Journey Timeline with manual nodes and deletion, which the Cost dashboard, the Incident log and part of the Command Center read; its other screens are the earlier set on sample data. See [status-and-roadmap.md](status-and-roadmap.md).

## Backend

Python / FastAPI with Postgres and Redis, run locally through Docker ([ADR 0003](../adr/0003-backend-stack.md)); it lives in `src/backend/` and its package is `app` ([ADR 0019](../adr/0019-backend-under-src.md)). The first slice runs: search and booking. `POST /v1/search` fans out to every partner of a category (sandbox partners for every mode, Duffel, Ticketmaster, Uber, Lyft, the Amtrak timetable) and merges their offers; hotels have their own merged search (`POST /v1/hotels/search`, [ADR 0007](../adr/0007-hotel-search-merge-and-stay-data.md)); trains search by station id from the station directory; `POST /v1/checkout` returns the partner's checkout URL (payment never reaches PFLAY); bookings come back through `POST /v1/webhooks/{partner}` (signature checked, replays ignored), affiliate postbacks (`/v1/postbacks/{partner}`, rides and rentals), the partner's status API on return, a reconcile loop, or manual confirmation for deep-link partners; all of them go through `record()` in `domains/booking/service.py`. The four trip domains run under [ADR 0018](../adr/0018-trip-domains-under-icloud-residency.md): `trips` keeps the identifiers of the segments a user follows (`/v1/trips/segments`), `live_status` polls their feeds in an in-process worker, caches the status per service and turns each change into a typed event (`/v1/live/...`; a labelled sandbox feed until AE-013, booked trains read from the seller's feed), `incidents` classifies events and estimates EU261 entitlement without storing anything (`/v1/incidents/...`), and `costs` parses receipts in memory and converts currencies at labelled sample rates (`/v1/costs/...`). Settings default to SQLite and an in-memory cache; Postgres and Redis take over through `DATABASE_URL` / `REDIS_URL` (`infra/docker/compose.yml`). Dev auth is an `X-Dev-User` header until Sign in with Apple is wired. The OpenAPI contract is exported to `shared/api-contracts/openapi.json`. Details in [status-and-roadmap.md](status-and-roadmap.md#backend-srcbackend--search-booking-and-trip-domains).

```
src/backend/app/
├── api/v1/         HTTP routes
├── core/           settings, auth/security, logging
├── db/             SQLAlchemy base and sessions
├── domains/        one package per domain: models, schemas, service, repository
├── integrations/   one adapter per partner behind `Partner` (base.py) / `HotelPartner` (hotels.py); sandboxes in mock/
├── ml/             delay probability, price forecast, recommendations (README only)
└── workers/        reconcile loop and live status polling (in process); email parsing, alerts, debrief later
```

| Domain | Responsibility | First needed |
| --- | --- | --- |
| `auth` | Sign in with Apple token validation, sessions | MVP |
| `trips` | Segments the user follows live: identifiers only (no names, seats, prices or notes), deleted on request or 12 h after arrival; following a train booking's legs ([ADR 0018](../adr/0018-trip-domains-under-icloud-residency.md)) | MVP (running) |
| `live_status` | Flight and rail status per followed service: `StatusProvider`, labelled sandbox feed, booked trains from the seller's feed, polling worker, typed events (gate, platform, delay, cancellation, diversion, belt). Weather and ground status later | MVP (running, sandbox) |
| `incidents` | Stateless: incident candidates from status events (buffer rules stay on the client), EU261 entitlement estimate; nothing stored | MVP (running) |
| `costs` | Request-scoped: receipt parsing in memory (text, HTML, PDF; photos recognised on the device), currency conversion behind a rates provider (sample rates); nothing stored | MVP (running, sample rates) |
| `notifications` | Push, Live Activity updates, throttling (§6 rules) | MVP |
| `search` | Multi-modal search across partners (flights, trains, cars, events, art), true price, smart alternatives | V1 (running) |
| `hotels` | Hotel search merged across partners, one hotel page, hosted photo copies | V1 (running) |
| `stations` | Station directory for train search (Trainline EU, ODbL; Amtrak GTFS) and missing-station requests | V1 (running) |
| `art` | Gallery venues near the stay for Services → Art | V1 (running, sandbox) |
| `sandbox` | Stand-in checkout and manage pages for sandbox partners, sending signed webhooks or postbacks | Dev |
| `booking` | Hand-off to the partner's checkout (hosted, deep link or affiliate; payment and card data stay with the partner), bookings returned by webhook, postback, status API or manual confirmation; PFLAY's fee only as the partner reports it | V1 (running) |
| `stay_channel` | Guest ↔ property relay, routing, escalation | V1 |
| `wallet` | Pass generation and updates | V1 |
| `debrief`, `insights`, `atlas` | Post-trip report, analytics, Travel Atlas | V1 |

**Open conflict.** Some domain READMEs (`wallet`, `debrief`, `atlas`, `insights`) predate the iCloud decision and describe storing personal records server-side. Under ADR 0002 these domains must either work on data the client sends for one request and discard it, or move to the client. Resolve this per domain before writing its models. Settled: bookings ([ADR 0006](../adr/0006-bookings-stored-server-side.md), server-side with their travellers) and `trips`, `live_status`, `incidents`, `costs` ([ADR 0018](../adr/0018-trip-domains-under-icloud-residency.md): followed segments' identifiers with an expiry, live status per service, everything else request-scoped).

## Live update flow

How a gate change reaches the user, end to end (target design):

```mermaid
sequenceDiagram
  participant P as Flight data provider
  participant W as live_status worker
  participant R as Redis
  participant N as notifications
  participant A as iOS app
  participant C as CloudKit

  W->>P: poll segment status (one poll per service)
  P-->>W: gate B38 → B42
  W->>R: store new status, diff vs previous
  W->>N: emit "gate change" event
  N->>A: push + Live Activity update (.warning haptic)
  A->>C: write status node (incident if the buffer is under 45 min)
```

Built today up to the event: `trip_segments` says what to poll, the worker diffs each poll in the cache and keeps the event (`GET /v1/live/events`); the sandbox feed stands in for the provider and the client polls instead of receiving a push. `POST /v1/incidents/classify` says whether an event can be an incident by itself or needs the client's buffer rule. The client, not the server, writes the timeline node, so personal history stays in iCloud. A gate change is a `status` node on the flight; it becomes an incident only if it hurt (tight buffer, missed bag or money spent), per `gateChangeQualifies` in the web model.

## AI agents

Two teams of Claude Code subagents work in the repository ([ADR 0010](../adr/0010-ai-agent-team.md),
[agents/README.md](../../agents/README.md)). Engineering agents (`pflay-web`, `pflay-backend`, `pflay-ios`,
`pflay-docs`, `pflay-reviewer`) change code. Business agents (`biz-coordinator` plus one per function) run the
Business machine's processes: they read the machine through `agents/machine.mjs` (which loads `apps/web/src/lib/matrix.ts`
and `lib/ops/design` directly), use the know-how in `agents/knowledge/business`, draft into `agents/out/` (git-ignored)
and end each run with the Business Journey entries for the owner to record; nothing they do reaches the app or the
backend. Roles live in `.claude/agents`, skills in `.claude/skills`, project memory in `.claude/agent-memory`
(how to work only; never personal data or company records). `node agents/check.mjs` keeps the roster in step with the
ten functions. Overdue runs are triaged in one pass by `biz-coordinator` (skill `ops-triage`); the owner pastes its
decision batch into `/business/triage`, which checks it and records it on confirmation ([ADR 0011](../adr/0011-overdue-triage-and-agent-decision-batches.md)).

## Decisions

| ADR | Decision |
| --- | --- |
| [0001](../adr/0001-apple-native-web-first.md) | Apple-only native client; build the web app first, then iOS |
| [0002](../adr/0002-icloud-data-residency.md) | Personal data in the user's CloudKit private DB; Sign in with Apple only |
| [0003](../adr/0003-backend-stack.md) | Backend in Python / FastAPI with Postgres and Redis |
| [0004](../adr/0004-journey-timeline-single-record.md) | The Journey Timeline is the single record every screen derives from |
| [0006](../adr/0006-bookings-stored-server-side.md) | Bookings, travellers included, are stored on PFLAY's server; payment stays with the partner |
| [0007](../adr/0007-hotel-search-merge-and-stay-data.md) | Hotel search merges the same property across partners; hotel bookings keep no guest names; photos that may not be hotlinked are served from PFLAY's copy |
| [0008](../adr/0008-business-operations-library-and-wheel.md) | Business operations library (processes, templates, tools, registers, articles per function) is static content read on the server (`lib/ops/catalog.ts`); process state, runs and reviews are Business Journey entries the matrix, operations journal and operating wheel derive from. Library part amended by 0009 |
| [0009](../adr/0009-agent-knowledge-outside-the-app.md) | The Business machine holds structure and state only: designed processes (117 at the decision, 163 today) filling every function × operation cell, one seven-stage wheel ending in Archive; the imported library and tools moved out of the app to `agents/knowledge` for the function agents |
| [0010](../adr/0010-ai-agent-team.md) | AI agent team as Claude Code subagents: engineering agents change code; business agents (coordinator + one per function) prepare, draft and compute while the owner records; roles, skills and project memory under `.claude/`, organisation under `agents/` |
| [0011](../adr/0011-overdue-triage-and-agent-decision-batches.md) | Overdue triage (`/business/triage`): reschedule, reassign and escalate are Business Journey entries held until the next finished run, on one escalation ladder; `biz-coordinator` decides the whole queue in one batch that the owner checks and records |
| [0012](../adr/0012-live-event-flow-between-processes.md) | Live event flow: closing a run fires its `emits` and the `raises` picked (or `deviation.logged`), starting a run of every listening process at the right branch, one hop per run; every event is sent and received, external or an outcome (`check:ops`) |
| [0013](../adr/0013-wallet-portfolios-per-branch.md) | Wallet portfolios: Personal (personal data, CloudKit) plus one per branch (company data); passes derived from the timeline; a move charges spend to that branch via `JourneyNode.chargeTo`, read by `companySpendFor` for every budget figure; no money held, no card numbers |
| [0014](../adr/0014-agents-do-the-work-one-human-approves.md) | Agents do the work, one named human approves: step modes (`lib/ops/modes.ts`), approval requests on the Business Journey, `/business/approvals`, agent runs that close themselves; `ops-approval` and one skill per operation for the agents |
| [0015](../adr/0015-kpi-measurement-live-or-labelled-sample.md) | KPI catalogue and measurement (`lib/kpis.ts`): 337 KPIs defined, 18 live from records, the rest labelled sample until a source is connected; KPI dashboard `/business/kpis` |
| [0016](../adr/0016-sphere-map-three-js.md) | Sphere map (`/business/map`): three.js scene loaded in the browser only; the graph is plain data in `lib/ops/graph.ts` (processes on a shell, event-wiring dependencies, branches on an inner globe), relations computed for the selection from the live journal |
| [0017](../adr/0017-development-sector-local-board.md) | Development sector (`/development`, SEC-07): `GET /api/dev/board` builds one read-only view from git, `PMO/`, the agent team and `~/.claude/projects` (`lib/dev/*.ts`, server only, cached 15 s), polled every 15 s by the pages; answers only under `next dev` or `PFLAY_DEVBOARD=1` |
| [0018](../adr/0018-trip-domains-under-icloud-residency.md) | Trip domains under iCloud residency: `trips` keeps only followed segments' identifiers (deleted on request or 12 h after arrival); `live_status` polls each service once, caches status and typed events per service (labelled sandbox feed until AE-013; booked trains from the seller's feed); `incidents` and `costs` are stateless (candidates, EU261 estimate, receipts parsed in memory, sample rates) |

Last reviewed: 2026-12-07
