# Developer guide

PFLAY is a travel app with two clients (a Next.js web app and a SwiftUI iPhone app) and a Python backend. Both clients run on sample data for the trip itself; the web app's Explore, Bookings and Admin screens use the backend's search and booking API. Start the web app, read [architecture.md](architecture.md), then the spec section for the screen you are touching.

## Read in this order

1. This page: setup and repo map.
2. [architecture.md](architecture.md): how the parts fit, where data lives and why.
3. [data-model.md](data-model.md): the Journey Timeline, which every screen reads and writes.
4. [design-system.md](design-system.md): the HUD theme on web and the §4 tokens on iOS.
5. [status-and-roadmap.md](status-and-roadmap.md): what exists, what is next, open questions.
6. [../adr/](../adr/): the decisions already taken and their reasons.
7. [ios-build-guide.md](ios-build-guide.md): if you work on the iPhone app, the full Xcode specification (targets, capabilities, Swift model, screens, build order).

## Repo map

| Path | What | State |
| --- | --- | --- |
| `apps/web/` | Next.js 16 web app, current focus | Every screen, Services and Business included; trip and company data are sample data, Explore, Bookings and Admin call the backend; Development (`/development`) reads the repository, `PMO/` and the agents' records live under `next dev` |
| `apps/ios/` | SwiftUI iPhone app, partly ported | Five tabs on sample data; one trip store and the git-tree Journey Timeline on the web model, read by Cost, Incidents and part of the Command Center; the other screens are the earlier set; every folder has a README with today and next |
| `apps/host-web/` | Property-side inbox for the Stay Channel (§5.11) | README only; stack not chosen |
| `src/backend/` | Python / FastAPI, Postgres (SQLite in dev), Redis | Search and booking API (flights, hotels, trains, cars, events, art), sandbox partners for every mode, Duffel, Ticketmaster, Uber and Lyft adapters; trip domains (followed segments, live status on a sandbox feed, incident classification and EU261 estimate, receipt parsing, sample currency rates; [ADR 0018](../adr/0018-trip-domains-under-icloud-residency.md)); 76 tests |
| `shared/api-contracts/` | OpenAPI spec shared by all clients | `openapi.json`, exported by `make openapi` |
| `infra/`, `.github/workflows/` | Docker for local services; CI | `docker/compose.yml` (Postgres, Redis); `ci.yml` runs the web, backend, contract and agent checks on every push and PR |
| `agents/`, `.claude/` | AI agent team: roster, charter, machine CLI, business knowledge; subagent roles, skills and memory | `node agents/check.mjs` ([agents/README.md](../../agents/README.md)) |
| `docs/` | This whitepaper and ADRs | |

## Web app

