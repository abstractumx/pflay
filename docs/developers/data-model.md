# Data model

Every screen in PFLAY reads from one record, the Journey Timeline, and writes events back to it. The cost dashboard, incident log, phase rail, Command Center cost card, action queue and archive report are all derived from timeline nodes. Nothing a screen shows is stored separately (spec §3, §5.12, [ADR 0004](../adr/0004-journey-timeline-single-record.md)).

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
  commit id: "Gate B38→B42 (status)"
  commit id: "Board AZ 610"
```

### `JourneyNode` (web: `apps/web/src/lib/journey.ts`)

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | Stable id. Deep link: `/trips/journey#node=<id>` |
| `time`, `utc` | string | Local time and UTC (`"08:52"`, `"06:52Z"`) |
| `type` | `transit` · `stay` · `incident` · `encounter` · `expense` · `note` · `milestone` · `event` · `status` | Node kind (§5.12 table; `event` is §5.16; `status` is a status change that is not an incident, see below) |
| `title`, `detail` | string | One-line title and detail |
| `place`, `coords` | string | Place name and coordinates |
| `weather` | string | Optional weather at the node |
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
| `incident` | `IncidentInfo` | Present on `incident` nodes (see below) |
| `statusOf` | string | On `status` nodes: the node whose status changed (e.g. `n12`, the flight). The Journey shows these under that node as "Status history · not incidents" |
| `train` | `TrainInfo` | On a booked train's trunk node, written by `RailWatch` (see [Offers and bookings](#offers-and-bookings-backend)) |
| `companyPaid`, `chargeTo` | bool, string | Business trip only: `false` = personal spend; `chargeTo` = the branch whose budget the expense is charged to (see Business helpers below) |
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

### `IncidentInfo` (§5.7)

An incident is something that changed cost, time, inventory or safety. Defined in `journey.ts` with its helpers.

| Field | Values | Meaning |
| --- | --- | --- |
| `kind` | Delay, Cancellation, Missed connection, Bag, Medical, Theft, Refusal at security, Other (`incidentKinds`) | What happened |
| `severity` | Low, Medium, High, Critical | Defaults from kind and impact (`defaultSeverity`): Blocked is Critical; Medical, Theft, Refusal, Missed connection and Cancellation are High; Delay and Bag are High when Tight, else Medium; the rest Low |
| `payer` | Traveller, Airline, Insurer, Unknown | Who bears the cost |
| `impact` | Safe, Tight, Blocked | Effect on the next phase |
| `state` | Open, Needs document, Claim drafted, With insurer, Resolved (`incidentStates`) | Where the claim stands |
| `disposition` | Refunded, Claimed, Absorbed, False alarm (`dispositions`) | Required once Resolved |
| `pinned` | bool | Pinned to the Emergency line by the user |
| `packDiff` | bool | The pack diff is attached to the claim |

Build one with `incidentOf(kind, extra)`, which fills severity, payer `Unknown`, impact `Safe` and state `Open`. Rules:

- **A status change is not an incident.** A gate or platform change is written as a `status` node with `statusOf`, unless it hurt: `gateChangeQualifies(bufferMin, missedBag, cash)` promotes it to an incident when the buffer drops under 45 min, a bag was missed or money was spent. The simulated gate change in the store follows this rule.
- **Open incidents block a clean archive.** `isOpenIncident` (not deleted, not Resolved) feeds the action queue ("Resolve: …"), the Trips nav detail, the Insights banner and the archive button, which stays disabled until each one has a disposition.
- **Only safety incidents reach the Emergency line:** `isSafetyIncident` is true for Medical or Theft, or when the user pinned it.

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
| `archived`, `setArchived`, `frozen`, `freeze` | Archive close-out; totals frozen at archive |
| `rates`, `setRates`, `tripType`, `setTripType` | Value of time as edited in Profile: Work €60/h, Leisure €25/h, Night €80/h (§5.9) |
| `pricing` | The rates that price this trip: `rates`/`tripType` while live, the frozen ones once archived. Screens read prices from here, never from `rates` |
| `mountedAt` | When the store mounted; drives the live airside wait |
| `business`, `setBusiness` | The trip as a business trip: `{ branchId, costCenter, purpose, visitId? }` or `null`. Spend goes to that cost center's quarter budget. Change it through `useBusiness().tagTrip()` so the change is recorded |
| `walletHome`, `moveWalletItem(id, to)` | Wallet: the portfolio (`"personal"` or a branch id) a credential was moved to; unset = its home (`lib/wallet.ts`) |
| `lens`, `setLens` | The Personal / Business view the traveller chose (`"personal"` \| `"business"`; a business-tagged trip opens on Business, `tagTrip` moves it). Read it with `useLens()` (`lib/lens.tsx`), which also applies one-sided pages (Business sector = business; Gaming and Connect = personal). `addNode` marks spend added in the Personal view `companyPaid: false` |

