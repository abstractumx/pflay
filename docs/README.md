# PFLAY documentation

PFLAY books every leg of a trip, then runs it from a live Command Center that tracks status, delays, incidents and cost. This folder is the project's whitepaper, split by reader.

| If you are… | Start here | What you get |
| --- | --- | --- |
| A developer joining the project | [developers/README.md](developers/README.md) | Setup, architecture, data model, design system, build status |
| An investor, accelerator or backer | [investors/whitepaper.md](investors/whitepaper.md) | Problem, product, market, business model, roadmap, risks |
| Evaluating the software | [business/README.md](business/README.md) | The software evaluation |
| New to the project, any background | [kickstarted/README.md](kickstarted/README.md) | What PFLAY is, how it works and where it stands, in plain language |
| In a hurry | [investors/one-pager.md](investors/one-pager.md) | The pitch on one page, plus YC-style and Kickstarter-style answers |
| Following delivery | [../PMO/README.md](../PMO/README.md) | The pipeline board and a dated status update per implementation |
| Working with the AI agents | [../agents/README.md](../agents/README.md) | The engineering and business agents, their skills and rules ([ADR 0010](adr/0010-ai-agent-team.md)) |

The product spec is the source of truth for *what* PFLAY does: a Claude Doc at <https://claude.ai/code/artifact/4d13ae14-6307-4e16-8993-43d4780c52e4>. Section numbers in these docs (for example "§5.12") refer to it. These docs explain *why*, *how* and *where we are*.

## Layout

```
docs/
├── README.md                  this index
├── CHANGELOG.md               dated log of doc and project-state changes
├── developers/
│   ├── README.md              getting started, repo map, commands
│   ├── architecture.md        system design, data residency, backend domains
│   ├── data-model.md          the Journey Timeline and the shared types
│   ├── design-system.md       HUD theme (web), §4 tokens (iOS), haptics
│   ├── ios-build-guide.md     full spec for building the iPhone app in Xcode
│   └── status-and-roadmap.md  what is built, what is next, open questions
├── investors/
│   ├── whitepaper.md          the full investor whitepaper
│   └── one-pager.md           short pitch, YC and Kickstarter formats
├── kickstarted/
│   └── README.md              the project explained in plain language
├── business/
│   └── README.md              software evaluation (index)
└── adr/                       architecture decision records (one per decision)
```

## Keeping it current

These docs are meant to stay true. The rules:

1. **A change that alters what is built updates [developers/status-and-roadmap.md](developers/status-and-roadmap.md) in the same change.** New screen, new route, new backend domain, a phase completed.
2. **A change to architecture, data residency or stack gets an ADR** in [adr/](adr/), numbered in order, and a line in [developers/architecture.md](developers/architecture.md).
3. **A change to scope, phases, metrics or positioning in the spec** updates [investors/whitepaper.md](investors/whitepaper.md) and, if the headline moves, [investors/one-pager.md](investors/one-pager.md).
4. **Every doc update adds one line to [CHANGELOG.md](CHANGELOG.md)**, newest first.
5. Each doc ends with a "Last reviewed" date. Bump it when you check the doc against the code or spec, even if nothing changed.

Numbers in the investor docs that are not yet backed by evidence are marked **[To validate]**. Do not remove the marker until a source is linked.

Last reviewed: 2026-11-19
