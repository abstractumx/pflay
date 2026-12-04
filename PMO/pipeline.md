# Pipeline

The delivery board. One row per work item; the `pflay-pmo-update` skill moves rows and keeps the summary current.
Stages and ids: [README.md](README.md). Detail of what is built:
[status-and-roadmap.md](../docs/developers/status-and-roadmap.md).

## Summary

As of 2026-12-04: 19 Done · 3 Review · 1 In progress · 4 Next · 6 Backlog · 0 Blocked.

Attention: AE-032 (backend now in `src/backend/`) is built and verified but not committed: the moved folder carries
AE-009's uncommitted files, so the two can only be committed together, on the owner's word. AE-009 waits for the owner to accept ADR 0018 (followed flight and train identifiers kept server-side until
they end) before it is committed. 7 commits on `main` wait for the owner's push (CI has never run on GitHub); commit `0bf9f6a`
"documentations update" carries no item id (it also brought the value-chain model whose screen is AE-029). The
Development sector (`/development`) shows all of this live.

## In progress

| Id | Item | Area | Owner | Since | Last update |
| --- | --- | --- | --- | --- | --- |
| AE-014 | iOS parity with the web app (Journey git tree, Events, Pack, Archive, Services, Business…) | ios | `pflay-ios` | 2026-11-19 | 2026-11-19 — slice 1 in work: shared trip store and git-tree Journey Timeline on the web model |

## Review

| Id | Item | Area | Owner | Since | Last update |
| --- | --- | --- | --- | --- | --- |
| AE-009 | FastAPI skeleton: trips, live_status, incidents, costs domains on Postgres + Redis, OpenAPI in `shared/` (search and booking already run) | backend | `pflay-backend` | 2026-10-06 | 2026-11-19 — built: ADR 0018, 4 domains, 16 routes, 75 tests pass; `pflay-reviewer` running; commit waits for the owner's call on ADR 0018 |
| AE-029 | Value chain screen (`/business/value-chain`): the business model and the cases moving through the chain; the seeded case entries on the Business Journey link there and 404 today | web | `pflay-web` | 2026-11-19 | 2026-11-19 — built, lint / typecheck / build / `check:ops` / `check:wheel` pass; `pflay-reviewer` running |
| AE-032 | Backend moved to `src/backend/` (owner's layout, ADR 0019): imports back to `app.…`, venv rebuilt, `make openapi` path, CI, docs, agents and the dev board follow; `.env.example` lists every partner key | backend, infra, docs | owner + Claude | 2026-12-04 | 2026-12-04 — built: 75 tests pass, contract unchanged, Explore fills; not committed (mixed with AE-009's uncommitted files) |

## Next (agreed order)

| Id | Item | Area | Owner | Depends on |
| --- | --- | --- | --- | --- |
| AE-010 | Wire the web app to the API and CloudKit JS | web | `pflay-web` | AE-009, AE-016 |
| AE-011 | Wire the iOS app to the API, with an offline cache | ios | `pflay-ios` | AE-010 |
| AE-012 | Email trip import | backend | `pflay-backend` | AE-009 |
| AE-013 | Real flight and weather providers | backend | `pflay-backend` | the owner's provider account and key |

## Backlog

| Id | Item | Area | Notes |
| --- | --- | --- | --- |
| AE-016 | Sign in with Apple, one sign-in for CloudKit JS and the backend | web, backend | open question in the roadmap |
| AE-017 | Host-web inbox for the Stay Channel | host-web | stack not chosen |
| AE-018 | Signed partners for hotels, trains, cars (live results and fees) | backend | needs agreements and keys |
| AE-019 | Company-data ADR and an API so business agents write to the Business Journey | business, backend | needs an ADR first |
| AE-031 | Business pages overflow on phones: at 500 px every `/business/*` page lays out ~587 px wide (shell or SubNav strip) and scrolls sideways | web | found while building AE-029 |
| AE-020 | Booking data protection before real partners (ADR 0006: encryption at rest, access logs, retention, deletion) | backend | blocks going live |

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

Last reviewed: 2026-11-19
