---
name: recurring-drift
description: Where PFLAY doc drift keeps appearing (claims copied across several docs, rename artifacts, stale command comments) and how to check it
metadata:
  type: project
---

One code fact is usually repeated in 3–5 docs (CLAUDE.md, docs/developers/README.md, architecture.md, data-model.md,
ios-build-guide.md). When one copy is wrong, `git grep` the symbol and fix or report every copy.

Seen so far:
- Module moves leave old paths behind (e.g. `routeGlobe` moved to `lib/routeglobe.ts`, docs kept `lib/worldmap.ts`).
- The Aether → PFLAY rename left "an PFLAY" (should be "a PFLAY") and the old repo name; grep both after any rename.
- Comments next to commands go stale (`npm run build` "all routes static"; check `.next/prerender-manifest.json`
  against `app-path-routes-manifest.json` instead of running a build while others work).
- "Last reviewed" dates lag commits that only renamed text; `git log --after=<date> -- <doc>` finds them.
- GitHub can't be queried from the sandbox (gh unauthenticated); `git remote -v` is the source for the repo name.

**Why:** AE-028 audit (2026-11-19) found all of these at once; they come from edits that update one doc only.
**How to apply:** on any doc task, grep the touched symbol across all docs before closing; report copies in files
outside the task's scope instead of editing them.
