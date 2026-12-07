# Agents

PFLAY has two teams of AI agents, all running as Claude Code subagents in this repository today:

- **Engineering** builds PFLAY itself (web, backend, iOS, docs, review) and tracks its delivery (PMO). They change
  code; the PMO agent changes only `PMO/` and commits each finished implementation.
- **Business** runs the Business machine (Business sector, spec §5.17): one agent per function plus a coordinator.
  They read the machine and the owner's know-how, plan and prepare process runs, draft documents and compute
  figures. They never change app code, and the owner records outcomes in the app.

Every agent follows [CHARTER.md](CHARTER.md). Why it is set up this way: [ADR 0010](../docs/adr/0010-ai-agent-team.md).

## Tree

```
agents/                          the organisation (this folder; not part of the app)
├── README.md                    this page: roster, tree, how to use
├── CHARTER.md                   rules every agent follows (sources of truth, guardrails, memory, limits)
├── roster.json                  machine-readable roster: id, team, function, roles, skills
├── check.mjs                    keeps roster, role files, skills, memory and the machine in step
├── machine.mjs                  read-only CLI over the Business machine (functions, cards, steps, events, roles, overdue)
├── knowledge/business/          the owner's know-how per function (ADR 0009): playbooks, templates, registers,
│   │                            articles, calculators
│   └── tools/run.mjs, check.mjs run the calculators / their golden checks
└── out/<agent-id>/              drafts and packs the agents write (git-ignored)

.claude/                         what Claude Code loads
├── agents/<id>.md               each agent's role: frontmatter (name, description, tools, skills, memory) + prompt
├── skills/<skill>/SKILL.md      the skills, assigned to agents in their frontmatter
└── agent-memory/<id>/MEMORY.md  each agent's project memory (index + one file per memory), committed
```

## Roster

### Engineering

| Agent | Role | Scope | Skills |
| --- | --- | --- | --- |
| `pflay-web` | Web engineer | `apps/web` (Next.js 16) and the Business machine's design | guardrails, verify-web, ops-design, docs-sync |
| `pflay-backend` | Backend engineer | `src/backend/`, `shared/api-contracts`, `infra/` | guardrails, verify-backend, docs-sync |
| `pflay-ios` | iOS engineer | `apps/ios` (SwiftUI) | guardrails, verify-ios, docs-sync |
| `pflay-docs` | Documentation keeper | `docs/`, `CLAUDE.md`, READMEs | docs-sync, guardrails |
| `pflay-reviewer` | Reviewer and rules guard (read-only) | every diff | guardrails, verify-web, verify-backend, verify-ios |
| `pflay-pmo` | Project manager (PMO) | `PMO/` pipeline and status log, local commit of each implementation | pmo-update, guardrails |

### Business

| Agent | Function | Processes | Acts for |
| --- | --- | --- | --- |
| `biz-coordinator` | All (the operating wheel) | routes, sequences, monthly review pack | Owner · CEO |
| `biz-governance` | F0 Governance | GOV-01…13 | Owner · CEO, COO, Finance lead |
| `biz-strategy` | F1 Strategy | STR-01…09 | Owner · CEO, Sales lead |
| `biz-finance` | F2 Finance | FIN-01…18 | Finance lead |
| `biz-risk` | F3 Risk Management | RSK-01…11 | Risk and compliance lead |
| `biz-technology` | F4 Technology | TEC-01…13 | IT lead |
| `biz-rnd` | F5 R&D | RND-01…11 | Head of HQ · COO |
| `biz-sales` | F6 Marketing & Sales | MKS-01…14 | Sales lead, Account manager |
| `biz-people` | F7 HR & Outsourcing | HRO-01…17 | Operations, Owner · CEO |
| `biz-legal` | F8 Tax & Legal | TAX-01…11 | Legal counsel, Finance lead |
| `biz-operations` | F9 Operations | OPS-01…16 | Head of HQ · COO, Operations |

Process counts come from the machine (`node agents/machine.mjs functions`); 163 in total today.

### Skills

| Skill | What it does | Used by |
| --- | --- | --- |
| `ops-run-process` | Run one process round the wheel and end with the journal entries to record | all business agents |
| `ops-knowledge` | Find and cite playbooks, templates, registers, articles | all business agents |
| `ops-fill-template` | Fill a template into a draft in `agents/out/` | functions with templates |
| `ops-calculator` | Run the calculators (`tools/run.mjs`) | functions with calculators |
| `ops-handoff` | Hand work along the event wiring to the next agent | all business agents |
| `ops-monthly-review` | GOV-04 pack: wheel, gaps, overdue, deviations, actions | coordinator, governance |
| `ops-triage` | Decide every overdue run in one pass along the escalation ladder; one batch for `/business/triage` | coordinator |
| `ops-approval` | Do the agent steps; one approval package per approve / two-person step for the named person; never pay, sign, file or send | all business agents |
| `op-adm` · `op-fmg` · `op-del` · `op-its` · `op-sal` · `op-sup` · `op-prt` | One per operation: what it covers, what to prepare, what goes to a person, controls, KPIs | function agents with processes in that operation |
| `pflay-guardrails` | The non-negotiable rules as a checklist | all engineering agents |
| `pflay-docs-sync` | Which docs a change updates, CHANGELOG, Last reviewed | web, backend, iOS, docs |
| `pflay-verify-web` / `-backend` / `-ios` | Checks and a look at the result per part | the matching engineer, reviewer |
| `pflay-ops-design` | Add or change a process card and its steps | web |
| `pflay-pmo-update` | Close out an implementation: move its PMO item, log the status, commit it locally | PMO |

## Using them

In Claude Code, name the agent: "use `biz-finance` to prepare FIN-04 for the Milan milestone", "have
`pflay-reviewer` review my diff", or `@agent-biz-coordinator what is due this week?`. Skills load with the agent.

```sh
node agents/machine.mjs functions            # functions, process counts, agents
node agents/machine.mjs process FIN-04       # a card and its steps
node agents/machine.mjs events fin           # what starts Finance's processes and where its outputs go
node agents/machine.mjs roles fin            # which role does which Finance step (the role map)
node agents/machine.mjs modes FIN-04 nyc       # who does each step and who approves it at a branch (ADR 0014)
node agents/machine.mjs processes --op fmg   # every process in one operation
node agents/machine.mjs overdue [fn|branch]  # the triage queue by escalation level (--json for a batch input)
node agents/knowledge/business/tools/run.mjs list
node agents/check.mjs                        # after any change to agents, skills, memory or functions
```

## Limits today

- The Business machine lives in the browser on sample data; no API exposes it. Business agents cannot write to the
  Business Journey: they end each run with the entries for the owner to record (charter §6).
- Overdue runs: copy the queue from `/business/triage`, ask `biz-coordinator` to triage it (`ops-triage`), paste
  its batch back and press Record ([ADR 0011](../docs/adr/0011-overdue-triage-and-agent-decision-batches.md)).
- Agents do not call each other: a hand-off is text the owner (or `biz-coordinator`) passes to the next agent.
- Where real company data will live needs its own ADR before any real data (see the status page's open questions).

## Changing the team

Add or change an agent in `roster.json`, its role file in `.claude/agents/`, its memory index in
`.claude/agent-memory/<id>/`, then run `node agents/check.mjs` and update this page, `CLAUDE.md` § AI agents and
`docs/developers/status-and-roadmap.md` with a CHANGELOG line.

Every implementation, by any engineering agent or the main session, ends with `pflay-pmo-update`
([PMO/README.md](../PMO/README.md)).
