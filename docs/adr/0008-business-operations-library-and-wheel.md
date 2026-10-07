# 0008. Business operations: a static library, and process state on the Business Journey

Status: Accepted; the library part is amended by [0009](0009-agent-knowledge-outside-the-app.md) (the library and tools moved to `agents/knowledge`)
Date: 2026-10-07

## Context
The owner's company templates (functions, operations, SOPs, contracts, calculators, registers; a `samples/` folder that is deleted after import and never committed) had to become part of the Business sector (§5.17). They are large (hundreds of documents, mostly static text and tables) and the owner wants every branch's operations tracked and run in a loop (plan → schedule → run → record → measure → review). The Business Journey is already the single record of company operations, as the Journey Timeline is for a trip (0004).

## Decision
- The imported library is static app content in `apps/web/src/content/business/<function>/{processes,templates,articles,registers}.json` plus tool data in `content/business/tools/`. It is read on the server through `lib/ops/catalog.ts` (`server-only`); pages prerender with `generateStaticParams` and pass client components only the slice they need. Client code reads only `processes.index.json` (metadata, no bodies).
- Documents are not standalone items: each template, tool or register hangs off the process step (micro-operation) that uses it.
- The state of a process at a branch, its runs, step ticks, deviations and reviews are `Process` entries on the Business Journey (`OpEntry.event`, `procId`, `runId`). The operating matrix, the operations journal (the same log split by branch) and the operating wheel derive everything from it (`opsView()` in `lib/matrix.ts`, `wheel()` in `lib/ops/wheel.ts`). No separate operations store.
- Personal data found in the templates is not imported; copied third-party documents are not imported; tax and legal tools and templates carry a "verify / review with counsel" label.

## Consequences
- Matrix, journal, wheel, branch dossier, planner and action queue agree by construction.
- The library adds ~4 MB of JSON to the repository and ~400 prerendered pages; it changes only by re-running the import or editing the JSON.
- Company data is still sample data in memory. Where real company records live (CloudKit shared zone or a backend domain, with roles) remains open and needs its own ADR before real data.
