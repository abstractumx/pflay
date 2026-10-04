# Data model

Every screen in Aether reads from one record, the Journey Timeline, and writes events back to it. The cost dashboard, incident log, phase rail, Command Center cost card and action queue and archive report are all derived from timeline nodes. Nothing a screen shows is stored separately (spec §3, §5.12, [ADR 0004](../adr/0004-journey-timeline-single-record.md)).

## The Journey Timeline

A trip is drawn like a git history:

- **Trunk** (`lane: 0`): the booked segments in planned order.
- **Branch** (`lane: 1`): opens when reality leaves the plan (delay past threshold, cancellation, rebooking, diversion) or by hand. Named after its cause.
- **Fork / merge**: the node where a branch leaves (`fork: true`) and the node where it rejoins (`merge: true`). If the plan itself changes, the branch becomes the new trunk and the abandoned path stays visible in grey.
- **Node**: one event with a time, place, cost, source and links to Apple data.

```mermaid
gitGraph
  commit id: "Pack sealed"
  commit id: "Left home"
  commit id: "Shuttle LIN→MXP"
  branch shuttle-delay
  commit id: "Delayed 40 min"
  commit id: "Meal €18"
  checkout main
  merge shuttle-delay id: "At MXP, +€47"
  commit id: "Fast-track €12"
  commit id: "Gate B38→B42"
  commit id: "Board AZ 610"
```

### `JourneyNode` (web: `apps/web/src/lib/journey.ts`)

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | Stable id. Deep link: `/trips/journey#node=<id>` |
| `time`, `utc` | string | Local time and UTC (`"08:52"`, `"06:52Z"`) |
| `type` | `transit` · `stay` · `incident` · `encounter` · `expense` · `note` · `milestone` · `event` | Node kind (§5.12 table; `event` is §5.16) |
| `title`, `detail` | string | One-line title and detail |
| `place`, `coords` | string | Place name and coordinates |
| `phase` | `PhaseId` | Which phase on the rail it belongs to (`plan` … `close`). Each phase has a color in `phaseColor`; branches stay `--watch` yellow |
| `lane` | `0` \| `1` | Trunk or branch |
| `branch`, `fork`, `merge` | string, bool, bool | Branch id and the curve flags |
| `state` | `done` \| `upcoming` | Solid or dashed on the graph |
| `amount`, `category` | number (EUR), `CostCategory` | **Actual spend.** Feeds the cost dashboard |
| `cost` | number (EUR) | **Delta against the plan.** Feeds branch totals and debrief |
| `waitMin`, `rateOverride` | number | Time lost and an optional hourly rate for time-cost |
| `source` | string | Where the event came from ("Cirium", "Apple Pay", "You") |
| `origin` | string | The page that wrote it (`"/trips/stay"`), when not from the sample plan |
| `manual` | bool | Added by the traveller (Now line form or Events). Only manual nodes can be deleted |
| `deleted` | `{ at, reason }` | Set by `deleteNode`. The node stays as a struck-through trace and leaves every total |
| `attachments` | `Attachment[]` | Photos and videos (`id`, `kind`, `name`, `url`, `size`). In-memory object URLs today; nothing is uploaded |
| `event` | `EventInfo` | Present on `event` nodes (see below) |
| `parentEvent` | string | On encounter nodes written by an event: the event's id |
| `links` | `AppleLink[]` | Wallet, Calendar, Contacts, Photos, Maps, Weather, Reminders, Apple Pay |
| `media`, `person` | object | Voice/photo attachment; encounter details |
| `pending` | bool | Created offline, not yet in iCloud |

### `EventInfo` (§5.16)

An event records what the traveller did between phases. It is an ordinary node with `type: "event"` and `manual: true`, written by `/trips/events` with `origin: "/trips/events"`.

| Field | Meaning |
| --- | --- |
| `kind`, `custom` | Social meeting, Cinema, Sport, Relax, Gym, Club, Restaurant, Museum, Show, Tour, or Custom with its own name |
| `start`, `end` | Local `HH:MM`. Events record what already happened, so `start` cannot be later than now |
| `people` | Names; each also becomes an encounter node with `parentEvent` set |
| `payer`, `payerName` | `You` or `Partner`. The node gets `amount` and `category` only when `payer === "You"` |
| `recorded` | Amount on the bill, whoever paid |
| `planned` | Planned or extra. Extra spend you paid also sets `cost` (delta against the plan) |
| `gapId` | The free-time gap the event used. Its minutes are taken out of the live airside wait in `ledger()` |
| `receipt` | A photo is marked as the receipt. A paid event with no receipt is an "open receipt" in the archive |

If the event replaced a planned block it sits on `lane: 1` (a short branch); otherwise on the trunk. Deleting an event also marks its encounter nodes deleted.

`amount` and `cost` are separate on purpose: a €18 meal during a delay is both €18 of spend and +€18 against the plan, but a planned €22 shuttle is spend with no delta.

## The store (web)

`apps/web/src/lib/store.tsx` holds one trip in memory through `TripProvider`, mounted in `AppShell`. Read it with `useTrip()`.

