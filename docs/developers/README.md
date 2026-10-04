# Developer guide

Aether is a travel app with two clients (a Next.js web app and a SwiftUI iPhone app) and a planned Python backend. Both clients run today on sample data; there is no backend code yet. Start the web app, read [architecture.md](architecture.md), then the spec section for the screen you are touching.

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
| `apps/web/` | Next.js 16 web app, current focus | All screens on sample data |
| `apps/ios/` | SwiftUI iPhone app, same screens | All screens on sample data |
| `apps/host-web/` | Property-side inbox for the Stay Channel (§5.11) | README only; stack not chosen |
| `backend/` | Python / FastAPI, Postgres, Redis | Folder skeleton with READMEs per domain |
| `shared/api-contracts/` | OpenAPI spec shared by all clients | README only |
| `infra/` | Docker for local services, CI pipelines | README only |
| `docs/` | This whitepaper and ADRs | |

## Web app

Requires Node 20+.

```sh
cd apps/web
npm install
npm run dev        # http://localhost:3000, / redirects to /trips
npm run lint       # eslint flat config, includes React Compiler rules
npx tsc --noEmit   # type check
npm run build      # every route prerenders as static
```

Stack: Next.js 16 (App Router, Turbopack), React 19 with the React Compiler, TypeScript, Tailwind v4, `lucide-react`. No test runner yet.

**Next 16 is not the Next.js you may know.** `params` and `searchParams` are async and `next lint` is gone. Read `apps/web/node_modules/next/dist/docs/` before writing Next-specific code (see `apps/web/AGENTS.md`).

Conventions:

- One route per screen under `src/app/`. The page is a server component that exports `metadata`; its interactive part is a co-located `"use client"` component (for example `trips/CommandCenter.tsx`).
- All trip state goes through the store (`src/lib/store.tsx`, `useTrip()`). Pages derive figures from timeline nodes and write events with `addNode(...)`. See [data-model.md](data-model.md).
- Sample data uses fixed time strings so server and client render the same markup. Anything clock-based starts in a client effect.
- **Times and ETAs come from `src/lib/schedule.ts` only.** Never type a time or ETA into a page; import it. Apple Maps links come from `appleMaps(to, mode, from)` there.
- Every total skips `deleted` nodes. Read prices through the store's `pricing`, not `rates`.
- When reading `<input type="file">`, copy the `FileList` into an array before clearing the input; a deferred state updater would read an empty list.
- Computed SVG coordinates are rounded. Unrounded trigonometry differs between server and browser and breaks hydration.
- Use the theme tokens and component classes in `globals.css`, never raw colors.

Headless screenshot (kill Chrome once the PNG appears; it won't exit by itself):

```sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --force-dark-mode \
  --window-size=1440,1000 --virtual-time-budget=3000 --screenshot=out.png http://localhost:3000/trips
```

## iOS app

Requires Xcode with the iOS 26.5 simulator. Deployment target iOS 18, Swift 5 language mode.

```sh
cd apps/ios
xcodebuild -project Aether.xcodeproj -scheme Aether -sdk iphonesimulator \
  -destination 'platform=iOS Simulator,name=iPhone 17 Pro,OS=26.5' -derivedDataPath build build
xcrun simctl boot "iPhone 17 Pro"
xcrun simctl install booted build/Build/Products/Debug-iphonesimulator/Aether.app
xcrun simctl launch booted app.aether.ios
```

The project file is hand-written and uses a file-system-synchronized group: any `.swift` file under `apps/ios/Aether/` compiles with no project edits. **Every `README.md` or `.gitkeep` inside `Aether/` must be listed in `membershipExceptions`** in `project.pbxproj`, or duplicate resource names break the build.

Full specification: [ios-build-guide.md](ios-build-guide.md).

Layout: `App/` (entry point, five tabs), `DesignSystem/` (tokens, components, haptics), `Core/Models/` (models and `SampleData`), `Features/<Screen>/`. Respect `accessibilityReduceMotion` in any repeating animation.

## Rules that are not negotiable

- **Personal data never goes to Aether's servers.** Timeline, documents, notes, encounters and expenses live in the user's iCloud (CloudKit private database). See [ADR 0002](../adr/0002-icloud-data-residency.md).
- **The emergency line never dials or opens FaceTime in the demo.** Real calls go through the system Phone app only (§5.14).
- **Declared sections (Medical, Kids, Pets, Weapons) store what the user enters, nothing more.** No diagnosis, no dose suggestions, no weapon instructions (§5.13).
- **Status is never color alone.** Always a label and an icon.

Last reviewed: 2026-10-04
