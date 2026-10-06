# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Aether: a travel app that books every leg of a trip, then runs it from a live "Command Center" (status, delays, incidents, costs). The product spec is a Claude Docs doc: https://claude.ai/code/artifact/4d13ae14-6307-4e16-8993-43d4780c52e4 — READMEs and code comments cite its sections (e.g. "Spec: §5.11"). Read it with the Claude Docs tools, never by web-fetching.

Data residency (spec §9): Sign in with Apple is the only sign-in, and personal data (Journey Timeline, documents, notes, encounters, expenses) lives in the user's CloudKit private database. Aether's backend holds only live status feeds, search/booking, the Stay Channel relay and push — not the personal timeline. The web app reaches iCloud via CloudKit JS.

## Current state

- `apps/web/` — Next.js web app (current focus; the user chose web first, then the iOS app). Sample data only.
- `apps/ios/` — SwiftUI iPhone app with the same screens, also on sample data.
- `backend/` — Python 3.11 / FastAPI. Runs search and booking (see Backend below); other domains are README placeholders. `shared/api-contracts/openapi.json` is its exported contract; `infra/docker/compose.yml` has Postgres + Redis.
- Data residency exception ([ADR 0006](docs/adr/0006-bookings-stored-server-side.md); 0005 stays reserved for CloudKit sync): bookings made through Explore are stored server-side with their travellers. **Payment never touches Aether**: checkout is always a redirect or deep link to the partner; never add card fields.
- `apps/host-web/` (web stack not chosen) — README placeholder only.
- Git repo, private on GitHub at `abstractumx/aether` (branch `main`). Commits use the GitHub profile identity set in the repo-local git config (`ABX`, noreply email), not the global one.

## Web app (`apps/web`)

Next.js 16 (App Router, React 19, React Compiler on, Turbopack), TypeScript, Tailwind v4, `lucide-react` icons. **Next 16 differs from older Next.js** — `apps/web/AGENTS.md` (auto-maintained by `next dev`) says to read `node_modules/next/dist/docs/` before writing Next-specific code; e.g. `params`/`searchParams` are async, `next lint` is gone.

```sh
cd apps/web
npm run dev        # http://localhost:3000 (/ redirects to /trips)
npm run lint       # eslint (flat config); the React Compiler rules flag setState called directly in an effect body
npx tsc --noEmit
npm run build      # all routes prerender as static
```

No test runner yet.

