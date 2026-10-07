# Status log

One entry per implementation, newest first, written by the `aether-pmo-update` skill in the same commit as the
change. Template:

```md
## YYYY-MM-DD · AE-### · Title — Stage
- **Changed:** what was built or fixed, in one or two lines (paths in backticks)
- **Verified:** the checks run and their result (or what failed, quoted)
- **Commit:** `[AE-###] Subject` (or "not committed: <why>")
- **Docs:** docs touched, or "none needed"
- **Next / risks:** what follows, what could slip
```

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
- **Changed:** `PMO/` (README, pipeline board, this log), agent `aether-pmo` with skill `aether-pmo-update`, standing
  rule in `CLAUDE.md` § Project management and `agents/CHARTER.md` (local commit + PMO update for every
  implementation). Board seeded from the git history, the roadmap and the working tree: AE-001…AE-021.
- **Verified:** `node agents/check.mjs`.
- **Commit:** not committed: the working tree also holds AE-005…AE-007 and AE-021 (uncommitted since `862da36`), and
  `CLAUDE.md`, the docs and the roster mix those changes with this one; the owner chooses how to commit them.
- **Docs:** `CLAUDE.md`, `agents/README.md`, `agents/CHARTER.md`, `agents/roster.json`,
  `docs/developers/status-and-roadmap.md`, `docs/README.md`, `docs/CHANGELOG.md`.
- **Next / risks:** commit the Review items; from here on every implementation lands with its PMO entry.

Last reviewed: 2026-10-08
