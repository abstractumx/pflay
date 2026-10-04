# Architecture

Aether is Apple-native and private by design: the user's personal travel record lives in their own iCloud, and Aether's backend handles only what must be shared or live. Clients sign in with Apple, read and write the timeline through CloudKit, and call the backend for status feeds, search, booking, the Stay Channel relay and push.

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

  subgraph Backend["Aether backend (FastAPI)"]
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

The arrow that matters: **clients write the timeline to CloudKit, not to the backend.** The backend sees trip identifiers and live data, never the timeline itself (spec §9, [ADR 0002](../adr/0002-icloud-data-residency.md)).

## Where data lives

| Data | Store | Why |
| --- | --- | --- |
| Journey Timeline nodes, branches | CloudKit private DB | Personal record; syncs across the user's devices |
| Documents (passport, visas, insurance) | CloudKit private DB, end-to-end encrypted | Sensitive; Aether never needs it server-side |
| Notes, encounters, events, expenses, pack inventory, declared sections | CloudKit private DB | Personal |
| Photos and videos attached to nodes | CloudKit private DB (`CKAsset`) | Personal; today in-memory object URLs only, nothing uploaded |
| Live flight, rail, weather, bag status | Backend (Postgres + Redis cache) | Polled from providers, shared across users on the same flight |
| Search results, booking orders, holds, payments | Backend | Supplier integrations and payment must run server-side |
| Stay Channel messages | Backend relay | Two parties (guest and property); end-to-end encrypted between Aether apps |
| Push tokens, alert throttling | Backend | Needed to send APNs and Live Activity updates |

If iCloud is off, the timeline stays on the device with a banner saying nothing syncs (§9).

## Clients

Both clients have the same five tabs over one shared trip object: Explore, Trips (Command Center), Wallet, Insights, Profile. The web sidebar orders them Explore, Trips, Insights, Profile, Wallet, and gives Trips a second nav column split into Live and Dossier. Trips opens by default when a trip is within 24 hours or under way (§3).

| | Web (`apps/web`) | iOS (`apps/ios`) |
| --- | --- | --- |
| UI | Next.js 16 App Router, React 19, Tailwind v4 | SwiftUI, iOS 18+ |
| State | `TripProvider` in `src/lib/store.tsx`, in memory | Views read `SampleData` directly |
| Persistence today | None (reload resets) | None |
| Persistence target | CloudKit JS for the timeline, REST for live data | CloudKit + offline cache in `Core/Persistence` |
| Live behavior today | Simulated in the store (one gate change B38 → B42, raised as an alert in the ticker) | Simulated in views (`simulateGateChange()`) |
| Times and ETAs | One module, `src/lib/schedule.ts`; walk and drive times are sample Apple Maps estimates (live ETAs need MapKit JS) | `SampleData`, relative to launch (target: `MKDirections`) |

The web app is ahead: it has the shared store, the git-tree Journey Timeline with manual nodes and deletion, Events (§5.16), pack inventory, archive, declared sections, phase rail, connections and free time, the alert ticker, the emergency line and Insights computed from trip history. iOS has the earlier screen set. See [status-and-roadmap.md](status-and-roadmap.md).

## Backend

Python / FastAPI with Postgres and Redis, run locally through Docker ([ADR 0003](../adr/0003-backend-stack.md)). The folder skeleton exists; there is no code yet.

```
backend/app/
├── api/v1/         HTTP routes
├── core/           settings, auth/security, logging
├── db/             SQLAlchemy base and sessions
├── domains/        one package per domain: models, schemas, service, repository
├── integrations/   one client per provider type, behind an internal interface
├── ml/             delay probability, price forecast, recommendations
└── workers/        status polling, email parsing, alerts, debrief generation
```

| Domain | Responsibility | First needed |
| --- | --- | --- |
| `auth` | Sign in with Apple token validation, sessions | MVP |
| `trips` | Trip and segment identifiers used to subscribe to live feeds | MVP |
| `live_status` | Flight, rail, weather, bag and ground status | MVP |
| `incidents` | Detection from feeds, EU261 entitlement | MVP |
| `costs` | Receipt parsing, currency conversion | MVP |
| `notifications` | Push, Live Activity updates, throttling (§6 rules) | MVP |
| `search` | Multi-modal search, true price, smart alternatives | V1 |
| `booking` | Orchestration across suppliers, payments, holds | V1 |
| `stay_channel` | Guest ↔ property relay, routing, escalation | V1 |
| `wallet` | Pass generation and updates | V1 |
| `debrief`, `insights`, `atlas` | Post-trip report, analytics, Travel Atlas | V1 |

**Open conflict.** Several domain READMEs (`trips`, `costs`, `wallet`, `debrief`, `atlas`, `insights`) predate the iCloud decision and describe storing personal records server-side. Under ADR 0002 these domains must either work on data the client sends for one request and discard it, or move to the client. Resolve this per domain before writing its models.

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

  W->>P: poll segment status
  P-->>W: gate B38 → B42
  W->>R: store new status, diff vs previous
  W->>N: emit "gate change" event
  N->>A: push + Live Activity update (.warning haptic)
  A->>C: write incident node to the Journey Timeline
```

The client, not the server, writes the timeline node, so personal history stays in iCloud.

## Decisions

| ADR | Decision |
| --- | --- |
| [0001](../adr/0001-apple-native-web-first.md) | Apple-only native client; build the web app first, then iOS |
| [0002](../adr/0002-icloud-data-residency.md) | Personal data in the user's CloudKit private DB; Sign in with Apple only |
| [0003](../adr/0003-backend-stack.md) | Backend in Python / FastAPI with Postgres and Redis |
| [0004](../adr/0004-journey-timeline-single-record.md) | The Journey Timeline is the single record every screen derives from |

Last reviewed: 2026-10-04
