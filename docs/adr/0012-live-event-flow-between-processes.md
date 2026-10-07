# 0012. Processes hand work on through live events

Status: Accepted
Date: 2026-10-08
Amends: [0009](0009-agent-knowledge-outside-the-app.md) (the event wiring part)

## Context
0009 kept the event wiring between processes (`on` / `emits`) as a template: only value-chain cases moved events, and
closing an ordinary run handed nothing on. 59 of the 133 processes had no events at all, 21 events went nowhere, and
`emits` mixed the normal result of a run with exceptions (a negotiation emitted both "deal won" and "deal lost"). The
owner asked for the whole machine to be wired, for the missing processes to be added, and for the wheel to turn on its
own events.

## Decision
- Every process card has `on` (events that start a run), `emits` (what every run closed done hands on, at least one)
  and optionally `raises` (exceptions a run may raise, picked by the person closing it). A run closed with a deviation
  raises `deviation.logged`.
- Closing a run fires those events in the store (`finishRun` → `fire`): every process listening starts a run, at HQ if
  it runs centrally, else at the same branch, unless one is already open there, the process is N/A there or outside
  the business model, or it is the sender. One hop per closed run: the new runs hand on when they are closed in turn,
  so a person (or, later, an agent's decision batch) still drives every step. The started runs are ordinary
  `run-start` entries on the Business Journey with the event in `signal`.
- Every event has a label and a sender and a receiver, or is declared: `externalEvents` (it comes from outside the
  company, e.g. a trip archived in Trips) or `outcomes` (it ends the flow, e.g. a filing done). `npm run check:ops`
  enforces this, plus: every process emits, every per-event process has a trigger.
- The wheel's Record → Measure → Review is wired too: the close (FIN-08) feeds operations analytics (OPS-18), whose
  KPI pack starts the monthly operations review (GOV-04); improvements go to continuous improvement (OPS-17), whose
  process changes reach policies (GOV-03) and training (HRO-09).
- 30 processes were added to cover what was missing (163 in total). Changing the wiring still needs the owner.

## Consequences
- Closing one run can open several runs elsewhere, so open and overdue counts move with use; the sample data is
  unchanged.
- Business travel is a flow: a trip request (HRO-14) starts visa checks, duty of care and cross-border presence; a trip
  archived in Trips starts expense settlement (FIN-14), which feeds the travel programme (HRO-21).
- Agents read the same wiring (`node agents/machine.mjs events`), with `raises` shown as "may raise".
