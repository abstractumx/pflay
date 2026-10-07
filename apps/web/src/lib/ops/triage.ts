import { asOf, companyBranches, people } from "@/lib/business";
import { functionOf, procStates, processes, type ProcState, type TriageRow } from "@/lib/matrix";

// Triage hand-off with the business agents (agents/, ADR 0010). The agents cannot write to the Business Journey, so
// the owner copies the live queue out (`queueForAgents`), the coordinator decides every run in one pass (skill
// ops-triage), and the owner pastes the decisions back: they are checked here and recorded only on confirmation.

export const triageActions = ["start", "reschedule", "reassign", "escalate", "state"] as const;
export type TriageAction = (typeof triageActions)[number];

// One decision as an agent writes it: the process by code ("FIN-04") or id, the branch by id ("nyc").
export interface TriageDecision { action: TriageAction; branch: string; process: string; due?: string; owner?: string; state?: ProcState; reason: string }
// A decision resolved against the machine, ready to record.
export interface CheckedDecision { action: TriageAction; branchId: string; procId: string; code: string; due?: string; owner?: string; state?: ProcState; reason: string }

export function queueForAgents(rows: TriageRow[], from = "the live queue in the Aether app (sample data)") {
  return JSON.stringify({
    asOf, note: `Triage queue from ${from}. Decide each run; answer with a JSON array of decisions.`,
    format: { action: triageActions.join(" | "), branch: "branch id", process: "process code", due: "YYYY-MM-DD (reschedule)", owner: "person at the branch (reassign)", state: "HQ | N/A | … (state)", reason: "why, one line" },
    queue: rows.map((x) => ({
      branch: x.branchId, process: x.p.code, title: x.p.title, function: functionOf(x.p.fn).name, cadence: x.p.cadence, state: x.state,
      owner: x.owner, branchHead: x.head, lastRun: x.r.last, due: x.r.due, daysLate: x.r.daysLate, level: x.level, rescheduled: !!x.r.rescheduled, escalated: x.escalated,
    })),
  }, null, 2);
}

// Accepts a JSON array, an object with `decisions`, or one JSON object per line. Every row is checked; nothing is
// recorded from a batch with errors in it unless the owner records the valid rows only.
export function parseDecisions(text: string): { ok: CheckedDecision[]; errors: string[] } {
  let raw: unknown;
  const src = text.trim();
  if (!src) return { ok: [], errors: [] };
  try { raw = JSON.parse(src); } catch {
    try { raw = src.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l)); } catch { return { ok: [], errors: ["Not JSON: paste the array of decisions the agent wrote."] }; }
  }
  const list = Array.isArray(raw) ? raw : (raw as { decisions?: unknown })?.decisions;
  if (!Array.isArray(list)) return { ok: [], errors: ["Expected an array of decisions (or { \"decisions\": [...] })."] };

  const ok: CheckedDecision[] = [], errors: string[] = [];
  list.forEach((d: Partial<TriageDecision>, i) => {
    const at = `#${i + 1}`;
    const p = processes.find((x) => x.code.toLowerCase() === String(d?.process ?? "").toLowerCase() || x.id === d?.process);
    const b = companyBranches.find((x) => x.id === d?.branch);
    if (!d || !triageActions.includes(d.action as TriageAction)) return errors.push(`${at}: action must be ${triageActions.join(", ")}`);
    if (!p) return errors.push(`${at}: unknown process "${d.process}"`);
    if (!b) return errors.push(`${at}: unknown branch "${d.branch}"`);
    const reason = String(d.reason ?? "").trim();
    if (!reason) return errors.push(`${at} ${p.code} ${b.id}: a reason is required`);
    if (d.action === "reschedule" && !(/^\d{4}-\d\d-\d\d$/.test(d.due ?? "") && d.due! > asOf)) return errors.push(`${at} ${p.code} ${b.id}: due must be a date after ${asOf}`);
    if (d.action === "reassign" && !people.some((x) => x.name === d.owner)) return errors.push(`${at} ${p.code} ${b.id}: owner "${d.owner}" is not on the team`);
    if (d.action === "state" && !procStates.includes(d.state as ProcState)) return errors.push(`${at} ${p.code} ${b.id}: state must be ${procStates.join(", ")}`);
    ok.push({ action: d.action as TriageAction, branchId: b.id, procId: p.id, code: p.code, due: d.due, owner: d.owner, state: d.state, reason });
  });
  return { ok, errors };
}