Derived helpers in the same file: `tripTotals` (spent, delta, variance vs estimate, incidents), `ledger` (time cost and cash), `incidentTotals` (incident cash, time cost of their `waitMin` at the trip rate, minutes, open count; shown on the incident log, cost dashboard and archive), `rateFor`, `timeCost`, `isCash`, `liveWait`, `eventMinutes`, `eventMinutesInGap`.

Business helpers: `canBeCompany(node)` (not deleted, has an amount, not Gaming or Connect, events only when you paid), `isCompanySpend(node, business)` (also `companyPaid !== false`), `businessSpend(nodes, business)` (company list and total, personal total). A node's `companyPaid?: boolean` is `false` when the traveller marked it personal; `chargeTo?: string` (a branch id, set by moving it in Wallet) charges company spend to another branch than the trip's. `companySpendFor(nodes, business, costCenter)` is the trip spend charged to one cost center (by `chargedTo(node, business)`); every budget figure reads it. Wallet (`lib/wallet.ts`, ADR 0013): `portfolios` (Personal + one per branch, with currency and `sampleFx`), `WalletItem` (`kind` pass / document / loyalty / rate / card, `home` portfolio, `movable`, `expires`, `node`, `amount`), `walletItems(nodes, business, walletHome)` (passes derived from nodes by `isPassNode`, placed by `portfolioOfNode`; sample credentials placed by the trip store's `walletHome` moves), `portfolioMoney(id, …)` (budget, trip spend, to settle). Company cards carry no number.

Lens helpers (`lib/lens.tsx`): `spendSide(node, business)` (`"business"` for company spend, `"personal"` for any other amount, `null` for nodes without spend, which show in both views), `inLens(node, lens, business)`, `forcedLens(pathname)`. Sector config (`lib/sectors.ts`): every sector with its sub-sectors and a live `detail(trip, biz, lens, dev?)` (`dev` = the Development board payload, for SEC-07); items or sectors marked `lens` exist on one side only. `sectorsFor(lens)` / `sectorIn(sector, lens)` give the view's slice; the sidebar, `SubNav` and the Command Center's Oculus all read it.

Rules the helpers enforce:

- **Deleted nodes count nowhere.** `tripTotals`, `ledger`, `isCash`, the cost dashboard and the incident log all skip `deleted` nodes.
- **Time cost is never cash.** `ledger()` prices `waitMin` on done nodes plus the live airside wait at the trip-type rate (night rate 22:00–07:00). Cash is in-trip `amount`s, excluding Flight and Hotel. The two are shown side by side, never added into one charge.
- **Time inside an event is not time cost.** Minutes of events linked to a gap are subtracted from the live airside wait.
- **Event cash is yours only if you paid.**
- **Incident time is never billed.** `incidentTotals` shows cash and time side by side; their sum is labelled "awareness", and cash stays cash.

State resets on a full reload; client-side navigation keeps it. This is a placeholder for CloudKit (see [architecture.md](architecture.md)).

## Business (web)

`apps/web/src/lib/business.ts` is the sample company (Spec §5.17): `companyBranches` (city, IATA, time zone, `lonLat`, head, headcount, status, cost center), `sampleAssets`, `sampleContracts` (annual cost, renewal, notice days, status), `people`, `budgets` (plan and actual per cost center × quarter; the live quarter is to date) and `samplePlan` (`PlanItem`: quarter, kind Objective / Key result / Milestone / Operation / Visit / Meeting, status, progress, `parentId`, optional `travel` route). Fiscal year = calendar year; `asOf` is the trip day. Helpers: `quarterOf`, `quarterMonths`, `calendarEntries` (plan items + renewals + notice deadlines + asset services for a quarter), `budgetFor` (adds live trip spend in the current quarter), `exploreHref`, `noticeBy`, `seedLog`.

`lib/businessStore.tsx` (`BusinessProvider` inside `TripProvider`, read with `useBusiness()`) holds `plan`, `contracts`, `assets` and `log` in memory. `log` is the Business Journey: `OpEntry` (date, time, kind Plan / Contract / Asset / Budget / Travel / Team / Branch / Process (with the process fields below), title, detail, branch, amount, link, lane 0 trunk or 1 travel, fork / merge). Every mutation (`addItem`, `setItemStatus`, `setContractStatus`, `addAsset`, `tagTrip`, `setProcState`, `startRun`, `checkStep`, `finishRun`, `logDeviation`) and every Company / Personal toggle writes an entry through `record()`.

`lib/matrix.ts` is the operating matrix: `functions` (rows, with `tier` and headline `kpis`), `operations` (columns, `scope` Internal / External, six headline KPIs each); `measuredBy(kpi, fn?)` gives the processes whose KPIs include it and `processes` (the designed processes of `lib/ops/design/processes.ts`, client-safe `ProcessMeta`: `code`, function, operation, `scope`, `cadence`, `on` / `emits` / `raises`, purpose, inputs, outputs, owner role, SLA, metric, KPIs, controls, `central` = run by HQ for every branch, `rd` = only where R&D exists). Every function × operation cell has at least one process (163 today); `npm run check:ops` checks that, the full card, ≥ 2 KPIs and ≥ 4 steps per process, that every function and operation KPI is measured by a process, the event wiring (every process emits, every per-event process has an `on`, every event has a label, a sender and a receiver, or is in `externalEvents` / `outcomes` in `lib/ops/design/chain.ts`), an owner at every branch, a mode on every step (money and signature steps two-person, approvers named at every branch) and a definition for every KPI. Event flow (ADR 0012): `finishRun(runId, "done", note, raised)` fires the process's `emits` plus the picked `raises`, a deviation fires `deviation.logged`; `fire()` writes a `run-start` entry (`signal` = the event) for every listening process at HQ (central) or the same branch, skipping one already open there, N/A, outside the business model, or the sender. Everything about a process at a branch is read from the Business Journey: `opsView(log)` builds the latest `state` per branch × process, the last `run-done` date and the open runs; `stateAt(branch, process, view)` falls back to the sample deviations, then the default (HQ runs everything; central processes show HQ elsewhere; an opening or under-review branch is Partial). `runInfo()` gives last run, next due (from `cadenceDays`) and days overdue, with a deterministic sample last run before the journal has one; `seedRuns()` adds this quarter's sample runs to the log. `coverage()` scores a branch or cell (running or HQ = 1, partial = ½, N/A excluded); `overdueAll()`, `gapsAll()`, `ownerAt()`.

KPIs (`lib/kpis.ts`, ADR 0015): `kpiCatalog` holds one `KpiDef` per distinct KPI named on a function, operation or process (key = `kpiName()`, `slug` for `#kpi=`): `unit` (pct, days, hours, min, eur, count, ratio, score, months, turns, tco2), `better` (up / down), `target`, `span` (the band: within half a span = near), `sum` (branches add up; branch target = group target × headcount share) or `group` (group-only), `source` (live / sample), `how`, and the functions, operations and processes it belongs to. `readKpi(def, ctx, branch | null)` returns `{ value, target, status, series, source }`: live KPIs read the stores (`KpiCtx` = plan, contracts, assets, log, ops, trip business) and may give a quarterly series; sample KPIs give 12 deterministic monthly points per branch, aggregated for the group (sum or headcount-weighted mean). `formatKpi()`, `targetText()`, `statusOf()`.

`OpEntry` (kind `Process`) carries `procId`, `fn`, `op`, `event` (`state` | `run-start` | `step` | `run-done` | `deviation` | `review` | `archive` | `model` | `case-open` | `stage` | `event` | `reschedule` | `reassign` | `escalate` | `approval-request` | `approval`), `runId`, `step`, `state`, `period` (the `YYYY-MM` an `archive` entry closes), `due` (a `reschedule`'s new date) and `owner` (a `reassign`'s new owner). Agent runs and approvals (ADR 0014): a `run-start` may carry `agent` and `stepCount`; `approval-request` carries `approval: { id, mode: "approve" | "two-person", approvers, agent }` and `approval` adds `by` and `ok`; `opsView().pending` maps a request id to the request and who approved so far (cleared when all approvers approve, one rejects, or the run closes). Step modes: `ProcessStep.mode` (`agent` | `approve` | `two-person` | `human`), else `modeOf()`; approvers from `approversFor()` (`lib/ops/modes.ts`). The store adds `agentRun(branch, proc, steps, agent)` and `decideApproval(id, by, ok, note)`. `opsView` holds the last `due`, `owner` and `escalate` per branch × process until the next `run-done` there; `runInfo` returns `rescheduled`, `ownerAt(branch, p, state, view)` the reassigned owner, `levelOf()` the escalation level and `triageQueue(view)` every overdue run with its level (ADR 0011). The store adds `rescheduleRun`, `reassignRun`, `escalateRun` and `applyTriage(decisions, source)` for a checked agent batch (`parseDecisions()` in `lib/ops/triage.ts`). The business store writes them through `record()`: `setProcState`, `startRun` (returns the run id), `checkStep`, `finishRun(runId, "done" | "deviation")`, `logDeviation`, `archivePeriod()` (archives the next ended month). `opsView` also gives `archivedThrough`; `isArchived(date, view)` freezes runs started in an archived month; `archiveDue()` names the next month to archive and whether it is past day 10 of the following month; `seedArchives()` archives January–August 2026 in the sample. The Business Journey hides `step` entries (they show inside their run).

Value chain (`lib/ops/cases.ts`): a `model` entry sets the business model (`model`: `both` | `service` | `product`, read as `opsView().model`; `fire()` skips processes outside it). A case is one sale moving through the chain: a `case-open` entry (`caseId`, `signal` = service or product, first `stage`) plus one `stage` entry per stage done, read with `casesOf(log)`; `seedCases()` adds sample cases. The store writes them with `setModel(model)`, `openCase(kind, branch, client, value, from)` (`from` = `attract` for a new client or `propose` for an upsell; returns the case id) and `advanceCase(caseId)`, which closes the next stage's processes for that client (a `run-done` with `caseId`, at HQ when central), writes the `stage` entry and opens a `run-start` (with `caseId`) for every process outside the chain that listens to the stage's events (`sideRuns(stage, kind)`, events in `stageSignals`), unless one is already open there. The Value chain screen (`/business/value-chain`, deep link `#case=<id>`) is the only caller: it sets the model, shows both chains (`chainFor(kind)`) stage by stage, lists every case with its progress and previews what `advanceCase` will write before it runs.

Process steps (ADR 0009): `lib/ops/design/steps/{core,front,back}.ts` (server only, through `lib/ops/catalog.ts`: `stepsOf`, `stepCounts`, `stepLink`) hold `ProcessStep { title, role, detail?, href?, mode? }`, where `href` is the PFLAY screen the step works in. `lib/ops/wheel.ts` computes the seven stages of the operating wheel (Plan, Schedule, Run, Record, Measure, Review, Archive) from plan, budgets, log and `opsView`. The owner's imported playbooks, templates, registers, articles and tools are agent knowledge in `agents/knowledge/business`, not app data.

## Supporting modules

| Module | Spec | Holds |
| --- | --- | --- |
| `src/lib/schedule.ts` | §5.14, §5.15 | The single source of times: committed points (boarding, departure, block, pickup…) and everything derived from them (landing in local time across time zones, minutes to boarding, airside wait, landing → pickup, kerb time, pickup buffer, hotel ETA, gate walks, drive to the nearest jail). `route` holds the leg's stops and flights (`hops`); `connections` derives each hub's inbound arrival, connecting flight and layover (tight under 60 min), and `routeKm` / `routeMin` / `ete` the totals. `appleMaps(to, mode, from)` builds Apple Maps direction links. Pages import times from here, never type them |
| `src/lib/phases.ts` | §5.14 | The phase rail: Plan, Pack, Pre-flight, Flight, Arrival, On trip, Pre-return, Return, Close; each with checks and a single blocker |
| `src/lib/gaps.ts` | §5.15 | Gaps between committed points. `buffer = minutes left − minimum − walk`; status is `missed` below 0, `tight` below 45, else `safe`. Tight or missed gaps feed the Flight phase through `flightGapAlert`. The gap card lists events that used the gap |
| `src/lib/pack.ts` | §5.13 | Bags, items, high-value serials, return status (Present, Missing, Damaged, Left behind) |
| `src/lib/declarations.ts` | §5.13 | Medical, Kids, Pets, Weapons declarations. Store only |
| `src/lib/emergency.ts` | §5.14 | Local emergency number, partner lines, and `nearestJails` (now and on arrival: address, authority, drive time, masked phone; sample data, to verify with local police) |
| `src/lib/live.ts` | §5.1 | `useLiveCards()`: the live status cards with store-derived values (gate move, trip cost). Shared by the HUD bar and the Command Center so both show the same figures |
| `src/lib/atlas.ts` | §5.10 | Travel Atlas filters over `atlasVisits`: `atlasYears`, `visitsFor(year)`, `flightsFor(year)`, `daysByCountry`, `regionStats` (countries and days per month by region) |
| `src/lib/worldmap.ts` | §5.10 | Server-side map projection (d3-geo, `world-atlas` 110m TopoJSON): `worldPaths()` for the Atlas and the branch maps, `projectPoints()` for branch points. Paths are rounded so markup matches on server and client; client components import only the types and `MAP_W` / `MAP_H` |
| `src/lib/routeglobe.ts` | §5.2 | Server-only `routeGlobe(routes)` for the Explore flight preview: orthographic globe, great-circle routes, airport names on each point. Served by `/api/globe`; an unknown stop is skipped, a route without two known ends is a 404 |
| `src/lib/airports.ts` + `airports.json` | §5.2 | Server-only: every open airport with an IATA code (OurAirports, ~9,000: code, name, city, country, position, rank, aliases). `airport(code)` and `searchAirports(q)` (code, metro code such as MIL/NYC, city, name, alias; scheduled service first). Served by `/api/airports?q=` / `?code=`. Regenerate with `npm run data:airports` (`scripts/build-airports.mjs`) |
| `src/lib/places.ts` + `places.json` | §5.2 | Server-only: GeoNames cities over 15,000 people plus named areas inside cities (~34,000, CC BY 4.0; an area carries its city). `searchPlaces(q)` (name, word of the name, Latin alternate names such as Milano / München, "brera milan"; bigger places first). Served by `/api/places?q=` for the hotel search picker. Regenerate with `npm run data:places` (`scripts/build-places.mjs`) |
| `src/components/Combobox.tsx` | — | Search-and-pick field shared by the airport and place pickers: the value changes only when an option is chosen |
| `src/lib/history.ts` | §5.8, §5.13 | Archived trips as frozen close-out records: spend by bucket, waits by cause, rates at archive, rewards, claims, pack exceptions, carbon by mode. The archive list in `pack.ts` is derived from it |
| `src/lib/insights.ts` | §5.8 | Insights figures computed from `history` plus the live trip (`liveRecord`, built from timeline nodes and the ledger): scope filter, money, time, recovery, efficiency inputs, patterns, carbon |
| `src/lib/profile.ts` | §5.9 | Profile sample data: account and devices, documents (status only), loyalty, companions, Apple permissions and what each feeds |
| `src/lib/laundry.ts` | — | Services → Laundry: `laundryOptions` (hotel, express press, wash & fold), per-item and per-kg prices. Each order is an `expense` node, category Services, `origin: "/services/laundry"` |
| `src/lib/food.ts` | — | Services → Food: `foodPlaces` per phase (lounge, on board, room service, delivery, nearby). A logged meal is an `expense` node, category Food (included meals at €0) |
| `src/lib/gaming.ts` | — | Services → Gaming 21+: `legalAge`, `gamingVenues`, `helpLine` (always shown), `defaultBudget`. The net loss is an `expense` node, category Activities; always personal spend |
| `src/lib/art.ts` | — | Services → Art: carry, sales-tax, allowance and import-VAT `rules` (sample values to verify), `carryOrShip`, `landedEstimate`, `shippingStatus`. Nodes are written by `components/ArtWatch.tsx` |
| `src/lib/connect.ts` | — | Services → Connect 18+: sample `travellers`, `defaultProfile`, `overlapDays`, `compatibility` (explained factor by factor, no accuracy claim), `otherApps` (links only), `safety`. A meet-up is a Social meeting `event` node; always personal spend |
| `src/lib/dev/*.ts` | — | Development sector (SEC-07, ADR 0017): server-only readers of git, `PMO/`, the agent roster, agent memory and Claude Code transcripts, assembled by `GET /api/dev/board`; payload types in `lib/dev/types.ts`, polled by `useDevBoard()`. Read-only; not trip or company data |
| `src/lib/data.ts` | various | Remaining sample data: `flight` (number, status, delay risk), live cards, expenses, Stay Channel, Atlas (`atlasRegions`, `atlasVisits` by ISO numeric country code, `atlasFlights`) and fares (each with a `route` of airport codes) |

## Offers and bookings (backend)

Explore talks to the backend, not the store. Shapes live in `src/backend/app/integrations/base.py` and `src/backend/app/domains/booking/schemas.py`; the web types are generated from `shared/api-contracts/openapi.json` into `apps/web/src/lib/api-types.ts` (`npm run api:types`) and re-exported by `src/lib/api.ts`.

| Shape | Fields | Notes |
| --- | --- | --- |
| `Offer` | `id` (`<partner>:<partner offer id>`), `mode`, `partner {id, name, mock}`, `title`, `subtitle`, `price`, `currency`, `start`, `end` (local ISO), `origin`, `destination`, `place`, `duration_min`, `stops`, `route` (flight airport codes), `availability`, `refundable`, `checkout` (`hosted` or `deep_link`), `details` | Snapshotted for 30 min so checkout books what the user saw. `mock` offers come from sandbox partners and are always labelled Sandbox |
| `Offer` (cars) | Also `car_mode` (`rent` or `ride`), `provider` (Uber, SIXT…), `service_level` (ride level or vehicle class), `eta_min`, `price_max` (estimate range), `inclusions {insurance, mileage, deposit}`, `handoff_url` (provider link with the search applied); `checkout = affiliate` | A cars search needs `car_mode`; rides take `origin`, `destination`, `start_date`, `start_time`; rentals take `city`, optional `dropoff`, dates and times |
| `Booking` | `partner_id`, `partner_name`, `partner_ref`, `confirmation_code`, `mode`, `title`, `start`, `end`, `origin`, `destination`, `place`, `travellers [{name}]`, `price`, `currency`, `status`, `cancellation_rules`, `manage_url`, `cancel_url`, `source` (`webhook`, `status_api`, `manual`), `events` | Stored server-side ([ADR 0006](../adr/0006-bookings-stored-server-side.md)); unique on partner + partner ref |
| `BookingEvent` | `status`, `source`, `note`, `created_at`, partner event id | Status history; the partner event id makes webhook replays harmless |
| `CheckoutSession` | `user_id`, `partner_id`, offer snapshot, `state` (`redirected`, `external`, `completed`, `cancelled`, `failed`) | One hand-off to a partner |

Art offers carry `art` (`ArtDetails`: artist, title, year, medium, packed size and weight, edition, certificate, gallery, `ships_from`, `carry_ok`, shipping quote) and `fee`; the booking adds invoice and certificate URLs and `shipping` (`carry` or `ship`, courier, tracking, status preparing / shipped / delivered / damaged / lost, insured value). Venues come from `GET /v1/art/venues`. Cost category **Art** (purchases converted to euros at the sample rate in `lib/art.ts`).

Train offers carry `rail` (`legs` with station ids, operator, number, times and platforms; `connections` with `gap_min`, `minimum`, `walk_min`, `buffer_min` and `status` safe / tight, tight under 10 min spare; `travel_class`, `refund_rule`, `seller`, `apple_pay`, `pet_rule`, `luggage_rule`) and `fee` (PFLAY's fee as quoted: referral or service, rate, amount, whether it is added to the price). A train search needs `origin_id` and `destination_id` from the station directory. Train bookings keep `rail` and `ticket` (reference, coach, seat, Wallet and PDF links, `cancel_by`, live `delay_min` and `platform`, payer).

On the timeline, `components/RailWatch.tsx` (mounted in `AppShell`) turns each train booking into a trunk `transit` node with `train: TrainInfo` (station ids, times, seat, reference, payer, seller), amount under the new **Trains** cost category (euro bookings), state upcoming until departure. A delay or platform change from the operator feed is a `status` node on it; it becomes an incident only under `railChangeQualifies` (money, a missed connection when the delay exceeds a change's spare minutes, or a blocked next phase such as a cancellation). Archive's Rewards check lists each train ticket and any open refund (`trips/archive/TrainCheck.tsx`).

Car bookings also store `car_mode`, `provider`, `service_level` and PFLAY's referral fee: `fee_rate`, `commission`, `commission_currency`, `commission_status` (`pending`, `approved` or `reversed`). Fee fields are filled only from the partner's postback and stay empty until it reports them; a cancellation reverses a reported fee. Source `postback` joins `webhook`, `status_api` and `manual`.

Hotels ([ADR 0007](../adr/0007-hotel-search-merge-and-stay-data.md)) use their own shapes, in `src/backend/app/integrations/hotels.py` and `src/backend/app/domains/hotels/service.py`:

| Shape | Fields | Notes |
| --- | --- | --- |
| `HotelQuery` | `place` (label), `lat`, `lon` (search point), `check_in`, `check_out`, `guests`, `rooms`, `radius_km` (default 5) | Check-out after check-in; at least one guest per room |
| `HotelContent` | One partner's listing: `partner_ref`, `name`, `address`, `lat`, `lon`, `stars`, `review_score` (0–10), `review_count`, `description`, `amenities`, `house_rules`, `check_in_time`, `check_out_time`, `cancellation_summary`, `photos [{url, caption, credit, hosting}]`, `phone`, `codes` (e.g. `giata`) | `hosting = copy` means the partner forbids hotlinking: PFLAY serves its own copy |
| `RoomOffer` | `room_name` (partner's wording), `room_type` (normalized, e.g. `deluxe-king`), `bed_type`, `max_occupancy`, `rooms`, `price_per_night`, `total`, `currency`, `taxes_included`, `fees_at_property`, `meal_plan`, `refundable`, `cancellation`, `available` | `room_type` groups offers from different partners side by side |
| `HotelCard` / `HotelDetail` | Merged property: `id` (`g-<giata>` or `h-<hash>`, and it answers to every member listing), best price and its partner, partners with rooms and their from-price, distance, review score with its source; the detail adds content, photos and `sources` | Built by `merge()` in `src/backend/app/domains/hotels/merge.py` |
| `StayDetails` | On a hotel `Offer` and `Booking` as `stay`: hotel id, name, address, position, room name and type, bed, meal plan, dates and times, nights, guests, rooms, nightly price, taxes, fees at property | Hotel bookings keep no guest names: `travellers` stays empty |
| `HotelPhoto` | `id`, `partner_id`, `source_url`, `credit`, `content_type`, `stored` | Index of hosted photo copies (`/v1/hotels/photos/{id}`) |

Hotel bookings use the same fee fields as cars, filled only from what the partner reports (in its booking webhook or later); a partner that reports later leaves them empty.

Booking status: `pending` → `confirmed` → `changed` / `cancelled` / `refunded`, as the partner reports it. When a booking is confirmed, the return page also writes a `milestone` node ("Booked · …") to the timeline.

## Followed segments, live status, incidents and costs (backend)

[ADR 0018](../adr/0018-trip-domains-under-icloud-residency.md). Shapes live in `src/backend/app/integrations/status.py`, `src/backend/app/domains/{trips,live_status,incidents,costs}/` and `src/backend/app/integrations/fx.py`; the web types come from the same OpenAPI export. None of them is a timeline node: the client turns what it keeps into nodes in iCloud.

| Shape | Fields | Notes |
| --- | --- | --- |
| `Segment` (`trip_segments`) | `mode` (`flight`, `train`), `carrier`, `number`, `service_date`, `origin`, `destination` (IATA codes or station ids), `departs_at`, `arrives_at` (local ISO with offset), `trip_key`, `booking_id`, `expires_at` | The only trip data on the server; identifiers only, extra fields refused; deleted on request or 12 h after the scheduled arrival |
| `SegmentStatus` | `phase` (`scheduled`, `departed`, `arrived`, `cancelled`, `diverted`), `departure` / `arrival` (`scheduled`, `estimated`, `actual`, `terminal`, `gate`, `platform`, `belt`), `departure_delay_min`, `arrival_delay_min`, `delay_min` (headline), `diverted_to`, `provider {id, name, mock}`, `observed_at` | Cached per service; `provider.mock` marks the sandbox feed |
| `StatusEvent` | `kind` (`gate_change`, `platform_change`, `delay`, `cancellation`, `diversion`, `baggage_belt`), `mode`, `endpoint`, `before`, `after`, `delay_min`, `text`, `observed_at`, `provider`, `segment_id` | From diffing two polls; `segment_id` is added on read |
| `IncidentCandidate` | `event_id`, `segment_id`, `outcome` (`incident`, `client_decides`, `status`), `kind` (the web's `IncidentKind`), `severity`, `reason`, `client_rule`, `eu261` | Suggestion only; `client_decides` names the web rule (`gateChangeQualifies`, `railChangeQualifies`, `flightGapAlert`) |
| `Eu261Out` | `estimate: true`, `in_scope`, `scope`, `distance_km`, `band`, `eligible`, `compensation_eur`, `full_compensation_eur`, `reduced`, `reasons`, `rights`, `disclaimer` | Not legal advice; kept, if at all, on the client's incident node |
| `ReceiptFields` | `merchant`, `date`, `total`, `currency`, `category` (the web's `CostCategory`), `category_hint`, `source`, `warnings`, `stored: false` | Guesses for the traveller to confirm before the client writes the `expense` node |
| `RateTable` / `ConvertOut` | `base`, `as_of`, `rates`, `provider`, `note` / `to`, `items [{amount, currency, rate, converted}]`, `total` | Sample rates (`provider.mock`) until a provider is connected |

## iOS

`apps/ios/PFLAY/Core/Models/Journey.swift` ports the Journey Timeline model above by hand, with the same field names: `JourneyNode`, `NodeType`, `PhaseID`, `CostCategory`, `EventInfo`, `IncidentInfo`, `Branch`, `NewNode` and `Origin` (raw values are the web routes, so `origin` reads the same on both clients), plus `incidentOf`, `isSafetyIncident`, `isOpenIncident` and `gateChangeQualifies`. Differences: a node's time is an instant (`at: Date`) plus the place's IANA `timeZone`, formatted at display time, instead of the web's fixed `time` / `utc` strings; attachments are local file URLs in the app's temporary folder; `pending` is optional (unset = from the plan); `train` is not ported yet. `SampleJourney.swift` seeds the same sample trip node for node and `Schedule.swift` holds the committed times. The store (`Core/Store/TripStore.swift`) has `nodes`, `gate`, `alerts` (`TripAlert`), declared-section `review`, `archived`, `frozen`, `rates`, `tripType`, `pricing`, `addNode(_:origin:)`, `updateNode`, `deleteNode(_:reason:)`, `clearAlert`, `clockNow()` and `liveWait()`; `Core/Store/Derived.swift` has `tripTotals`, `ledger`, `incidentTotals`, `isCash`, `rateFor`, `timeCost` and `eventMinutesInGap`. `Models.swift` and `SampleData.swift` still serve the screens not yet on the store (live cards, Stay Channel, Atlas, Explore fares). Generating both clients' types from the OpenAPI contract where data crosses the network is not decided.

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

Last reviewed: 2026-12-07