- `src/app/` — one route per screen, mirroring the iOS tabs: `/explore` (flight preview minimap: `routeGlobe()` in `lib/worldmap.ts` projects the globe and each fare's `route` on the server, same as the Atlas map, so the client never loads the TopoJSON — import only its types in client code), `/trips` (Command Center) with `/trips/{journey,cost,incidents,stay,pack,archive,emergency,events}` (`journey` = the git-tree Journey Timeline, spec §5.12; its data is `src/lib/journey.ts`; `pack` + `archive` = §5.13 pack inventory and three-step close-out, data in `src/lib/pack.ts`; the four declared sections (Medical, Kids, Pets, Weapons) are `trips/pack/Declarations.tsx` + `src/lib/declarations.ts` — store declarations only: never diagnose, suggest doses, or add weapon instructions, deep link `/trips/archive#close-out-1..3`, nodes on `lane` 0 = trunk, 1 = branch, with `fork`/`merge` flags drawing the curves), `/wallet`, `/services` with `/services/{laundry,food,gaming}` (data in `lib/laundry.ts`, `lib/food.ts`, `lib/gaming.ts`; each order is an `expense` node with `origin: "/services/<page>"` — Laundry category `Services`, Food `Food`, Gaming net loss `Activities`; Gaming is adults-only behind a per-visit age gate, takes no bets, links to no operator and always shows the help line — keep it that way), `/insights` with `/insights/atlas`, `/profile`. Pages are server components that export `metadata`; interactive parts live in a co-located `"use client"` component (e.g. `trips/CommandCenter.tsx`).
- Trip dashboard (`/trips`), ordered status → phases → actions → details: flight status (`flight` in `lib/data.ts`: number, status, gate, dep/arr — no trip title or op-code decoration) + next-action Target card (the boarding countdown is `BoardingTimer` in `HudBar`, next to SOS) (gate, radar, Navigate), live status cards (values from `useLiveCards()` in `lib/live.ts`, shared with `HudBar`), `components/PhaseRail.tsx` + `lib/phases.ts` (§5.14 phase rail; detail panel closed until a phase is clicked or blocked), `components/ActionQueue.tsx` (todo items from `tripGaps` + unreviewed declared sections, ranked by gap status, "Details ↓" jumps to `#gap-<id>` / `#phase-rail`), then `components/FreeTime.tsx` + `lib/gaps.ts` (§5.15 connections and free time; buffer and status are computed in `gaps.ts`, and tight or missed gaps feed the Flight phase via `flightGapAlert`). `/trips/emergency` is the §5.14 emergency line (SOS link in `HudBar`, deep link `#attach=<node id>`). The demo never dials a number or opens FaceTime — keep it that way.
- `src/components/AppShell.tsx` — numbered sector sidebar on `md+` (Explore, Trips, Insights, Wallet, Services; Profile pinned at the bottom as 06), bottom tab bar below (Profile last), `HudBar` above content. `SubNav.tsx` adds a second column on `lg+` (a tab strip above the page below that) for sectors listed in its `sectors` config — today only Trips, grouped Live (Command Center, Incidents, Stay, Emergency) and Dossier (Journey, Bookings, Cost, Events, Pack, Archive), and Services (All services, Laundry, Food, Gaming 21+), each row with a live detail from the store. `ui.tsx` holds `StatusPill`, `Card`, `SectionLabel` (optional `code`), `PageHeader` (optional `code`, e.g. "SEC-01 // Discovery"), `SegmentMeter`, `CostMeter`; `icons.ts` maps the string `IconName`s used in data to lucide components (data stays serializable).
- **The Journey Timeline is the single record.** `src/lib/store.tsx` (`TripProvider`, mounted in `AppShell`, read with `useTrip()`) holds the timeline nodes plus the gate state, declared-section review state and the archived flag. Pages derive their figures from the nodes (`tripTotals`: cost dashboard, Command Center cost card, archive report; incident log = incident nodes; phase rail counts nodes by `phase`) and write events with `addNode({..., origin: "/trips/<page>"})` — Stay channel, cost scan, pack declarations, emergency line and archive all do. Nodes carry `amount`/`category` (spend) separately from `cost` (delta vs plan). The live gate change is simulated once, in the store; it also pushes an entry into the store's `alerts` (shown by `components/AlertTicker.tsx` on top of `/trips`), which retire via `clearAlert` on dismiss / "On timeline" or at `expiresAt`. State is in memory: a full reload resets it, client-side navigation keeps it. Incidents (§5.7): incident nodes carry `incident: IncidentInfo` (kind, severity, payer, impact, state Open → … → Resolved, `disposition` required once Resolved, `pinned`, `packDiff`); build them with `incidentOf()`. A gate or platform change is a `type: "status"` node with `statusOf` unless `gateChangeQualifies()` (buffer < 45 min, missed bag or cash spent) — the store's gate simulation follows that rule. `isOpenIncident` feeds the action queue and blocks a clean archive; `isSafetyIncident` (Medical, Theft, pinned) shows the Emergency line; `incidentTotals()` gives cash and time apart. Time cost (spec §5.12): `ledger()` in the store prices wait/delay minutes (`waitMin` on nodes, plus the live airside wait) at the Profile rates held in the store — non-cash, never mixed with Cash (in-trip `amount`s excluding Flight/Hotel). Read prices through `pricing` (frozen rates once archived), not `rates` (the editable Profile values). Phase colors live in `phaseColor` (`lib/journey.ts`); branches stay `--watch` yellow. Only nodes with `manual: true` (added from the Now line form) can be deleted, via `deleteNode(id, reason)`: the node stays as a struck-through trace with `deleted: { at, reason }`, and every total (`tripTotals`, `ledger`, `isCash`, cost dashboard, incident log) must skip `deleted` nodes. Attachments are in-memory object URLs (`attachments` on the node); nothing is uploaded yet. Events (§5.16, `/trips/events`, `trips/events/EventsSector.tsx`) are `type: "event"` nodes with an `event` field; their people are separate encounter nodes with `parentEvent`, and `deleteNode` on an event also retires those. Event cash counts only when `payer === "You"`; minutes of events linked to a gap (`gapId`) are subtracted from the live airside wait in `ledger()` (time inside events is not time cost). When reading `<input type="file">`, copy the `FileList` into an array before clearing the input — a deferred state updater would read an empty list. Deep links into the timeline: `/trips/journey#node=<id>`, `#phase=<id>`, `#view=completed`.
- **Times and ETAs come from `src/lib/schedule.ts` only.** It holds the committed times (boarding, departure, block, pickup…) and derives everything else: landing in local time across time zones, minutes to boarding, airside wait, landing → pickup, kerb time, pickup buffer, hotel ETA, gate walk times. Never type a time or ETA into a page; import it. `appleMaps(to, mode, from)` builds Apple Maps direction links (`maps.apple.com`, opens the Maps app on iPhone) used by Navigate and the free-time Maps actions. Walk and drive durations are labeled sample Maps estimates: the web app cannot read ETAs back from Apple Maps; live ETAs need MapKit JS (Apple Developer token) on the web or `MKDirections` in the iOS app.
- `src/lib/data.ts` — all sample data (ported from iOS `SampleData`); times are fixed strings so server and client render identical markup. Anything clock-based (the boarding countdown) starts in a client effect.
- **Tactical HUD theme** (user's direction: "technical, animated with information like a sniper", total black). Dark only, `#000` background with a faint grid. Fonts via `next/font/google` in `layout.tsx`: Rajdhani (`font-sans`/`font-display`, headings uppercase with wide tracking) and JetBrains Mono (`font-mono`, all numbers and labels).
- `src/app/globals.css` — tokens as CSS variables exposed to Tailwind via `@theme inline` (`bg-inset`, `border-line`, `text-label-2`, `text-live`, `text-watch`, …) and component classes: `glass` (hairline panel with corner brackets; brackets take `--b`), `live` (cyan brackets + scanning line, motion-safe only), `num` (mono tabular digits), `hud-label` (10.5px mono uppercase tracked), `blink`. Corners are sharp (`rounded-[2px]` max). Use these instead of raw colors.
- `src/components/hud.tsx` (client) — `HudBar` (top strip on every page: the live status cards as icon + value + status icon, link to `/trips`; then telemetry on 2xl and SOS), `ScrambleText` (decodes on change), `useNow`, `Scope` (radar SVG). Any computed SVG coordinate must be rounded (`f()` in `Scope`): unrounded trig differs between server and browser and causes a hydration mismatch.
- `src/lib/haptics.ts` — `navigator.vibrate` stand-in for the §6 haptic map.

Headless screenshots: `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --force-dark-mode --window-size=1440,1000 --virtual-time-budget=3000 --screenshot=out.png http://localhost:3000/trips`. Chrome doesn't exit on its own (the countdown interval keeps it alive), so kill it after the PNG appears; and it won't lay out narrower than ~500px, so phone-width shots are cropped, not reflowed.

## iOS app

Build and run (iPhone 17 Pro, iOS 26.5 simulator):

```sh
cd apps/ios
xcodebuild -project Aether.xcodeproj -scheme Aether -sdk iphonesimulator \
  -destination 'platform=iOS Simulator,name=iPhone 17 Pro,OS=26.5' -derivedDataPath build build
xcrun simctl boot "iPhone 17 Pro"   # if not booted
xcrun simctl install booted build/Build/Products/Debug-iphonesimulator/Aether.app
xcrun simctl launch booted app.aether.ios
xcrun simctl io booted screenshot out.png   # to check the UI
```

There are no tests or lint setup yet (`AetherTests/`, `AetherUITests/` are empty placeholders, not targets).

### Project file

`Aether.xcodeproj/project.pbxproj` is hand-written and uses a file-system-synchronized group (objectVersion 77): any `.swift` file placed under `apps/ios/Aether/` is compiled automatically, with no project edits. The catch: every `README.md` and `.gitkeep` inside `Aether/` must be listed in the `membershipExceptions` set, otherwise they get copied into the bundle and duplicate `README.md` names break the build. Adding a README there means adding it to that list. Deployment target iOS 18, Swift language mode 5, Info.plist generated from build settings.

### Architecture

- `App/AetherApp.swift` — entry point and the five-tab `RootView` (Explore, Trips, Wallet, Insights, Profile; opens on Trips). Trips' root is `CommandCenterView`, which links to Timeline, Cost, Incidents and Stay Channel; Insights links to Atlas.
- `DesignSystem/` — the doc's §4 tokens (`Color.ae*`, `Font.ae*`, `Space`, `Radius`, `Motion`), shared components (`Status`/`StatusPill`, `.glassCard(live:)`, `SectionLabel`, `CostMeter`) and `Haptics` (the §6 severity scale). Views should use these rather than raw colors, fonts or spacing; status is always shown with label + symbol, never color alone, and `accent.live` glow is reserved for real-time data.
- `Core/Models/` — plain model structs plus `SampleData`, the single source of all data today (times are relative to launch). Views read `SampleData` directly; the intent is to replace it with `Core/Networking` + offline `Core/Persistence` once the backend exists.
- `Features/<Name>/` — one folder per screen. Live behavior is simulated in-view (e.g. `CommandCenterView.simulateGateChange()` flips gate B38→B42 five seconds after launch; `StayChannelView.send` fakes a staff reply).
- Respect `accessibilityReduceMotion` for any repeating animation, as the existing glow and pulse code does.

## Documentation (`docs/`)

`docs/` is the project whitepaper, split into `developers/` (setup, architecture, data model, design system, status and roadmap, and `ios-build-guide.md` — the full Xcode spec for the iPhone app), `investors/` (whitepaper, one-pager with YC and Kickstarter formats) and `adr/`. Keep it current as part of every change, following the rules in `docs/README.md`:

- A change to what is built (route, screen, domain, phase) updates `docs/developers/status-and-roadmap.md` in the same change.
- A change to architecture, data residency or stack adds an ADR in `docs/adr/` and a line in `docs/developers/architecture.md`.
- A change to scope, phases, metrics or positioning updates `docs/investors/whitepaper.md` (and `one-pager.md` if the headline moves).
- Every doc update adds a line to `docs/CHANGELOG.md` and bumps that doc's "Last reviewed" date.
- Never invent investor figures: unsourced numbers stay marked **[To validate]**, founder-only facts stay **[To complete]**.

## Backend (`backend`)

```sh
cd backend
make install   # .venv (Python 3.11 from Homebrew)
make dev       # http://localhost:8000/docs; SQLite + in-memory cache unless DATABASE_URL / REDIS_URL are set
make test      # pytest (19 tests: every booking path, signatures, replays, scoping)
make openapi   # then `npm run api:types` in apps/web to regenerate src/lib/api-types.ts
```

- Partners implement `Partner` in `app/integrations/base.py` (`search`, `start_checkout`, `fetch_booking`, `refresh`, `parse_webhook`). `registry.py` uses the real partner when its key is set (`DUFFEL_TOKEN`, `TICKETMASTER_KEY`), else the labelled sandbox partner for that mode (`integrations/mock/`), whose stand-in checkout pages live under `/sandbox/...` and send signed webhooks. Sandbox offers have `partner.mock = true` and the UI shows a Sandbox badge; never present them as live.
- Every booking path goes through `record()` in `domains/booking/service.py` (webhook, affiliate postback via `record_postback()`, status API on return, reconcile loop, manual confirm for deep-link partners). Cars search needs `car_mode` (`rent` or `ride`); rides and rentals are affiliate partners (`checkout = affiliate`): Uber or Lyft adapters when keyed, else `integrations/mock/affiliate.py`. **Aether's fee (`fee_rate`, `commission`, `commission_status`) is stored only as the partner's postback reports it — never compute or assume it.** Ride pickups are geocoded (`core/geocode.py`, Nominatim, 1 request/s; tests set `GEOCODER_ENABLED=false`).
- Trains: searches take station ids only (`origin_id`, `destination_id`) from the directory in `domains/stations/` (`app/data/stations.json.gz`, rebuilt by `scripts/build_stations.py` from Trainline EU stations — **ODbL: a public derivative must be published under ODbL with attribution** — and Amtrak GTFS, which also gives `amtrak_timetable.json.gz`). `partners_for("trains")` = rail sandbox (eu:* stations) + Amtrak timetable (us-amtrak:*). Web: `explore/Trains.tsx`, `StationPicker.tsx` (uses `Combobox` `idle` / `noMatch`), `components/RailWatch.tsx` writes train trunk / status / incident nodes; `addNode` accepts `state: "upcoming"`. Webhook replays are ignored by partner event id.
- Auth is a dev `X-Dev-User` header (web sends `NEXT_PUBLIC_DEV_USER`, default `dev-traveller`) until Sign in with Apple; admin routes take `X-Admin-Token`.
- Web side: `src/lib/api.ts` (client + generated types), `/explore` (scanner pinned under the HUD bar, `sticky top-9`), `/explore/return`, `/trips/bookings[/id]`, `/admin`, `components/BookingStatus.tsx`; `ActionQueue` lists partner-changed or cancelled bookings.

## Planned next (agreed order)

FastAPI backend skeleton (trips, live_status, incidents, costs domains; Postgres/Redis via Docker; OpenAPI in `shared/api-contracts`) → wire the web app, then iOS, to the API (iOS with offline cache) → email trip import → real flight/weather providers (flight data provider needs the user's account and key).
