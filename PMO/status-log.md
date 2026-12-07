# Status log

One entry per implementation, newest first, written by the `pflay-pmo-update` skill in the same commit as the
change. Template:

```md
## YYYY-MM-DD · AE-### · Title — Stage
- **Changed:** what was built or fixed, in one or two lines (paths in backticks)
- **Verified:** the checks run and their result (or what failed, quoted)
- **Commit:** `[AE-###] Subject` (or "not committed: <why>")
- **Docs:** docs touched, or "none needed"
- **Next / risks:** what follows, what could slip
```

## 2026-12-07 · AE-037 · Public repo `abstractumx/pflay` on `master`, ODbL notice — Done
- **Changed:** the owner made the GitHub repo public, renamed it `abstractumx/pflay` and its default branch
  `master`. `.github/workflows/ci.yml` now runs on pushes to `master` (it still said `main`, so CI would have stopped
  running on pushes). CLAUDE.md, `.github/CONTRIBUTING.md` (clone URL, `cd pflay/apps/web`) and
  `docs/developers/status-and-roadmap.md` name the new repo and branch. The dev board's PUSHED events name the real
  upstream branch (`lib/dev/funnel.ts`, `view.ts`) instead of a hard-coded `origin/main`. With the repo public, the
  station directory gets its ODbL 1.0 notice and attribution to Trainline EU stations in
  `src/backend/app/data/NOTICE.md`, linked from the root README and CLAUDE.md. The local branch is renamed `master`,
  tracks `origin/master`, and `origin` points at `abstractumx/pflay`. The duplicate `main` on GitHub (created by the
  push of the three commits above after the rename) is deleted once `master` holds them.
- **Verified:** `npm run lint` and `npm run typecheck` clean; `GET /api/dev/board` answers 200; `node agents/check.mjs`
  passes; `make test` 76 passed.
- **Commit:** `[AE-037] Follow the public repo to abstractumx/pflay on master, add the ODbL notice`
- **Docs:** CLAUDE.md, CONTRIBUTING, status and roadmap, root README, CHANGELOG, new data NOTICE.
- **Next / risks:** the owner confirms Amtrak's GTFS terms (`[To complete]` in the NOTICE); the 4 Dependabot PRs
  address 14 alerts (3 critical) on `apps/web/package-lock.json`. The dev board's push history restarts with
  `origin/master`'s reflog (earlier pushes were recorded on `origin/main`).

## 2026-12-07 · AE-014 · iOS parity, slice 1: shared trip store and git-tree Journey Timeline — In progress
- **Changed:** `apps/ios/PFLAY/Core/Store/{TripStore,Derived}.swift` and `Core/Models/{Journey,SampleJourney,
  Schedule}.swift` port the web store and Journey model (the web sample trip node for node); the gate change B38 → B42
  is simulated once, in the store; new `Features/Journey/` (`JourneyView`, `JourneyRow`, `NodeDetailView`,
  `AddNodeSheet`, `TimeLedgerCard`) replaces the linear `Features/Timeline/` (removed, and dropped from
  `membershipExceptions` in `project.pbxproj`); Cost, Incidents and the Command Center's gate, alert banner and trip
  cost card read the store; tokens and components gain `aeSeparator`, `Motion.adaptive`, `FlowLayout`, `ChipButton`.
- **Verified:** `membershipExceptions` match all 30 README / `.gitkeep` files; clean build of 38 Swift files, 0 errors,
  0 Swift warnings; launched on the iPhone 17 Pro iOS 26.5 simulator; Command Center, the gate change from the store,
  the Journey tree and node detail all render; time cost reads `pricing`; Reduce Motion respected.
- **Commit:** `[AE-014] Port the trip store and git-tree Journey Timeline to iOS` (slice 1; the item stays In progress)
- **Docs:** CLAUDE.md § iOS Architecture, `docs/developers/{README,architecture,data-model,status-and-roadmap,
  ios-build-guide}.md` (AE-014 hunks; the AE-009 parts went with that commit), `apps/ios/README.md` and the folder
  READMEs, CHANGELOG (AE-014 line). Memory: `pflay-ios`.
- **Next / risks:** next slices: Events, Pack, Archive, declared sections, phase rail, free time, Services, Business;
  Stay, Insights, Atlas, Explore, Wallet and Profile still read sample data in the view; no `pflay://` URL deep links
  yet; no iOS test target, so `Derived.swift` matching the web's numbers is checked by hand. AE-035 (time ledger sums
  deleted nodes' waits) applies to `TimeLedgerCard.swift:14` here as on the web.

## 2026-12-07 · AE-029 · Value chain screen — Done
- **Changed:** new `apps/web/src/app/business/value-chain/` (`page.tsx`, `ValueChain.tsx`): business model switch,
  cases (one sale each) with a preview of what `advanceCase` will write, upsells from Propose, both chains stage by
  stage, deep link `#case=<id>`; `apps/web/src/lib/sectors.ts` adds Value chain (VC) to the Business Operate group
  after the Operating matrix, with its open-case count. The seeded case entries on the Business Journey resolve now.
- **Verified:** `npm run lint`, `npm run typecheck`, `npm run build` (228 pages), `check:ops` (759 steps, 337 KPIs)
  and `check:wheel` pass; screenshots show `/business/value-chain` and the Business Journey case links resolving (no
  more 404); no console errors.
- **Commit:** `[AE-029] Add the value chain screen and link case entries to it`
- **Docs:** CLAUDE.md (SubNav Operate list, Business paragraph), `docs/developers/status-and-roadmap.md` (route row),
  `docs/developers/data-model.md` (Value chain paragraph), CHANGELOG (AE-029 line only). Memory: `pflay-web`
  (deep-link screenshots over CDP, `localhost` not `127.0.0.1`).
- **Next / risks:** AE-031 (Business pages scroll sideways on phones) applies to this page too; the SEC-06.10 code is
  used twice (Functions and Triage), logged in AE-036.

## 2026-12-07 · AE-032 · Backend moved to `src/backend/` — Done
- **Changed:** committed with AE-009 (git records the move as 117 renames from `backend/` to `src/backend/`, plus
  AE-009's 29 new files, so the two cannot be split). Same paths as logged on 2026-12-04: CI
  (`.github/workflows/ci.yml`), `.gitignore` (`src/backend/media/`), `infra/docker/compose.yml`, the backend agent,
  `pflay-verify-backend` (reviewer S5: `cd ../../apps/web`), `agents/README.md`, `apps/web/src/lib/api.ts` and the dev
  board (`lib/dev/{git,funnel,view}.ts`) name the new path.
- **Verified:** all 117 moved files present, 29 new; CI and config name `src/backend`; `make test` 76 passed from
  `src/backend`; `make openapi` + `npm run api:types` consistent; web `npm run typecheck` passes.
- **Commit:** `[AE-009] [AE-032] Add trip domains, move the backend to src/backend` (one commit with AE-009).
- **Docs:** ADR 0019 and its index line, path edits in CLAUDE.md, root README, `docs/developers/{README,architecture,
  data-model,status-and-roadmap}.md`; CHANGELOG line of 2026-12-04 (committed with AE-033).
- **Next / risks:** the dev board credits a commit to the first `[AE-###]` of its subject only (`itemOfSubject`,
  `apps/web/src/lib/dev/git.ts:30`), so this commit shows as AE-009's and AE-032 gets no Ship / Operate parcel;
  `git log --grep AE-032` still finds it (a `pflay-web` change if every id should count). `src/frontend/` is empty;
  moving `apps/web` there is not decided.

## 2026-12-07 · AE-009 · FastAPI trip domains: trips, live_status, incidents, costs — Done
- **Changed:** `src/backend/app/domains/{trips,live_status,incidents,costs}/`, `integrations/{status,fx}.py` with
  labelled sandboxes in `integrations/mock/`, the in-process worker `workers/live_status.py` and migration
  `73f3245b958d_trip_segments` (`trip_segments`: identifiers only, deleted on request or 12 h after arrival, no trip
  table); 16 routes on 14 paths; incidents and costs store nothing (receipts read in memory, photos refused). ADR 0018,
  accepted by the owner on 2026-12-07 ("Accept and commit"); charter §3, `pflay-guardrails` rows 1 and 4 and CLAUDE.md
  name it. Contract and web types regenerated. Reviewer (`pflay-reviewer`) fixes applied: S1 purge runs with polling
  off, S2 test dates count from today (CI would have gone red on 2027-03-11), S3 booked-train feed labelled by its
  seller before the feed answers, S5 verify-skill `cd ../../apps/web`, N3 auth on the rates route.
- **Verified:** `make test` 76 passed (75 + a new test that ended segments are deleted with polling off); fresh-DB
  `alembic upgrade head`, round trips and `alembic check` clean, single head `73f3245b958d`; `make openapi` +
  `npm run api:types` consistent (N3 added an optional `x-dev-user` header to `GET /v1/costs/rates`, both files
  regenerated); web `npm run typecheck` passes; `node agents/check.mjs` passes. At close-out: `trip_segments` columns
  match guardrail row 1, no secrets in the diff (`.env.example` holds dev placeholders only).
- **Commit:** `[AE-009] [AE-032] Add trip domains, move the backend to src/backend`
- **Docs:** ADR 0018 and its index line; CLAUDE.md (data residency, Backend, Planned next), root README,
  `agents/CHARTER.md`, `docs/developers/{README,architecture,data-model,status-and-roadmap}.md`, `ios-build-guide.md`
  §14.1 only, `src/backend/.env.example`, CHANGELOG (AE-009 line only; the AE-014 and AE-029 hunks of the same files
  stay for their commits). `status-and-roadmap.md` also carries AE-033's `searchDates` note, which waited for this
  commit. Memory: `pflay-backend`, `pflay-reviewer`, `pflay-docs`.
- **Next / risks:** no client calls the trip domains yet: AE-010 (web) waits on AE-016 (Sign in with Apple); AE-012
  (email trip import) no longer waits on anything; AE-013 needs the owner's provider key. Review follow-ups are AE-034
  (N1, N2, N4–N10; N10, a possible log of ticket fields, touches guardrail row 1 and is worth taking first) and AE-035
  (N11). ADR 0018's data protection asks are noted on AE-020. Docs drift found by `pflay-docs` is AE-036.

## 2026-12-04 · AE-033 · Explore search dates slide forward once past — Done
- **Changed:** new `apps/web/src/lib/searchDates.ts` (`futureDate()`): a search date in the past moves to two weeks
  from today, keeping its distance from the sample trip day. Used at search time in `explore/Explore.tsx` (flights,
  cars, events), `explore/hotels/HotelSearch.tsx`, `explore/Trains.tsx` and `services/art/ArtSector.tsx`; the form
  shows the date searched. First step towards live partners (Duffel and Ticketmaster reject past dates).
- **Verified:** `npm run lint`, `npm run typecheck` and `npm run build` clean; headless screenshot of `/explore`
  shows Depart 18/12 and 8 sandbox offers dated 18 Dec.
- **Commit:** `[AE-033] Slide past search dates forward in Explore and Art`
- **Docs:** CHANGELOG; the `status-and-roadmap.md` note is written but waits with AE-009 / AE-032 (that file
  carries their uncommitted edits).
- **Next / risks:** the owner creates a Duffel test token and a Ticketmaster key in `src/backend/.env` (AE-013);
  neither adapter has run against the live API yet.

## 2026-12-04 · AE-032 · Backend moved to `src/backend/` — Review
- **Changed:** the owner moved `backend/` to `src/backend/`; the move had rewritten 65 files to import
  `srs.backend.app…` (no such package). Imports are back to `app.…`, the venv is rebuilt, `make openapi` writes to
  `../../shared/…`, CI, `CLAUDE.md`, the developer docs, the backend agent, its verify skill and memory, the web
  error texts and the dev board (`lib/dev/git.ts`, `funnel.ts`) name the new path. `.env.example` lists the Uber,
  Lyft and geocoder keys and says which modes are sandbox only.
- **Verified:** `make test` 75 passed; `make openapi` + `npm run api:types` leave the contract and web types
  unchanged; `make dev` serves and Explore fills with sandbox offers.
- **Commit:** not committed: the moved folder carries AE-009's uncommitted files (waiting for the owner on ADR
  0018), so git cannot record the move without them.
- **Docs:** ADR 0019, architecture, developer README, data model, status and roadmap, CHANGELOG.
- **Next / risks:** CI on GitHub will fail if the move is pushed without these fixes; `src/frontend/` is empty and
  moving `apps/web` there is not decided.

## 2026-11-19 · AE-030 · Time cost priced through `pricing` — Done
- **Changed:** `apps/web/src/app/trips/cost/CostDashboard.tsx` read `rates` / `tripType` (the editable Profile values)
  for the dashboard's time-cost line, so after archiving it followed Profile edits and kept ticking; it now reads
  `pricing` and shows the frozen figure once archived, as the archive report does. `components/FreeTime.tsx` gap cards
  read `pricing` too. Every other screen already did (Journey, Incidents, Archive, Insights).
- **Verified:** `eslint` on both files and `tsc --noEmit` clean; `/trips` and `/trips/cost` answer 200 on the dev
  server. Found by `pflay-ios` while porting the store (the iOS port uses `pricing`).
- **Commit:** `[AE-030] Price time cost through pricing on the cost dashboard and free time`
- **Docs:** none needed (the rule is already in CLAUDE.md and the developer guide).
- **Next / risks:** none.

## 2026-11-19 · AE-028 · Docs drift fixes — Done
- **Changed:** docs only. GitHub repo named `abstractumx/masterpolo` (was `aether`) in CLAUDE.md, CONTRIBUTING (clone
  URL, `cd masterpolo/apps/web`) and the roadmap; `routeGlobe()` placed in `lib/routeglobe.ts` (served by `/api/globe`)
  in CLAUDE.md and the developer guide; build comments no longer claim every route is static; Node 20.9+; developer
  guide gains `check:wheel` and `three`; data model caught up with AE-025 / AE-027 (JourneyNode `weather`, `train`,
  `companyPaid` / `chargeTo`, store setters, `walletHome`, full `OpEvent` list, value-chain cases, step `mode`,
  `projectPoints`, `lib/dev`); kickstarted no longer says web and iPhone share the sectors; root README and
  `infra/README.md` place CI in `.github/workflows/`; "an PFLAY" → "a PFLAY" in the whitepaper and roadmap.
- **Verified:** every claim checked against the code, git and the last build's manifests by `pflay-docs`; diff read at
  close-out; `npm run check:ops` passes (163 processes). No guardrail touched (docs only, no investor figure changed).
- **Commit:** `[AE-028] Fix docs drift: repo name, routeGlobe location, data model`
- **Docs:** CLAUDE.md, README.md, .github/CONTRIBUTING.md, docs/README.md, docs/developers/{README,data-model,
  status-and-roadmap}.md, docs/investors/{whitepaper,one-pager}.md, docs/kickstarted/README.md,
  docs/business/README.md, infra/README.md, docs/CHANGELOG.md, PMO/README.md.
- **Next / risks:** drift left in files other agents are editing right now goes into their close-outs:
  `architecture.md:78` (route preview in `worldmap.ts`), `ios-build-guide.md:798` (same, and its date). Found a code
  bug: seeded value-chain cases on the Business Journey link to `/business/value-chain`, which does not exist → AE-029.
  Owner's call: the whitepaper's "As of 2026-10-07" status and kickstarted's "As of 2026-10-08" are true but omit
  SHELBY, Wallet portfolios, the KPI dashboard and CI.

## 2026-11-16 · AE-027 · Development sector — Done
- **Changed:** new web sector `/development` (SEC-07; Profile moves to 08) porting the trading bot's Development page:
  Funnel (day clock, quarter calendar, CI/CD wheel with every `AE-###` item and live phase clocks, track table, event
  log), DevOps players (`#agent=`, status update, Agent Sphere on a 2D canvas), Agents at work, Project board, Status
  log, Agent memory, Budget, and a status bar on every page. One read-only route `GET /api/dev/board`
  (`apps/web/src/lib/dev/*.ts`) reads git, `PMO/`, the agent team and `~/.claude/projects`; 404 in production unless
  `PFLAY_DEVBOARD=1`. Same session: agent team re-checked and re-run (backend, iOS, docs, PMO, business coordinator
  health checks), backend `.venv` rebuilt after the repo moved from `~/Desktop` (its scripts pointed there), the iOS
  agent's memory note moved from `backend/.claude/` into `.claude/agent-memory/pflay-ios/`.
- **Verified:** `npm run lint`, `npx tsc --noEmit`, `npm run build` (227 pages, `/api/dev/board` dynamic),
  `check:ops`, `check:wheel`, `node agents/check.mjs`, `make test` (51 passed); production server answers the route
  404, dev 200; headless screenshots of all seven pages; live run seen on the funnel (AE-027 in Review with
  `pflay-reviewer` running). `pflay-reviewer` found 1 blocker and 2 bugs — status shown by color alone in the status
  bar and agent chips, `git status` taking `index.lock` on every poll, untagged runs billed to the next item — plus
  price nits (Opus 4 / 4.1, fast mode); all fixed and rechecked.
- **Commit:** `[AE-027] Add the Development sector, a live dashboard of how PFLAY is built`
- **Docs:** ADR 0017, `docs/adr/README.md`, `docs/developers/architecture.md`, `status-and-roadmap.md`,
  `design-system.md`, `docs/developers/README.md`, `docs/CHANGELOG.md`, `CLAUDE.md`.
- **Next / risks:** the owner's push (5 commits; CI has never run on GitHub). Owner's calls: `next dev` listens on
  every interface, so the board is readable on the local network (`next dev -H 127.0.0.1` keeps it local); the
  Development tab also shows in production builds, where it only says it is unavailable. Docs drift found by
  `pflay-docs` (repo named `abstractumx/aether` in docs vs remote `abstractumx/masterpolo`, CONTRIBUTING clone path,
  `routeGlobe()` placed in `lib/worldmap.ts`, stale "Last reviewed" dates) is not fixed here. ETD / EBD stay blank
  until the board gets an Estimate column. Next on the board: AE-009.

## 2026-10-28 · AE-015 · CI — Done
- **Changed:** `.github/workflows/ci.yml` with two jobs on every push to `main` and every PR: web (lint, `npm run
  typecheck`, `check:ops`, `check:wheel`, `agents/check.mjs`, build) and backend (`make test`, then `make openapi` +
  `npm run api:types` must leave no diff). New script `typecheck` in `apps/web/package.json` (`next typegen && tsc
  --noEmit`): on a fresh clone `tsc` failed on `LayoutProps`, a route type Next generates into `.next/`.
- **Verified:** on a fresh clone of `HEAD` in a scratch folder: `npm ci`, lint, `next typegen` + `tsc`, `check:ops`,
  `check:wheel`, `agents/check.mjs`, `npm run build`, `make install`, `make test` (51 passed), contract regenerated with
  no diff. Workflow YAML parses. Not yet run on GitHub: the push waits for the owner (remote not reachable, `gh` login expired).
- **Commit:** `[AE-015] Add CI for the web app, backend and agent checks`
- **Docs:** `CLAUDE.md`, `.github/CONTRIBUTING.md`, `docs/developers/README.md`, `docs/developers/status-and-roadmap.md`,
  `docs/CHANGELOG.md`.
- **Next / risks:** first real run happens on the next push; iOS is not in CI (needs a macOS runner with Xcode 26.5);
  no web test runner yet. Next on the board: AE-009 (trip domains in the backend).

## 2026-10-28 · AE-026 · Local emergency number 118 — Done
- **Changed:** `apps/web/src/lib/emergency.ts`: Italy's local emergency number is 118, covering "Ambulance · medical
  emergency" (118 does not reach police or fire, so the label changed with it). The demo still never dials.
- **Verified:** `npx tsc --noEmit`, `npm run lint` pass; `/trips/emergency` renders "Call 118".
- **Commit:** `[AE-026] Set the local emergency number to 118`
- **Docs:** none needed (sample data; the iOS guide's 112 is a generic example).
- **Next / risks:** 112 remains Italy's single number for police and fire; consider listing both.

## 2026-10-28 · AE-025 · Rename to PFLAY, and commit the Review items — Done
- **Changed:** product renamed from Aether to PFLAY in 151 files: app titles, iOS project `PFLAY.xcodeproj` and targets,
  bundle ids `app.pflay.*`, backend package `pflay-backend` and `pflay.db`, agents and skills `pflay-*`, docs and investor
  papers. Same commit lands the Review items AE-005, 006, 007, 008, 021, 022, 023, 024 on the owner's go-ahead.
- **Verified:** `make test` (51 passed), `make openapi` + `npm run api:types`, `npm run lint`, `npx tsc --noEmit`,
  `npm run build`, `npm run check:ops`, `npm run check:wheel`, `node agents/check.mjs`, iOS simulator build and launch
  (`app.pflay.ios`); web title reads "Command Center · PFLAY".
- **Commit:** `[AE-025] Rename the product to PFLAY and land the Review work`
- **Docs:** every doc renamed; `docs/CHANGELOG.md` line added.
- **Next / risks:** the GitHub remote (`abstractumx/masterpolo`) was not found and the `gh` login has expired, so the push
  waits for the owner to log in; docs still name the repo `abstractumx/aether`.

## 2026-10-08 · AE-024 · KPIs measured and a KPI dashboard — Review
- **Changed:** `apps/web/src/lib/kpis.ts` (catalogue of all 337 KPIs: unit, direction, target, band; 18 live readers on
  the stores, deterministic labelled sample series for the rest), `apps/web/src/components/kpi.tsx` (sparkline, trend
  chart with hover, value by branch, `KpiList`), `apps/web/src/app/business/kpis/` (dashboard: filters, scorecards,
  full list, detail `#kpi=`). Operations get six headline KPIs (`lib/matrix.ts`); the function KPIs tab, the process
  page, the matrix and the wheel's Measure stage show values; nav row in `lib/sectors.ts`; `check:ops` checks every KPI
  has a definition and reads a value.
- **Verified:** `npm run lint`, `npx tsc --noEmit`, `npm run build` (218 pages), `npm run check:ops`, `npm run check:wheel`
  pass; headless screenshots of `/business/kpis`, `#kpi=operating-margin`, `#kpi=okr-progress` and
  `/business/functions/fin#tab=kpis`.
- **Commit:** not committed: the KPI work builds on the uncommitted Business machine and approvals work (AE-006, ADR
  0014), and `lib/matrix.ts`, `lib/sectors.ts`, `wheel.ts`, `check-ops.mjs`, the process page and the docs hold other
  uncommitted items. The owner chooses how to commit them.
- **Docs:** ADR 0015, `docs/adr/README.md`, `docs/developers/architecture.md`, `status-and-roadmap.md`, `data-model.md`,
  `docs/CHANGELOG.md`, `CLAUDE.md`.
- **Next / risks:** targets are sample values (make them editable, recorded on the Business Journey); connect real
  sources (accounting, CRM, HR, ITSM) through the backend to turn sample KPIs live; live KPIs have history only where
  the records give it (OKR progress, budget variance by quarter).

## 2026-10-08 · AE-023 · SHELBY, voice morning assistant — Review
- **Changed:** `apps/web/src/lib/shelby.ts` (the brief, derived from the trip and business stores: greeting, Next 3,
  Today, a check per branch) and `apps/web/src/components/Shelby.tsx` (orb and panel, opens once each morning or on
  `#shelby`, speech synthesis preferring on-device voices, one natural female voice, best-quality voice first, push-to-talk commands), mounted in
  `apps/web/src/components/AppShell.tsx`. Writes no record.
- **Verified:** `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm run check:ops`, `npm run check:wheel` pass;
  headless screenshot of `/trips#shelby` with the panel open. Voice output not heard (no audio in the headless check).
- **Commit:** not committed: Shelby reads `ops.pending` from the uncommitted approvals work (ADR 0014), so it cannot
  build on its own at `HEAD`; `CLAUDE.md`, `docs/CHANGELOG.md`, `status-and-roadmap.md` and this board also hold other
  uncommitted items. The owner chooses how to commit them.
- **Docs:** `CLAUDE.md`, `docs/developers/status-and-roadmap.md`, `docs/CHANGELOG.md`.
- **Next / risks:** iOS parity (`AVSpeechSynthesizer`, a morning notification); a cloud voice would send company data
  out and needs the owner's decision first; browsers block speech until a tap, so the morning panel cannot talk by itself.

## 2026-10-08 · AE-022 · Personal / Business view, Command Center as the hub — Review
- **Changed:** one Personal / Business switch (`lens` in `lib/store.tsx`, `useLens()` in `lib/lens.tsx`,
  `components/LensSwitch.tsx` in the sidebar and HUD bar); sector config moved to `lib/sectors.ts` and read by the
  sidebar, `SubNav` and the new Command Center hub `components/Oculus.tsx` (both sides, then every sector with its live
  figures). Action queue, Cost, Journey timeline, Wallet, Services, Insights and Explore follow the view; Business,
  Gaming and Connect pages force their side; spend added in the Personal view is marked personal; `tagTrip` moves the view.
- **Verified:** `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm run check:ops`, `npm run check:wheel` pass;
  headless screenshots of `/trips` (Business view) and `/services/gaming` (Personal view).
- **Commit:** not committed: every file touched (store, SubNav, Command Center, Cost, Wallet, Services, Explore, docs,
  `CLAUDE.md`) already holds uncommitted AE-005…AE-008 / AE-021 work; the owner chooses how to commit them.
- **Docs:** `CLAUDE.md`, `docs/developers/status-and-roadmap.md`, `docs/developers/data-model.md`, `docs/CHANGELOG.md`.
- **Next / risks:** iOS parity (a view switch on the five tabs); the sample trip has no personal spend, so the Personal
  Cost view starts empty until something is added in it.

## 2026-10-08 · AE-008 · PMO and the per-implementation rule — Review
- **Changed:** `PMO/` (README, pipeline board, this log), agent `pflay-pmo` with skill `pflay-pmo-update`, standing
  rule in `CLAUDE.md` § Project management and `agents/CHARTER.md` (local commit + PMO update for every
  implementation). Board seeded from the git history, the roadmap and the working tree: AE-001…AE-021.
- **Verified:** `node agents/check.mjs`.
- **Commit:** not committed: the working tree also holds AE-005…AE-007 and AE-021 (uncommitted since `862da36`), and
  `CLAUDE.md`, the docs and the roster mix those changes with this one; the owner chooses how to commit them.
- **Docs:** `CLAUDE.md`, `agents/README.md`, `agents/CHARTER.md`, `agents/roster.json`,
  `docs/developers/status-and-roadmap.md`, `docs/README.md`, `docs/CHANGELOG.md`.
- **Next / risks:** commit the Review items; from here on every implementation lands with its PMO entry.

Last reviewed: 2026-11-16
