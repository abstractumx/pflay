---
name: ops-calculator
description: Run the owner's business calculators (pricing, margin cascade, 5-year P&L, runway, DCF/NPV/IRR, WACC, valuation, Italian tax and payroll, sales plan, software estimate…) from the command line. Use when a process step needs a figure computed rather than estimated.
---

# Run a calculator

The calculators are TypeScript in `agents/knowledge/business/tools/src/` (formulas from the owner's guides and
workbooks). Run them; never redo the arithmetic by hand.

```sh
node agents/knowledge/business/tools/run.mjs list [fn]          # id, function, title, [disclaimer]
node agents/knowledge/business/tools/run.mjs show <id>          # inputs: key, kind, default, label, hint
node agents/knowledge/business/tools/run.mjs run <id> '{"cash":120000,"out":40000}'
node agents/knowledge/business/tools/check.mjs                  # golden checks against the owner's worked examples
```

`run` starts from each input's default and overrides with your JSON. `lines` inputs take an array of rows with the
columns `show` lists.

## Rules

- **Say which inputs are real and which are defaults.** Defaults are the owner's worked examples, not company data.
  A result built on defaults is an example and must be labelled so.
- **Pass the disclaimer on.** Tools marked `tax`, `legal` or `finance` print "verify / review with counsel"; keep it
  in whatever you write.
- **Show inputs with the result** (the runner prints them) so the owner can check them.
- If `check.mjs` fails, do not use the failing tool: report it.
- The six custom tools (incorporation kit, template filler, register table…) live in `tools/components/` as React
  screens from the old app and do not run here. Use their data in `tools/data/` and the templates instead.
- Need a calculation that does not exist? Say so and propose it; do not ship a formula of your own as if it were the
  owner's.
