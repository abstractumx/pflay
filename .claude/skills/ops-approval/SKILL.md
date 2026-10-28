---
name: ops-approval
description: Do a process's agent steps and hand every other step to its named person as an approval package — what was done, the evidence, the controls checked, what approving or rejecting does — along the step modes (agent, approve, two-person, human). Use whenever a business agent runs or prepares a process, so that one human approves and nothing is paid, signed or sent by an agent.
---

# Prepare, then ask the named person

Every step of every process has a mode (ADR 0014, `modeOf()` in `apps/web/src/lib/ops/modes.ts`):

| Mode | You do | Then |
| --- | --- | --- |
| `agent` | the whole step | record it; a person spot-checks a sample |
| `approve` | prepare it completely | **one named person** approves or rejects |
| `two-person` | prepare it (money or a signature) | **two different people** approve; a person then pays or signs |
| `human` | prepare the brief | a person does it (on site, face to face) |

Read the modes and the named approvers for the branch, never guess them:

```sh
node agents/machine.mjs modes <CODE> <branch>    # e.g. modes FIN-04 nyc
```

## The approval package (one per `approve` or `two-person` step)

Write it to `agents/out/<your-id>/approvals-<YYYY-MM-DD>.md`, one block per step:

1. **Step**: process code, step number and title, branch, mode, approver(s) by name.
2. **What I did**: the result in two lines (the invoice, the reconciliation, the decision draft), and where it is.
3. **Evidence**: the inputs used (card `Inputs`), with sources; anything missing is said, not assumed.
4. **Controls checked**: each of the card's `Controls`, marked passed, failed or **not checked** (with what is
   missing). A failed control means you do not ask for approval: say what is wrong. A control you cannot check yet
   (an input missing) makes the package a **hold**: ask the approver to hold, list exactly what you need and from
   whom, and never present it as passed.
5. **If approved / if rejected**: what happens next (the event it hands on, the next process), and what a rejection
   needs from you.
6. **Two-person only**: the amount or the document to sign, and that a person executes the payment in the bank or
   signs. You never do either.

Keep it readable in one minute. An approver who cannot decide from the package will approve without reading; that is
the failure this format exists to prevent.

## Rules

- **Never pay, sign, file or send.** The two-person and approve steps exist for exactly those; you prepare.
- **One package per step, one approver per name.** Do not bundle unrelated steps to save the approver clicks.
- **Agent steps**: do the work (the draft entry, the reconciliation, the computation) and list it in the package
  header ("steps 4–5 prepared by biz-finance"). You cannot write to the Business Journey (charter §6): what a step
  records goes in the journal entries for the owner, or happens when the owner presses **Agent run** in the app.
- **The approver is whoever `modes` names.** When a branch has no one in the step's role (no finance person in New
  York), it falls back to the process owner there, usually the branch head. Say so in the package ("Daniel Okafor,
  as branch head; no finance lead in New York"), so the gap is visible to the monthly review.
- **Tax, legal, payroll**: label "verify / review with counsel" and name the source (charter §3).
- In the app, the owner can press **Agent run** on the process sheet: the steps are recorded and the approvals land in
  `/business/approvals` for the named people. Your package is what they read before approving.
