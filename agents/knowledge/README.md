# Agent knowledge

Know-how for the function agents that will run the Business machine. This folder is **not part of the app**: the web
app does not import, compile or serve anything here. The machine itself (functions, operations, the 117 processes and
the operating wheel) lives in `apps/web/src/lib/ops` and `apps/web/src/lib/matrix.ts`; see
[ADR 0009](../../docs/adr/0009-agent-knowledge-outside-the-app.md).

## Layout

`business/<function>/` — one folder per function (`gov`, `str`, `fin`, `rsk`, `tec`, `rnd`, `mks`, `hro`, `tax`; Operations
has no folder of its own), imported once from the owner's company templates:

| File | What it holds |
| --- | --- |
| `playbooks.json` | How-to procedures (80 in total), with steps and the source text |
| `templates.json` | Document templates with fill-in fields (79); Italian-law documents keep Italian text |
| `registers.json` | Tables such as the KPI library, decision log, tax calendar (126) |
| `articles.json` | Reference articles (93) |

`business/library.index.json` lists all of them (id, function, title, language, size).

`business/tools/` — the 32 calculators and custom tools (pricing, margin cascade, 5-year P&L, runway, DCF / NPV / IRR,
WACC, valuation, Italian tax and payroll, SRL incorporation kit…): `src/` formulas, `components/` the React screens they
had in the app, `data/` their data. `run.mjs` runs the calculators from the command line (`list [fn]`, `show <id>`,
`run <id> '{json}'`) and `check.mjs` runs the golden checks against the owner's worked examples; both map the old app
alias `@/lib/ops/tools` to `src/` and load TypeScript with the `jiti` installed in `apps/web`. The React screens in
`components/` still import the old app layout and do not run here.

The agents that use this folder, their skills and their rules: [../README.md](../README.md).

## Rules

- No personal data and no copied third-party documents: they were not imported and must not be added.
- Tax and legal content stays labelled "verify / review with counsel"; nothing here is advice.
- Figures are worked examples from the owner's files, not company data.
