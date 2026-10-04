# 0004. The Journey Timeline is the single record

Status: Accepted
Date: 2026-10-04

## Context
The spec's principle "One truth" (§1) says nothing is entered twice. Keeping separate lists for expenses, incidents and timeline events (as the original sample data in `data.ts` does) lets their totals disagree.

## Decision
Every trip event is a Journey Timeline node (§5.12). Screens derive their figures from nodes: cost dashboard and vitals from `amount`/`category`, incident log from incident nodes, phase rail from `phase`, archive report from all of them. Screens write events with `addNode({..., origin})`. Spend (`amount`) and deviation from plan (`cost`) are separate fields.

## Consequences
- Figures agree across screens by construction.
- The node type carries many optional fields; new features extend it rather than adding stores.
- The CloudKit schema centers on one `JourneyNode` record type.
