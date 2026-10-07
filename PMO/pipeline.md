# Pipeline

The delivery board. One row per work item; the `aether-pmo-update` skill moves rows and keeps the summary current.
Stages and ids: [README.md](README.md). Detail of what is built:
[status-and-roadmap.md](../docs/developers/status-and-roadmap.md).

## Summary

As of 2026-10-08: 4 Done · 6 Review · 1 In progress · 5 Next · 6 Backlog · 0 Blocked.

Attention: the Review items (Services Art and Connect, the Business sector and machine, overdue triage, the agent team, the PMO, the
Personal / Business view) are
in the working tree but not committed since `862da36`; they wait for the owner's go-ahead to commit.

## In progress

| Id | Item | Area | Owner | Since | Last update |
| --- | --- | --- | --- | --- | --- |
| AE-009 | FastAPI skeleton: trips, live_status, incidents, costs domains on Postgres + Redis, OpenAPI in `shared/` (search and booking already run) | backend | `aether-backend` | 2026-10-06 | 2026-10-08 — booking slice done (AE-003); the four trip domains are README placeholders |

## Review

| Id | Item | Area | Owner | Since | Last update |
| --- | --- | --- | --- | --- | --- |
| AE-005 | Services → Art (`/services/art`, backend `mode: "art"`, sandbox gallery) and Connect · 18+ (`/services/connect`) | web, backend | `aether-web`, `aether-backend` | 2026-10-06 | 2026-10-08 — built and documented, not committed |
| AE-006 | Business sector (SEC-06, §5.17) and the operating machine: 10 functions × 7 operations, 133 processes, KPIs, operating wheel | web | `aether-web` | 2026-10-07 | 2026-10-08 — built, `check:ops` in place, not committed |
| AE-007 | AI agent team: engineering and business agents, skills, charter, memory, `agents/check.mjs` (ADR 0010) | agents | `aether-docs` | 2026-10-07 | 2026-10-08 — built, not committed |
| AE-021 | Business overdue triage (`/business/triage`, ADR 0011) and the `ops-triage` skill | web, agents | `aether-web`, `biz-coordinator` | 2026-10-08 | 2026-10-08 — built, not committed |
| AE-022 | Personal / Business view across every sector; Command Center as the hub (Oculus, `lib/sectors.ts` shared by the nav) | web | `aether-web` | 2026-10-08 | 2026-10-08 — built, lint / tsc / build / check:ops / check:wheel pass, not committed |
| AE-008 | PMO: this folder, the `aether-pmo` agent and the per-implementation rule | pmo | `aether-pmo` | 2026-10-08 | 2026-10-08 — created, not committed |

## Next (agreed order)

| Id | Item | Area | Owner | Depends on |
| --- | --- | --- | --- | --- |
| AE-010 | Wire the web app to the API and CloudKit JS | web | `aether-web` | AE-009, AE-016 |
| AE-011 | Wire the iOS app to the API, with an offline cache | ios | `aether-ios` | AE-010 |
| AE-012 | Email trip import | backend | `aether-backend` | AE-009 |
| AE-013 | Real flight and weather providers | backend | `aether-backend` | the owner's provider account and key |
| AE-014 | iOS parity with the web app (Journey git tree, Events, Pack, Archive, Services, Business…) | ios | `aether-ios` | — |

## Backlog

| Id | Item | Area | Notes |
| --- | --- | --- | --- |
| AE-015 | CI (lint, type check, build, backend tests, `check:ops`, `agents/check.mjs`) | infra | not built |
| AE-016 | Sign in with Apple, one sign-in for CloudKit JS and the backend | web, backend | open question in the roadmap |
| AE-017 | Host-web inbox for the Stay Channel | host-web | stack not chosen |
| AE-018 | Signed partners for hotels, trains, cars (live results and fees) | backend | needs agreements and keys |
| AE-019 | Company-data ADR and an API so business agents write to the Business Journey | business, backend | needs an ADR first |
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

Last reviewed: 2026-10-08