| Member | What |
| --- | --- |
| `nodes` | The timeline. The root pack node's detail reflects declared-section review state |
| `addNode(n)` | Inserts an event in time order, before the first upcoming node, stamped with the trip clock (or at `n.at`). Returns its id. Always pass `origin` |
| `updateNode(id, patch)` | Edits a node in place |
| `deleteNode(id, reason)` | Only for `manual` nodes: sets `deleted: { at, reason }`; an event's people are retired with it. Other nodes are refused |
| `clockNow()` | The trip clock (`HH:MM`), sample time plus minutes since mount |
| `gate` | The simulated live gate change (B38 → B42, five seconds after mount, once) |
| `alerts`, `clearAlert(id)` | Live alerts shown by `AlertTicker` (`id`, `text`, `href`, `level` watch/critical, `expiresAt`). Retire on dismiss, "On timeline" or at `expiresAt` (2 minutes for the gate change) |
| `currentPhase` | The phase the trip is in (`preflight` in the demo) |
| `decl`, `setDecl` | Declared sections review state (Medical, Kids, Pets, Weapons) |
| `archived`, `frozen`, `freeze` | Archive close-out; totals frozen at archive |
| `rates`, `tripType` | Value of time as edited in Profile: Work €60/h, Leisure €25/h, Night €80/h (§5.9) |
| `pricing` | The rates that price this trip: `rates`/`tripType` while live, the frozen ones once archived. Screens read prices from here, never from `rates` |
| `mountedAt` | When the store mounted; drives the live airside wait |

Derived helpers in the same file: `tripTotals` (spent, delta, variance vs estimate, incidents), `ledger` (time cost and cash), `rateFor`, `timeCost`, `isCash`, `liveWait`, `eventMinutes`, `eventMinutesInGap`.

Rules the helpers enforce:

- **Deleted nodes count nowhere.** `tripTotals`, `ledger`, `isCash`, the cost dashboard and the incident log all skip `deleted` nodes.
- **Time cost is never cash.** `ledger()` prices `waitMin` on done nodes plus the live airside wait at the trip-type rate (night rate 22:00–07:00). Cash is in-trip `amount`s, excluding Flight and Hotel. The two are shown side by side, never added into one charge.
- **Time inside an event is not time cost.** Minutes of events linked to a gap are subtracted from the live airside wait.
- **Event cash is yours only if you paid.**

State resets on a full reload; client-side navigation keeps it. This is a placeholder for CloudKit (see [architecture.md](architecture.md)).

## Supporting modules

| Module | Spec | Holds |
| --- | --- | --- |
| `src/lib/schedule.ts` | §5.14, §5.15 | The single source of times: committed points (boarding, departure, block, pickup…) and everything derived from them (landing in local time across time zones, minutes to boarding, airside wait, landing → pickup, kerb time, pickup buffer, hotel ETA, gate walks). `appleMaps(to, mode, from)` builds Apple Maps direction links. Pages import times from here, never type them |
| `src/lib/phases.ts` | §5.14 | The phase rail: Plan, Pack, Pre-flight, Flight, Arrival, On trip, Pre-return, Return, Close; each with checks and a single blocker |
| `src/lib/gaps.ts` | §5.15 | Gaps between committed points. `buffer = minutes left − minimum − walk`; status is `missed` below 0, `tight` below 45, else `safe`. Tight or missed gaps feed the Flight phase through `flightGapAlert`. The gap card lists events that used the gap |
| `src/lib/pack.ts` | §5.13 | Bags, items, high-value serials, return status (Present, Missing, Damaged, Left behind) |
| `src/lib/declarations.ts` | §5.13 | Medical, Kids, Pets, Weapons declarations. Store only |
| `src/lib/emergency.ts` | §5.14 | Local emergency number and partner lines |
| `src/lib/history.ts` | §5.8, §5.13 | Archived trips as frozen close-out records: spend by bucket, waits by cause, rates at archive, rewards, claims, pack exceptions, carbon by mode. The archive list in `pack.ts` is derived from it |
| `src/lib/insights.ts` | §5.8 | Insights figures computed from `history` plus the live trip (`liveRecord`, built from timeline nodes and the ledger): scope filter, money, time, recovery, efficiency inputs, patterns, carbon |
| `src/lib/profile.ts` | §5.9 | Profile sample data: account and devices, documents (status only), loyalty, companions, Apple permissions and what each feeds |
| `src/lib/data.ts` | various | Remaining sample data: live cards, expenses, Stay Channel, Atlas, fares |

## iOS

`apps/ios/Aether/Core/Models/Models.swift` and `SampleData.swift` hold the iOS model. It predates the Journey Timeline model above; aligning the two (and generating both from the OpenAPI contract where the data crosses the network) is part of the next phase.

## Moving to CloudKit

Target mapping, to confirm when the sync layer is built:

| Concept | CloudKit record type | Notes |
| --- | --- | --- |
| Trip | `Trip` | Name, dates, estimate, archived flag |
| Node | `JourneyNode` | Reference to `Trip`; one record per node, events included (`event` as nested fields); attachments as `CKAsset` |
| Branch | `Branch` | Reference to `Trip`; cause, status, totals |
| Pack inventory | `Bag`, `PackItem` | Reference to `Trip` |
| Declarations | `Declaration` | One per section per trip; never shared unless the user attaches it |
| Documents | `Document` | Encrypted fields; Wallet vault |

Last reviewed: 2026-10-04
