# 0016. Sphere map of the Business machine, drawn with three.js in the browser only

Status: Accepted
Date: 2026-10-08

## Context
The owner wanted to see the operating machine the way Obsidian shows a vault: every process ("task"), what it starts
and what starts it, how it sits across the seven branches, and who owns or approves it. The owner chose a 3D sphere
(orbit with the mouse) with processes as the nodes. The web app had no graph or 3D library: only `d3-geo` for the
server-rendered maps.

## Decision
- **`three` is added** (with `@types/three`), and used only in `app/business/map/SphereMap.tsx`, loaded with
  `next/dynamic` and `ssr: false`, so the route still prerenders and no WebGL runs on the server. `OrbitControls`
  comes from `three/examples/jsm`. No other graph library.
- **The graph is plain data** in `lib/ops/graph.ts`, client-safe and tested in Node (`check:wheel`):
  - 163 processes sit on an outer shell, one compact region per function (a Fibonacci sphere, each function taking
    the points nearest its centre)
  - dependencies are exactly the event wiring (a process's `emits` → every process `on` it; 217 today)
  - the seven branches sit on a small inner globe at their real `lonLat`, with their people around them
  - one agent hub floats above each function's region
- **Relations are computed for the selected node only**, from the live journal (`relationsOf()`): a process's lines go
  to the branches that run it (coloured by state), its owners and approvers, and its agent. This keeps the default
  view readable: hover lights a node's neighbours and dims the rest.
- Colours come from the theme tokens at runtime (`getComputedStyle`), by function tier. The legend and panel always
  show labels, never colour alone.

## Consequences
- About 600 KB of JavaScript is added, but only for `/business/map` (its own chunk).
- `npm run check:wheel` verifies the graph: every process, branch and person is a node, the dependency count matches
  the wiring, no edge points at a missing node, and positions sit on the shell and at the branches' coordinates.
- The scene honours `prefers-reduced-motion` (no auto-rotate, no pulsing) and is disposed on unmount.
