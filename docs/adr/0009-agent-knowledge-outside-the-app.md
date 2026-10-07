# 0009. The Business machine holds structure and state; the imported know-how is agent knowledge

Status: Accepted
Date: 2026-10-07
Amends: [0008](0008-business-operations-library-and-wheel.md) (the library part)

## Context
0008 made the owner's imported templates (playbooks, document templates, registers, articles, 32 calculators and
tools) app content, with process steps linking to them. The owner's direction: Aether's Business sector is the machine
itself (the functions, operations and processes of a company and the wheel that runs them), and function agents with
their own skills will be assigned later. The templates are what those agents learn from and work with, not part of the
machine. The wheel must stay clean and fast, and every process must be defined the same way.

## Decision
- The imported library and the tools move to `agents/knowledge/business/` at the repository root. The web app does
  not import, compile or serve them; their pages (`/business/{templates,registers,library,tools}/[id]`) are removed.
- The machine is `lib/matrix.ts` + `lib/ops/design`: 10 functions × 7 operations, every cell holding at least one
  designed process (117 today). Every process has the same card (trigger, purpose, inputs, outputs, owner role, SLA,
  metric, KPIs, controls) and at least 4 role-assigned steps; a step may link only to an Aether screen.
  `npm run check:ops` enforces this.
- One cycle: every run of every process goes round the operating wheel, Plan → Schedule → Run → Record → Measure →
  Review → Archive. The per-process phase (Plan / Prepare / Execute / Control / Report / Improve) is removed.
- Archive closes an ended month (an `archive` entry on the Business Journey, `period: "YYYY-MM"`); runs started in an
  archived month are frozen.
- The event wiring between processes (`on` / `emits`) stays as a template for the agents; it is not extended here.

## Consequences
- About 330 fewer prerendered pages and no library JSON in the web bundle.
- KPIs are names only (per process and per operation) until measuring is built.
- The knowledge folder keeps paths from the old app layout; an agent that uses a tool must fix its imports.
- Company data is still sample data in memory; where it lives for real still needs its own ADR (unchanged from 0008).
