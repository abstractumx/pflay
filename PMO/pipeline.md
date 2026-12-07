# Pipeline

The delivery board. One row per work item; the `pflay-pmo-update` skill moves rows and keeps the summary current.
Stages and ids: [README.md](README.md). Detail of what is built:
[status-and-roadmap.md](../docs/developers/status-and-roadmap.md).

## Summary

As of 2026-12-07: 23 Done · 0 Review · 1 In progress · 4 Next · 9 Backlog · 0 Blocked.

Attention: the owner accepted ADR 0018 on 2026-12-07, so AE-009 and AE-032 are committed, together (the move to
`src/backend/` carries AE-009's files), along with AE-029 and AE-014 slice 1 (AE-014 continues). The repository was
recreated on 2026-12-07; the owner then made it public as `abstractumx/pflay` with default branch `master`, and
CI, the docs and the local checkout follow (AE-037). The station directory's ODbL notice is in
`src/backend/app/data/NOTICE.md`; Amtrak's GTFS terms wait for the owner ([To complete] there). Waiting for the owner
on GitHub: 4 open Dependabot PRs (cross-spawn, zod, next 16.4.5, minimatch + typescript-eslint), which address the
14 open Dependabot alerts on `apps/web/package-lock.json` (3 critical, 3 high, 8 moderate: next, cross-spawn, minimatch).
Commit `0bf9f6a` "documentations update" carries no item id. The Development sector (`/development`) shows all of
this live.

## In progress

| Id | Item | Area | Owner | Since | Last update |
| --- | --- | --- | --- | --- | --- |
| AE-014 | iOS parity with the web app (Journey git tree, Events, Pack, Archive, Services, Business…) | ios | `pflay-ios` | 2026-11-19 | 2026-12-07 — slice 1 committed: shared trip store and git-tree Journey Timeline |

## Review

_None._

## Next (agreed order)

| Id | Item | Area | Owner | Depends on |
| --- | --- | --- | --- | --- |
| AE-010 | Wire the web app to the API and CloudKit JS | web | `pflay-web` | AE-016 (AE-009 done) |
| AE-011 | Wire the iOS app to the API, with an offline cache | ios | `pflay-ios` | AE-010 |
| AE-012 | Email trip import | backend | `pflay-backend` | AE-009 (done) |
| AE-013 | Real flight and weather providers | backend | `pflay-backend` | the owner's provider account and key |

## Backlog

| Id | Item | Area | Notes |
| --- | --- | --- | --- |
| AE-016 | Sign in with Apple, one sign-in for CloudKit JS and the backend | web, backend | open question in the roadmap |
| AE-017 | Host-web inbox for the Stay Channel | host-web | stack not chosen |
| AE-018 | Signed partners for hotels, trains, cars (live results and fees) | backend | needs agreements and keys |
| AE-019 | Company-data ADR and an API so business agents write to the Business Journey | business, backend | needs an ADR first |
| AE-031 | Business pages overflow on phones: at 500 px every `/business/*` page lays out ~587 px wide (shell or SubNav strip) and scrolls sideways | web | found while building AE-029 |
| AE-020 | Booking data protection before real partners (ADR 0006: encryption at rest, access logs, retention, deletion) | backend | blocks going live; ADR 0018 asks the same of followed segments (deletion with the account, logged admin reads) |
| AE-034 | Live status follow-ups from the AE-009 review | backend | N1 one follower's times shape the shared sandbox feed; N2 unknown flights are never throttled; N4 booked-train cache entry per booking; N5 partial follow from a booking on a 422; N6 segments delayed > 12 h expire before landing; N7 segment order sorts offset strings; N8 `DELETE /v1/trips/segments` with no id matches trip key "segments"; N9 a trip key cannot be cleared; N10 possible validation-error log of ticket fields (check against guardrail row 1 first) |
| AE-035 | Journey time ledger sums deleted nodes' waits (reviewer N11) | web, ios | web `app/trips/journey/JourneyTimeline.tsx` ~246 (`TimeRail`), iOS `Features/Journey/TimeLedgerCard.swift:14`; totals must skip `deleted` nodes |
| AE-036 | Docs drift found by `pflay-docs` on 2026-12-07 | docs | CLAUDE.md's Business Plan nav omits My desk; CLAUDE.md says iOS has "the same screens"; `architecture.md` and `status-and-roadmap.md` say Profile is 07 (it is 08); status "Not built" still lists KPI measurement; investors whitepaper §10 and kickstarted status dated October; `ios-build-guide.md` ~258 sketch shows `TripStore(sample: true)`; SEC-06.10 used twice (Functions and Triage) |

## Blocked

_None._

## Done

| Id | Item | Area | Commit | Date |
| --- | --- | --- | --- | --- |
| AE-001 | Web and iOS apps on sample data, docs whitepaper | web, ios, docs | `5a6d346` Initial commit | 2026-10-04 |
| AE-002 | Contributor manual and docs pass | docs | `fd63602`, `acb3e9c` | 2026-10-04 |
| AE-003 | Backend search and booking: sandbox partners, Duffel, Ticketmaster, hotels merge, trains and stations, cars; web Explore, Bookings, Admin; Services Laundry, Food, Gaming | backend, web | `d873d46` updates | 2026-10-06 |
| AE-004 | Untrack Python egg-info build output | backend | `862da36` | 2026-10-06 |
| AE-005 | Services → Art (`/services/art`, backend `mode: "art"`, sandbox gallery) and Connect · 18+ (`/services/connect`) | web, backend | `[AE-025]` commit | 2026-10-28 |
| AE-006 | Business sector (SEC-06, §5.17) and the operating machine: 10 functions × 7 operations, 133 processes, KPIs, operating wheel | web | `[AE-025]` commit | 2026-10-28 |
| AE-007 | AI agent team: engineering and business agents, skills, charter, memory, `agents/check.mjs` (ADR 0010) | agents | `[AE-025]` commit | 2026-10-28 |
| AE-021 | Business overdue triage (`/business/triage`, ADR 0011) and the `ops-triage` skill | web, agents | `[AE-025]` commit | 2026-10-28 |
| AE-022 | Personal / Business view across every sector; Command Center as the hub (Oculus, `lib/sectors.ts` shared by the nav) | web | `[AE-025]` commit | 2026-10-28 |
| AE-024 | KPIs measured and a KPI dashboard (`/business/kpis`, ADR 0015): 337 KPIs defined, 18 live from records, the rest labelled sample; operations get six headline KPIs | web | `[AE-025]` commit | 2026-10-28 |
| AE-023 | SHELBY, voice morning assistant: Next 3, Today, a check per branch; on-device speech, one natural female voice, push-to-talk commands | web | `[AE-025]` commit | 2026-10-28 |
| AE-008 | PMO: this folder, the `pflay-pmo` agent and the per-implementation rule | pmo | `[AE-025]` commit | 2026-10-28 |
| AE-025 | Rename the product from Aether to PFLAY everywhere (apps, iOS project and bundle ids, backend package, agents, skills, docs) | web, ios, backend, agents, docs | `[AE-025]` commit | 2026-10-28 |
| AE-026 | Emergency line: Italy's local number set to 118 (ambulance · medical emergency) instead of 112 | web | `[AE-026]` commit | 2026-10-28 |
| AE-015 | CI on GitHub Actions: web lint, typecheck, `check:ops`, `check:wheel`, `agents/check.mjs`, build; backend tests and OpenAPI / web-types drift check | infra | `[AE-015]` commit | 2026-10-28 |
| AE-027 | Development sector (`/development`, SEC-07; Profile now 08): the trading bot's development dashboard ported — Funnel, DevOps players, Agents at work, Project board, Status log, Agent memory, Budget and a status bar, read live from git, `PMO/`, the agent team and Claude Code's records (ADR 0017) | web, docs | `[AE-027]` commit | 2026-11-16 |
| AE-028 | Docs drift fixes: repo `abstractumx/masterpolo`, CONTRIBUTING clone path, `routeGlobe()` in `lib/routeglobe.ts`, build-output claims, data model caught up with the code, stale "Last reviewed" dates | docs | `[AE-028]` commit | 2026-11-19 |
| AE-030 | Time cost priced through `pricing`: the cost dashboard's time line used the editable Profile rates and kept ticking after archive; free-time cards read `rates` too | web | `[AE-030]` commit | 2026-11-19 |
| AE-033 | Explore search dates slide forward once past (`lib/searchDates.ts`): flights, hotels, trains, cars, events and Art no longer search the sample trip's past dates, which live partners reject | web | `[AE-033]` commit | 2026-12-04 |
| AE-009 | FastAPI trip domains: trips, live_status, incidents, costs (ADR 0018: followed segments' identifiers only, deleted 12 h after arrival; incidents and costs store nothing), 16 routes, 76 tests, contract in `shared/` | backend | `[AE-009] [AE-032]` commit | 2026-12-07 |
| AE-032 | Backend moved to `src/backend/` (ADR 0019): imports, venv, `make openapi`, CI, docs, agents and the dev board follow; `.env.example` lists every partner key | backend, infra, docs | `[AE-009] [AE-032]` commit | 2026-12-07 |
| AE-029 | Value chain screen (`/business/value-chain`, SEC-06.14): the business model and the cases moving through the chain; the Business Journey's case entries link there (they 404'd before) | web | `[AE-029]` commit | 2026-12-07 |
| AE-037 | Public repo `abstractumx/pflay` on `master`: CI runs on `master`, docs and the dev board's push label follow the owner's rename; ODbL notice for the station directory (`src/backend/app/data/NOTICE.md`) | infra, docs, web, backend | `[AE-037]` commit | 2026-12-07 |

Last reviewed: 2026-12-07
