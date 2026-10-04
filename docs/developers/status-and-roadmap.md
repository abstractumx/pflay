# Status and roadmap

As of 2026-10-04: both clients demonstrate the product on sample data, the web app is the most complete, and the backend has a folder skeleton but no code. The project is a git repository, published as the private GitHub repo `abstractumx/aether`. Next step: the FastAPI backend skeleton.

## What is built

### Web app (`apps/web`)

| Route | Screen | Spec |
| --- | --- | --- |
| `/trips` | Command Center, top to bottom: countdown and next-action target, live status cards, action queue (`components/ActionQueue.tsx`: open to-dos from the trip's gaps and unreviewed declared sections, most urgent first), phase rail, connections and free time. The simulated telemetry feed and the static vitals strip were removed. | §5.1, §5.14, §5.15 |
| `/trips/journey` | Journey Timeline, git-tree view with branches, filters, deep links. Manual nodes from the Now line form (photo/video attachments, in memory only); only manual nodes can be deleted, with a reason, and stay as a struck-through trace outside every total | §5.12 |
| `/trips/cost` | Cost dashboard, derived from timeline nodes; receipt scan simulated | §5.6 |
| `/trips/incidents` | Incident log, derived from incident nodes | §5.7 |
| `/trips/stay` | Stay Channel: thread, request cards, pinned essentials; staff reply simulated | §5.11 |
| `/trips/events` | Events: what the traveller did between phases (social meeting, cinema, sport, restaurant, show, tour, Custom…). Each is an `event` node; its people become encounter nodes, its cash counts only when you paid, and minutes inside a linked free-time gap leave the time cost. Delete with a reason retires the event and its people. Also reachable from the Events mode in Explore | §5.16 |
| `/trips/pack` | Pack inventory and declared sections (Medical, Kids, Pets, Weapons) | §5.13 |
| `/trips/archive` | Three-step close-out: bag check, rewards check, report (includes Events: count, Activities total, people, open receipts) | §5.13, §5.16 |
| `/trips/emergency` | Emergency line: local number, partner lines (never dials in the demo) | §5.14 |
| `/explore` | Search field, price calendar, results; modes All, Flights, Hotels, Trains, Cars, Events (Events lists this trip's events and opens `/trips/events`; Aether does not sell tickets) | §5.2, §5.3, §5.16 |
| `/insights`, `/insights/atlas` | Insights computed from trip history plus the live trip, with scope filters (year, trip, work/leisure, archived only): money split, cash vs time cost, estimate vs actual per trip, delay cost by cause, buffer used vs idle, claims and rewards, efficiency with its four inputs, repeat patterns, carbon by mode. Travel Atlas | §5.8, §5.10, §5.12, §5.13 |
| `/profile` | Profile sections 01–07, value of time | §5.9 |
| `/wallet` | Documents and passes | §2 |

Web sector order (sidebar and tab bar): Explore, Trips, Insights, Profile, Wallet.

Trips has a second nav column (`components/SubNav.tsx`, `lg+`; a tab strip above the page below that) split into **Live** (Command Center, Incidents, Stay channel, Emergency) and **Dossier** (Journey timeline, Cost, Events, Pack, Archive), each row with a live detail from the store. It replaces the Mission list that used to close the Command Center. iOS still reaches these screens through links on `CommandCenterView`.

Shared: one in-memory trip store; every page writes events to the timeline. One live event is simulated (gate change); it raises an alert in the scrolling ticker on top of `/trips`, which clears when acknowledged (dismiss or "On timeline") or after 2 minutes. Every committed time and ETA comes from `src/lib/schedule.ts`; walk and drive times are labelled sample Apple Maps estimates, and Navigate / free-time actions open Apple Maps directions links.

### iOS app (`apps/ios`)

Five tabs with Command Center, Timeline (linear, pre-§5.12), Cost, Incidents, Stay Channel, Explore, Wallet, Insights, Atlas and Profile. `Features/Booking` and `Features/Debrief` are README placeholders. Not yet ported from web: shared store, git-tree Journey Timeline with manual nodes and deletion, Events, pack and archive, declared sections, phase rail, connections and free time, alert ticker, emergency line, Insights computed from trip history.

### Not built

Backend, API contract, host-web inbox, infra, CI, tests, persistence, real data providers.

## Roadmap

Engineering order agreed with the founder, mapped to the spec's product phases (§2).

```mermaid
flowchart LR
  A[git init ✓] --> B[FastAPI skeleton\ntrips, live_status,\nincidents, costs\nPostgres + Redis in Docker\nOpenAPI in shared/]
  B --> C[Wire web app to API\n+ CloudKit JS]
  C --> D[Wire iOS to API\n+ offline cache]
  D --> E[Email trip import]
  E --> F[Real flight and\nweather providers]
  F --> MVP{{MVP gate:\n40% open Aether\non travel day}}
```

| Product phase | Window | Scope | Exit goal |
| --- | --- | --- | --- |
| **MVP** (iPhone) | months 0–6 | Email/PDF import, Command Center with live flight cards, gate alerts, weather impact, Journey Timeline, incident log, manual expenses and receipt scan, live cost counter, encrypted document vault, offline-first, Live Activities, phase rail, emergency line, connections | 40% of users open Aether on travel day |
| **V1** | months 6–12 | Flight and hotel search and booking (Apple Pay, 3 steps), true price, smart alternatives, budget vs actual, debrief, Stay Channel + Host app, pack inventory and archive, Events, Travel Atlas, Watch | 15% of tracked trips include an Aether booking |
| **V2** | months 12–24 | Trains, cars, experiences; ground transport; delay probability model; HealthKit metrics; Mac, visionOS, CarPlay; expense export and team trips | — |

## Open technical questions

| Question | Context | Blocks |
| --- | --- | --- |
| Which backend domains may persist what, under the iCloud rule? | Domain READMEs predate ADR 0002 | Backend models |
| Flight data provider and account | Needs the founder's account and API key | Real live status |
| Host-web stack | Property inbox for Stay Channel | V1 Stay Channel |
| How the web app authenticates to both CloudKit JS and the backend | One Sign in with Apple, two consumers | Web wiring |
| Align iOS models with the web Journey Timeline model | iOS uses the earlier linear model | iOS wiring |
| Per-country emergency number table | Some countries split police, ambulance, fire (§5.14) | Emergency line |
| FinanceKit availability for in-trip spend | Region-limited, needs Apple approval (§9) | Automatic expense capture |
| CarPlay app category | Must fit an approved Apple category (§9) | V2 CarPlay |
| Efficiency score formula | Web uses 100 × average of on-time rate, variance within ±10%, pack closed clean, rewards reconciled; the spec (§5.8) names the score but not its inputs | Spec §5.8 wording |
| Live walk and drive ETAs | Web shows sample Maps estimates; real ETAs need MapKit JS (Apple Developer token) on web or `MKDirections` on iOS | Live gate and pickup ETAs |
| Attachment storage | Photos and videos on manual and event nodes are in-memory object URLs; nothing is uploaded | CloudKit wiring (`CKAsset`) |
| Test runner for web and test targets for iOS | None set up | CI |

Last reviewed: 2026-10-04
