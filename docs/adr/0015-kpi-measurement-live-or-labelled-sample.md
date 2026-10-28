# 0015. KPIs are measured from one catalogue: live from records, else a labelled sample

Status: Accepted
Date: 2026-10-08
Amends: [0008](0008-business-operations-library-and-wheel.md) (Measure stage), [0009](0009-agent-knowledge-outside-the-app.md) (KPIs on the process card)

## Context
The Business machine named its KPIs: headline KPIs on each of the ten functions, KPIs on each of the seven operations
(two or three each) and at least two on each of the 163 process cards, 337 distinct KPIs in all. None had a value: the
function page said "names only · not measured yet" and the process card "KPIs · not measured yet". The owner asked for
every KPI to be wired and for a KPI dashboard, not a list of descriptions.

PFLAY holds the data for only some of them. The Business Journey, plan, budgets, contracts, assets and the trip give
coverage, overdue runs, milestones, OKR progress, budget variance, missed notices and renewals, overdue services,
approvals and deviations. Margin, cash, NPS, DSO, uptime, time to hire and the rest live in accounting, CRM, HR and IT
systems that are not connected.

## Decision
- **One catalogue** (`lib/kpis.ts`): every KPI named anywhere in the machine gets one definition with a unit, a
  direction (higher or lower is better), a target, a band around it, and whether branches add up (`sum`) or the KPI
  is group-only (`group`). Definitions come from an explicit table for headline and ambiguous KPIs, then from naming
  rules. `npm run check:ops` fails if a KPI matches neither.
- **Two sources, always labelled.** *Live* KPIs (18 today) are computed when they are read, from the stores, per branch
  and for the group. Every other KPI is a deterministic *sample* series (12 months, per KPI × branch, mostly near
  target) until its source is connected. The UI tags each value Live or Sample, and the dashboard counts both. A sample
  value is never presented as measured.
- **Status from the definition**: on target, near (within half a band) or off target, shown with an icon and a label;
  no data when a live KPI has nothing to read yet.
- **Where it shows**: the KPI dashboard `/business/kpis` (filters by branch, function, operation, status and source;
  function and operation scorecards; the full list, off target first; a detail view `#kpi=<slug>` with the trend, the
  value at each branch, how it is measured and which processes measure it). The function workspace's KPIs tab, the
  process page and the wheel's Measure stage read the same catalogue.
- **Operations get six headline KPIs each**, picked from their own processes' KPIs (Revenue growth stays on Sales &
  marketing as before, measured by a process outside it).

## Consequences
- Every KPI has a value, target, status and trend, and the dashboard says which are real.
- Connecting a source turns a KPI from sample to live: add a reader to `live` in `lib/kpis.ts` (later, from the
  backend). The definition, target and UI stay as they are.
- Targets and bands are sample values for the owner to set. A later change can make them editable, recorded on the
  Business Journey like any other change to the machine.
- Live readings follow the store, so they change as runs, triage and plan items are recorded.
