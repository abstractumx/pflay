import { branchOf, people } from "@/lib/business";
import { HQ, ownerAt, stateAt, type OpsView, type Process } from "@/lib/matrix";
import type { ProcessStep, StepMode } from "@/lib/ops/types";

// Who does each step (ADR 0014): the machine's agents do the work, one named person approves what needs a decision,
// two people approve money and signatures, and people do what needs hands or a face. Client-safe: no step text here.

export const stepModes: StepMode[] = ["agent", "approve", "two-person", "human"];
export const modeLabel: Record<StepMode, string> = { agent: "Agent", approve: "Approve", "two-person": "Two-person", human: "Human" };
export const modeHint: Record<StepMode, string> = {
  agent: "The function's agent does it and records it; a person spot-checks a sample.",
  approve: "The agent prepares it; one named person approves or rejects.",
  "two-person": "Money or a signature: the agent prepares it; two different people approve. A person then pays or signs.",
  human: "On site or face to face: a person does it, the agent prepares the brief.",
};

// Words that decide the mode when a step does not set it. Order matters: money and signatures first, then decisions,
// then work that needs a person present; everything else is preparation the agent can do.
const MONEY = /\b(pay|pays|paid|payment|payroll|transfer|refund|reimburs|wire|disburs|settle|sign|signed|signature|countersign|offer letter)\b/i;
// Anything that leaves the company (send, submit, file, issue) needs a person's OK too.
const DECIDE = /\b(approv\w*|decide\w*|decision|authori[sz]\w*|accept\w*|sign-off|go \/ no-go|choose|vote|publish|release|confirm\w*|minute\w*|escalat\w*|agree\w*|send|submit\w*|file|issue)\b/i;
const PRESENT = /\b(interview\w*|negotiat\w*|meet\w*|visit\w*|inspect\w*|count(?:s|ed|ing)?|cycle count|ship\w*|install\w*|repair\w*|calibrat\w*|train\w*|coach\w*|call\w*|present\w*|convene\w*|walk\w*|deliver\w*|pick\w*|pack\w*|welcome\w*|tell\w*|brief\w*|reach\w*|help\w*|protect\w*)\b/i;

export function modeOf(step: Pick<ProcessStep, "title" | "detail" | "role" | "mode">): StepMode {
  if (step.mode) return step.mode;
  const title = step.title;
  if (MONEY.test(title)) return "two-person";
  if (DECIDE.test(title) || step.role === "Board") return "approve";
  if (PRESENT.test(title)) return "human";
  return "agent";
}

// The person who holds a step's role at a branch, else the process owner there (one named human per step).
const roleRules: [RegExp, (branchId: string) => string | undefined][] = [
  [/Owner · CEO|Board/, () => "You"],
  [/Head of HQ · COO|^COO$/, () => "Giulia Ferri"],
  [/Branch head/, (b) => branchOf(b).head],
  [/Finance lead|Accountant/, (b) => people.find((p) => p.branchId === b && /finance/i.test(p.role))?.name],
  [/IT lead/, (b) => people.find((p) => p.branchId === b && /\bIT\b/.test(p.role))?.name],
  [/Sales lead|Account manager/, (b) => people.find((p) => p.branchId === b && /sales/i.test(p.role))?.name],
  [/Operations|Facilities/, (b) => people.find((p) => p.branchId === b && /operations|facilities/i.test(p.role))?.name],
];
export function personFor(role: string, branchId: string, p: Process, view?: OpsView): string {
  for (const [re, pick] of roleRules) if (re.test(role)) { const n = pick(branchId); if (n) return n; }
  return ownerAt(branchId, p, stateAt(branchId, p.id, view), view);
}

// Approvers: one for `approve`, two different people for `two-person` (the second is independent of the first:
// finance for money, the owner for signatures, the COO when the first is already that person). Agent steps have none;
// human steps name the person who does them.
export function approversFor(step: Pick<ProcessStep, "title" | "detail" | "role" | "mode">, p: Process, branchId: string, view?: OpsView): string[] {
  const mode = modeOf(step);
  if (mode === "agent") return [];
  const where = p.central ? HQ : branchId;
  const first = personFor(step.role, where, p, view);
  if (mode !== "two-person") return [first];
  const money = /\b(pay|payment|payroll|transfer|refund|reimburs|wire|disburs|settle)/i.test(step.title);
  const second = (money ? ["Luca Bianchi", "You", "Giulia Ferri"] : ["You", "Giulia Ferri", "Luca Bianchi"]).find((n) => n !== first)!;
  return [first, second];
}