Requires Node 20.9+ (Next.js 16's minimum; CI uses Node 22).

```sh
cd apps/web
npm install
npm run dev        # http://localhost:3000, / redirects to /trips
npm run lint       # eslint flat config, includes React Compiler rules
npm run typecheck  # next typegen + tsc (route types such as LayoutProps exist only after typegen)
npm run build      # pages prerender as static, except /explore/hotels/[id] and /trips/bookings/[id]; /api/* routes run on demand
npm run check:ops  # Business machine: every cell covered, full process cards, KPIs measured, step modes, event wiring
npm run check:wheel  # operating wheel, overdue triage and branch logic
npm run api:types  # regenerate src/lib/api-types.ts after `make openapi`
npm run data:airports && npm run data:places   # rebuild the airport and place pickers' data
```

Stack: Next.js 16 (App Router, Turbopack), React 19 with the React Compiler, TypeScript, Tailwind v4, `lucide-react`; `d3-geo`, `topojson-client` and `world-atlas` for the maps, used on the server only; `three` for the Business sphere map only, loaded in the browser ([ADR 0016](../adr/0016-sphere-map-three-js.md)). No test runner yet.

**Next 16 is not the Next.js you may know.** `params` and `searchParams` are async and `next lint` is gone. Read `apps/web/node_modules/next/dist/docs/` before writing Next-specific code (see `apps/web/AGENTS.md`).

Conventions:

- One route per screen under `src/app/`. The page is a server component that exports `metadata`; its interactive part is a co-located `"use client"` component (for example `trips/CommandCenter.tsx`).
- All trip state goes through the store (`src/lib/store.tsx`, `useTrip()`). Pages derive figures from timeline nodes and write events with `addNode(...)`. See [data-model.md](data-model.md).
- Sample data uses fixed time strings so server and client render the same markup. Anything clock-based starts in a client effect.
- **Times and ETAs come from `src/lib/schedule.ts` only.** Never type a time or ETA into a page; import it. Apple Maps links come from `appleMaps(to, mode, from)` there.
- Every total skips `deleted` nodes. Read prices through the store's `pricing`, not `rates`.
- When reading `<input type="file">`, copy the `FileList` into an array before clearing the input; a deferred state updater would read an empty list.
- Computed SVG coordinates are rounded. Unrounded trigonometry differs between server and browser and breaks hydration.
- Maps are projected on the server and passed to the client as rounded paths: `src/lib/worldmap.ts` (`worldPaths()` for the Atlas and the branch maps, `projectPoints()` for branch points) and `src/lib/routeglobe.ts` (server only: `routeGlobe()` for the Explore flight preview, which the client fetches from `/api/globe?route=`). Client components import only their types and size constants, so the TopoJSON never ships to the browser.
- A gate or platform change is a `status` node, not an incident, unless it hurt (`gateChangeQualifies`). Build incidents with `incidentOf(kind, …)`.
- Use the theme tokens and component classes in `globals.css`, never raw colors.
- Company state goes through the business store (`src/lib/businessStore.tsx`, `useBusiness()`); every mutation writes a Business Journey entry. Run `npm run check:ops` after changing processes or KPIs.

Headless screenshot (kill Chrome once the PNG appears; it won't exit by itself):

```sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --force-dark-mode \
  --window-size=1440,1000 --virtual-time-budget=3000 --screenshot=out.png http://localhost:3000/trips
```

## Backend

Requires Python 3.11+.

```sh
cd src/backend
make install       # .venv with the app and dev dependencies
make dev           # http://localhost:8000 (docs at /docs); SQLite + in-memory cache by default
make test          # pytest
make openapi       # write shared/api-contracts/openapi.json, then `npm run api:types` in apps/web
make migrate       # alembic upgrade head (Postgres)
```

Copy `.env.example` to `.env`. Without partner keys every mode uses its labelled sandbox partner, which has a stand-in checkout page and sends signed webhooks, so the full flow works locally. For Postgres and Redis: `docker compose -f infra/docker/compose.yml up -d`, then set `DATABASE_URL` and `REDIS_URL`. The web app reads `NEXT_PUBLIC_API_URL` (default `http://localhost:8000`) and sends `X-Dev-User` until Sign in with Apple exists.

The live status worker starts with `make dev` and follows segments on a labelled sandbox feed; `POST /v1/admin/live/segments/{id}/sandbox` (admin token) injects a gate change, delay, cancellation, diversion or belt.

## iOS app

Requires Xcode with the iOS 26.5 simulator. Deployment target iOS 18, Swift 5 language mode.

```sh
cd apps/ios
xcodebuild -project PFLAY.xcodeproj -scheme PFLAY -sdk iphonesimulator \
  -destination 'platform=iOS Simulator,name=iPhone 17 Pro,OS=26.5' -derivedDataPath build build
xcrun simctl boot "iPhone 17 Pro"
xcrun simctl install booted build/Build/Products/Debug-iphonesimulator/PFLAY.app
xcrun simctl launch booted app.pflay.ios
```

The project file is hand-written and uses a file-system-synchronized group: any `.swift` file under `apps/ios/PFLAY/` compiles with no project edits. **Every `README.md` or `.gitkeep` inside `PFLAY/` must be listed in `membershipExceptions`** in `project.pbxproj`, or duplicate resource names break the build.

Full specification: [ios-build-guide.md](ios-build-guide.md).

Layout: `App/` (entry point, five tabs, the one `TripStore` injected), `DesignSystem/` (tokens, components, haptics), `Core/Models/` (the Journey model, its sample trip and `Schedule`; `Models.swift` + `SampleData` for screens not yet on the store), `Core/Store/` (`TripStore`, `Derived` figures), `Features/<Screen>/`. `Features/{Events,Pack,Archive,Emergency}/` hold only a README for now; when you add a folder with a README, add it to `membershipExceptions`. Respect `accessibilityReduceMotion` in any repeating animation.

## Rules that are not negotiable

- **Personal data never goes to PFLAY's servers, except bookings.** Timeline, documents, notes, encounters and expenses live in the user's iCloud (CloudKit private database). See [ADR 0002](../adr/0002-icloud-data-residency.md). Bookings made through Explore are stored server-side ([ADR 0006](../adr/0006-bookings-stored-server-side.md)).
- **Payment never touches PFLAY.** Checkout is always the partner's (redirect or deep link); never add card fields or accept card data.
- **The emergency line never dials or opens FaceTime in the demo.** Real calls go through the system Phone app only (§5.14).
- **Declared sections (Medical, Kids, Pets, Weapons) store what the user enters, nothing more.** No diagnosis, no dose suggestions, no weapon instructions (§5.13).
- **PFLAY's fee is stored only as the partner reports it** (`fee_rate`, `commission`, `commission_status`); never compute or assume it.
- **Sandbox offers are always labelled Sandbox** (`partner.mock = true`); never present them as live.
- **Gaming stays adults-only behind a per-visit age gate**, takes no bets, links to no operator and always shows the help line.
- **Connect · 18+ is off by default:** no hotel or exact location shown, no accuracy claim, other dating apps only linked, never read or merged.
- **Status is never color alone.** Always a label and an icon.

Last reviewed: 2026-12-07
