---
name: aether-verify-web
description: Verify a change to the Next.js web app (apps/web) — lint, type check, production build, the Business machine check, and a headless screenshot of the affected route. Use before reporting any web change as done.
---

# Verify the web app

```sh
cd apps/web
npm run lint          # eslint flat config; React Compiler rules flag setState called directly in an effect body
npx tsc --noEmit
npm run check:ops     # only if lib/ops, lib/matrix.ts or lib/business.ts changed
npm run build         # every route must prerender as static
```

All must pass. Report failures with their output; do not report "done" over a red check.

## See it

Start the dev server in the background (`npm run dev`, http://localhost:3000), then screenshot the route you changed:

```sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --force-dark-mode \
  --window-size=1440,1000 --virtual-time-budget=3000 --screenshot=out.png http://localhost:3000/<route>
```

Chrome does not exit on its own (the countdown interval keeps it alive): kill it once `out.png` appears. It will not lay
out narrower than ~500 px, so phone-width shots are cropped, not reflowed. Read the PNG and check it.

## Next 16 traps

- Read `apps/web/node_modules/next/dist/docs/` before Next-specific code; `params` / `searchParams` are async.
- Pages are server components exporting `metadata`; interactivity lives in a co-located `"use client"` component.
- Hydration: round computed SVG coordinates; start clock-based values in a client effect.
- Server-only modules (`lib/worldmap.ts`, `lib/ops/catalog.ts`, step files): import only their types in client code.
