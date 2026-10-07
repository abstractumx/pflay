---
name: aether-ops-design
description: Change the Business machine's design in the web app — add or edit a process card, its role-assigned steps, the operation or function it sits in — keeping every function × operation cell covered and every card complete. Use when a process must be added, changed or removed (often proposed by a business agent).
---

# Change the Business machine

The machine is structure and state only (ADR 0009): 10 functions × 7 operations (`apps/web/src/lib/matrix.ts`), the
process cards (`lib/ops/design/processes.ts`), their steps (`lib/ops/design/steps/{core,front,back}.ts`, server only),
the value chain (`lib/ops/design/chain.ts`) and the wheel (`lib/ops/wheel.ts`).

## A process

- Add it with `P(id, code, title, fn, op, scope, cadence, { … })` in the function's block of `processes.ts`. Code is
  `<FN>-<nn>`, the next free number. The card is complete: `purpose`, `inputs`, `outputs`, `owner` (an existing role:
  see `node agents/machine.mjs processes`), `sla`, `metric`, `kpis`, `controls`; `central: true` if HQ runs it.
- Events: `on` (what starts a run), `emits` (what every done run hands on, at least one) and `raises` (exceptions the
  run may raise when it closes), reusing existing event names (`node agents/machine.mjs events`). A per-event process
  needs an `on`; a new event needs a label in `chain.ts` and either a listener, an entry in `externalEvents` (it comes
  from outside) or in `outcomes` (it ends the flow). **Do not add new wiring without the owner.**
- Steps: at least 4, keyed by process id in the right steps file (`core`: gov, str, fin, rsk; check the file headers
  for the rest), each `s("Title", "Role", "What good looks like", "href:/business/plan")`. The link is optional and
  only ever an Aether screen (`/business/...`, `/trips/...`), never `agents/knowledge`.

## Then

```sh
cd apps/web && npm run check:ops   # cells covered, full cards, KPIs, ≥ 4 steps, event wiring, links, an owner at every branch
node ../../agents/check.mjs        # roster still covers every function
```

and `aether-verify-web`. Update `docs/developers/status-and-roadmap.md` (process count) and the process count in
`CLAUDE.md` if it changed, with a CHANGELOG line (`aether-docs-sync`).

Do not import anything from `agents/knowledge` into the app; do not add personal data to sample companies.
