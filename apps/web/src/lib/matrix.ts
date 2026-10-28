import type { Status } from "@/lib/data";
import { addDays, asOf, branchOf, companyBranches, daysUntil, people, type OpEntry } from "@/lib/business";
import { inModel } from "@/lib/ops/design/chain";
import { designedProcesses } from "@/lib/ops/design/processes";
import type { BusinessModel, Cadence, ProcessMeta } from "@/lib/ops/types";

// Operating matrix (Business, SEC-06.8): Function × Operation × Process, per branch. Sample data only.
// Rows are the ten functions, columns the operations (internal / external), cells the designed operating processes
// (lib/ops/design). Operations are the "what" (ongoing activity), processes the "how" (repeatable steps). The state,
// the runs and the business model are read from the Business Journey, the single record. Spec: §5.17.

export type Tier = "Strategic" | "Core" | "Support" | "Enabling";
export const tiers: Tier[] = ["Strategic", "Core", "Support", "Enabling"];

// Rows: the ten functions. `kpis` are the function's headline KPIs, each measured by one of its own processes.
export interface BizFunction { id: string; code: string; name: string; tier: Tier; does: string; kpis: string[] }
export const functions: BizFunction[] = [
  { id: "gov", code: "F0", name: "Governance", tier: "Strategic", does: "Board, policies, company records, investor relations", kpis: ["Budget approved before year start", "Process coverage", "Overdue runs", "Policy acknowledgement rate", "Key accounts retained"] },
  { id: "str", code: "F1", name: "Strategy", tier: "Strategic", does: "Direction, go / no-go gates, go-to-market, roadmap", kpis: ["OKR progress", "Share of revenue from new offers", "Time to market", "Return vs case"] },
  { id: "fin", code: "F2", name: "Finance", tier: "Core", does: "Cash, budgets, billing, reporting, pricing", kpis: ["Operating margin", "Cash flow", "Cash burn rate", "Runway", "DSO", "Forecast accuracy"] },
  { id: "rnd", code: "F5", name: "R&D", tier: "Core", does: "Research projects, experiments, product feedback", kpis: ["Ideas to projects", "Prototypes validated", "Defects after release", "Grant success rate"] },
  { id: "mks", code: "F6", name: "Marketing & Sales", tier: "Core", does: "Leads, pipeline, content, customer care", kpis: ["Revenue growth", "CAC", "LTV:CAC", "Win rate", "NRR", "NPS"] },
  { id: "ops", code: "F9", name: "Operations", tier: "Core", does: "Service delivery, orders, supply chain, quality, facilities", kpis: ["Milestones on time", "On-time delivery", "Defect rate", "Utilisation", "Final margin"] },
  { id: "tec", code: "F4", name: "Technology", tier: "Support", does: "IT support, security, data, automation, web", kpis: ["Uptime", "Ticket resolution time", "Open vulnerabilities", "Backup success rate", "IT spend per head"] },
  { id: "hro", code: "F7", name: "HR & Outsourcing", tier: "Support", does: "Hiring, on/offboarding, payroll, partners", kpis: ["Time to hire", "Voluntary turnover", "Engagement", "Training hours", "Absenteeism rate"] },
  { id: "rsk", code: "F3", name: "Risk Management", tier: "Enabling", does: "Conduct, controls, security, vendor risk", kpis: ["High risks without a plan", "Failed controls", "Repeat incidents", "Critical vendors without review"] },
  { id: "tax", code: "F8", name: "Tax & Legal", tier: "Enabling", does: "Tax filings, privacy, IP, contracts, disputes", kpis: ["Late filings", "Penalties", "Days to signature", "Open requests", "Cost of disputes"] },
];

// Columns: operations, internal first, then client-facing. `kpis` are the operation's six headline KPIs (KPI library
// codes kept where they came from it), each measured by a process in that operation; values, targets and trends come
// from lib/kpis.ts (live from the records where PFLAY holds the data, else labelled sample).
export type Scope = "Internal" | "External";
export interface Operation { id: string; code: string; name: string; scope: Scope; kpis: string[] }
export const operations: Operation[] = [
  { id: "adm", code: "ADM", name: "Administration", scope: "Internal", kpis: ["Process cycle time", "Policy acknowledgement rate", "Process coverage", "Overdue runs", "Findings open past due date", "Registers out of date"] },
  { id: "fmg", code: "FMG", name: "Financial management", scope: "Internal", kpis: ["KPI-014 Cash burn rate", "KPI-103 Cash flow", "KPI-011 Operating margin", "Variance vs budget", "Forecast accuracy", "DSO"] },
  { id: "del", code: "DEL", name: "Delivery and fulfilment", scope: "Internal", kpis: ["Milestones on time", "On-time delivery", "Change requests", "Utilisation", "Project margin", "Cost overrun"] },
  { id: "its", code: "ITS", name: "IT & security", scope: "Internal", kpis: ["Ticket resolution time", "Open vulnerabilities", "Patch compliance", "Failed changes", "Recovery time achieved vs target", "Phishing test pass rate"] },
  { id: "sal", code: "SAL", name: "Sales & marketing", scope: "External", kpis: ["KPI-004 CAC", "KPI-008 Conversion rate", "KPI-001 Revenue growth", "Approved deal margin", "Quotes below margin floor", "Share of revenue from new offers"] },
  { id: "sup", code: "SUP", name: "Customer support", scope: "External", kpis: ["KPI-007 NPS", "KPI-006 Churn rate", "Complaints per 100 clients", "Days to resolution", "Uptime", "Key accounts retained"] },
  { id: "prt", code: "PRT", name: "Partnerships", scope: "External", kpis: ["Active partners", "Partner-sourced revenue", "Critical vendors without review", "Vendors below service level", "Supplier code signed", "Number of partnerships"] },
];

// Cells: designed processes, at least one per function × operation (steps live server-side). `central` = run once by HQ for every branch (a branch then
// shows "HQ", not a gap); `rd` = only where R&D exists; `scope` = service, product or both.
export type Process = ProcessMeta;
export const processes = designedProcesses;
export const processOf = (id: string) => processes.find((p) => p.id === id)!;
export const functionOf = (id: string) => functions.find((f) => f.id === id)!;
export const operationOf = (id: string) => operations.find((o) => o.id === id)!;
// The processes whose KPIs include `kpi` (operation KPIs drop their "KPI-nnn" library code), optionally within one
// function. Every function and operation KPI is measured by at least one (npm run check:ops).
export const kpiName = (kpi: string) => kpi.replace(/^KPI-\d+ /, "").toLowerCase();
export const measuredBy = (kpi: string, fn?: string) =>
  processes.filter((p) => (!fn || p.fn === fn) && p.kpis.some((k) => kpiName(k) === kpiName(kpi)));
export const cellProcesses = (fn: string, op: string) => processes.filter((p) => p.fn === fn && p.op === op);

// ── State of a process at a branch ──────────────────────────────────────────
// Running = run locally to the SOP · HQ = run centrally by Milan · Partial = started, not to the SOP · Gap = needed, not run ·
// N/A = not applicable (e.g. R&D at a sales branch).
export const procStates = ["Running", "HQ", "Partial", "Gap", "N/A"] as const;
export type ProcState = (typeof procStates)[number];
export const procStatus: Record<ProcState, Status | null> = { Running: "onTime", HQ: "info", Partial: "watch", Gap: "critical", "N/A": null };
export const procGlyph: Record<ProcState, string> = { Running: "●", HQ: "◆", Partial: "◐", Gap: "✕", "N/A": "–" };

export const HQ = "mil";
const rdBranches = ["mil", "lon"]; // R&D runs only in Milan and London

// Sample deviations from the default (branch:process → state).
const sampleStates: Record<string, ProcessState> = {
  "mil:tec-data": "Partial", "mil:rsk-vendors": "Gap", "mil:ops-quality": "Partial",
  "nyc:ops-returns": "Partial", "nyc:tec-security": "Partial", "nyc:tax-calendar": "Partial", "nyc:mks-feedback": "Gap",
  "lon:mks-content": "Partial", "lon:rnd-projects": "Partial",
  "dxb:tax-calendar": "Gap", "dxb:hro-engagement": "N/A", "dxb:str-partners": "Partial", "dxb:mks-support": "Partial",
  "sin:tec-security": "Gap", "sin:fin-payroll": "HQ", "sin:hro-partners": "Partial",
  "gru:hro-onboard": "Running", "gru:hro-recruit": "Running", "gru:fin-payroll": "Running", "gru:tec-access": "Running", "gru:fin-payables": "Running",
  "gru:tax-calendar": "Gap", "gru:mks-close": "Gap", "gru:mks-support": "Gap",
  "tyo:mks-leads": "Running", "tyo:mks-proposal": "Running", "tyo:fin-payroll": "HQ", "tyo:tec-servicedesk": "HQ", "tyo:tec-security": "Gap",
  "tyo:str-partners": "N/A", "tyo:hro-partners": "N/A", "tyo:hro-engagement": "N/A",
};
type ProcessState = ProcState;

export const stateKey = (branchId: string, procId: string) => `${branchId}:${procId}`;

// Default before the sample deviations: HQ runs everything; central processes show HQ elsewhere; R&D only where R&D
// exists; an opening or under-review branch is partial.
function baseState(branchId: string, p: Process): ProcState {
  if (p.rd && !rdBranches.includes(branchId)) return "N/A";
  if (p.scope === "product" && branchId !== HQ && branchId !== "nyc" && branchId !== "dxb") return "N/A"; // products ship from Milan, New York, Dubai
  if (branchId === HQ) return "Running";
  if (p.central) return "HQ";
  return branchOf(branchId).status === "Operational" ? "Running" : "Partial";
}
export const sampleStateAt = (branchId: string, procId: string): ProcState =>
  sampleStates[stateKey(branchId, procId)] ?? baseState(branchId, processOf(procId));

// Journal-derived lookups, built once per log (the log only grows).
// archivedThrough = the last archived month ("YYYY-MM"): runs dated in or before it are frozen.
// Triage (rescheduled due date, reassigned owner, escalation to the monthly review) holds per branch × process until
// the next finished run there.
export interface OpsView {
  state: Map<string, ProcState>; lastRun: Map<string, string>; open: Map<string, OpEntry>; model: BusinessModel; archivedThrough: string | null;
  due: Map<string, string>; owner: Map<string, string>; escalated: Map<string, OpEntry>;
  // Approvals waiting (ADR 0014): request id → the request and who has approved it so far.
  pending: Map<string, { request: OpEntry; approvedBy: string[] }>;
}
export function opsView(log: OpEntry[]): OpsView {
  const state = new Map<string, ProcState>(), lastRun = new Map<string, string>(), open = new Map<string, OpEntry>();
  const due = new Map<string, string>(), owner = new Map<string, string>(), escalated = new Map<string, OpEntry>();
  const pending = new Map<string, { request: OpEntry; approvedBy: string[] }>();
  let model: BusinessModel = "both", archivedThrough: string | null = null;
  for (const o of log) {
    if (o.event === "model" && o.model) model = o.model;
    if (o.event === "archive" && o.period && (!archivedThrough || o.period > archivedThrough)) archivedThrough = o.period;
    if (!o.procId) continue;
    const k = stateKey(o.branchId, o.procId);
    if (o.event === "state" && o.state) state.set(k, o.state);
    if (o.event === "run-start" && o.runId) open.set(o.runId, o);
    if (o.event === "run-done" && o.runId) {
      open.delete(o.runId);
      if (!lastRun.has(k) || lastRun.get(k)! <= o.date) lastRun.set(k, o.date);
      due.delete(k); owner.delete(k); escalated.delete(k);
      for (const [id, x] of pending) if (x.request.runId === o.runId) pending.delete(id);
    }
    if (o.event === "approval-request" && o.approval) pending.set(o.approval.id, { request: o, approvedBy: [] });
    if (o.event === "approval" && o.approval) {
      const x = pending.get(o.approval.id);
      if (x && o.approval.ok === false) pending.delete(o.approval.id);
      else if (x && o.approval.by && !x.approvedBy.includes(o.approval.by)) {
        x.approvedBy.push(o.approval.by);
        if (x.request.approval!.approvers.every((n) => x.approvedBy.includes(n))) pending.delete(o.approval.id);
      }
    }
    if (o.event === "reschedule" && o.due) due.set(k, o.due);
    if (o.event === "reassign" && o.owner) owner.set(k, o.owner);
    if (o.event === "escalate") escalated.set(k, o);
  }
  return { state, lastRun, open, model, archivedThrough, due, owner, escalated, pending };
}

export const isArchived = (date: string, view: OpsView) => !!view.archivedThrough && date.slice(0, 7) <= view.archivedThrough;

// ── Archive: months close in order; a closed month is archived after its review ──
const monthAfter = (m: string) => { const y = Number(m.slice(0, 4)), n = Number(m.slice(5, 7)); return n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, "0")}`; };
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthLabel = (m: string) => `${months[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
// The next month to archive (only once it has ended), whether it is late (past day 10 of the month after, the review
// SLA), and how many process entries it would freeze.
export function archiveDue(view: OpsView, log: OpEntry[]) {
  const nextMonth = view.archivedThrough ? monthAfter(view.archivedThrough) : `${asOf.slice(0, 4)}-01`;
  if (nextMonth >= asOf.slice(0, 7)) return null;
  const late = asOf > `${monthAfter(nextMonth)}-10`;
  const entries = log.filter((o) => o.kind === "Process" && o.procId && o.date.slice(0, 7) === nextMonth);
  return { period: nextMonth, late, runs: entries.filter((o) => o.event === "run-done").length, deviations: entries.filter((o) => o.event === "deviation").length };
}

// Sample archive: January to August 2026 are archived (on day 10 of the following month); September is due.
export function seedArchives(): OpEntry[] {
  return Array.from({ length: 8 }, (_, i) => {
    const period = `2026-${String(i + 1).padStart(2, "0")}`;
    return { id: `arch-${period}`, date: `${monthAfter(period)}-10`, kind: "Process", lane: 0, branchId: HQ, event: "archive", period,
      title: `${monthLabel(period)} archived`, detail: "Month reviewed and closed · runs frozen", href: "/business/operations", status: "info" } satisfies OpEntry;
  });
}

// A process the business model does not need (e.g. shipping when only services are sold) is N/A everywhere.
export function stateAt(branchId: string, procId: string, view?: OpsView): ProcState {
  if (view && !inModel(processOf(procId).scope, view.model)) return "N/A";
  return view?.state.get(stateKey(branchId, procId)) ?? sampleStateAt(branchId, procId);
}

// ── Cadence, last run, next due ─────────────────────────────────────────────
export const cadenceDays: Record<Cadence, number | null> = { daily: 1, weekly: 7, monthly: 30, quarterly: 91, yearly: 365, "per-event": null };
export const cadenceLabel: Record<Cadence, string> = { daily: "Daily", weekly: "Weekly", monthly: "Monthly", quarterly: "Quarterly", yearly: "Yearly", "per-event": "Per event" };

// Who runs a process for a branch: the branch itself, or HQ when it is central (then it is tracked at HQ only).
export const tracked = (branchId: string, p: Process, s: ProcState) => s === "Running" || s === "Partial" || (branchId === HQ && s !== "N/A" && s !== "Gap");

// Deterministic sample "last run" before the journal records one: mostly on time, some overdue.
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
export function sampleLastRun(branchId: string, p: Process, s: ProcState): string | null {
  const days = cadenceDays[p.cadence];
  if (!days || !tracked(branchId, p, s)) return null;
  const h = hash(`${branchId}:${p.id}`);
  const late = h % 9 === 0 || (s === "Partial" && h % 3 === 0); // ~11% overdue, a third of partial ones
  const offset = late ? days + 1 + (h % Math.max(2, Math.ceil(days / 3))) : h % days;
  return addDays(asOf, -offset);
}

export interface RunInfo { last: string | null; due: string | null; overdue: boolean; daysLate: number; rescheduled?: boolean }
export function runInfo(branchId: string, p: Process, view: OpsView): RunInfo {
  const s = stateAt(branchId, p.id, view);
  if (s === "N/A") return { last: null, due: null, overdue: false, daysLate: 0 };
  const days = cadenceDays[p.cadence];
  if (!days || !tracked(branchId, p, s)) return { last: view.lastRun.get(stateKey(branchId, p.id)) ?? null, due: null, overdue: false, daysLate: 0 };
  const last = view.lastRun.get(stateKey(branchId, p.id)) ?? sampleLastRun(branchId, p, s);
  const moved = view.due.get(stateKey(branchId, p.id));
  const due = moved ?? (last ? addDays(last, days) : asOf);
  const late = -daysUntil(due);
  return { last, due, overdue: late > 0, daysLate: Math.max(0, late), rescheduled: !!moved };
}

// Sample run history for the journal: the last run of every tracked process this quarter (Q4 from 1 Oct).
export function seedRuns(): OpEntry[] {
  const out: OpEntry[] = [];
  for (const b of companyBranches) {
    for (const p of processes) {
      const s = sampleStateAt(b.id, p.id);
      const last = sampleLastRun(b.id, p, s);
      if (!last || last < "2026-10-01" || last >= asOf) continue;
      const runId = `seed-${b.id}-${p.id}`;
      out.push({
        id: runId, date: last, kind: "Process", lane: 0, branchId: b.id, procId: p.id, fn: p.fn, op: p.op, event: "run-done", runId,
        title: `${p.code} run · ${p.title}`, detail: s === "Partial" ? "Partly to the procedure" : "To the procedure",
        href: `/business/processes/${p.id}#branch=${b.id}`, status: s === "Partial" ? "watch" : "onTime",
      });
    }
  }
  return out;
}

// Who answers for a process at a branch: the HQ owner of the function when HQ runs it, else the local person whose
// role matches, else the branch head.
const hqOwner: Record<string, string> = { gov: "You", str: "You", fin: "Luca Bianchi", rnd: "Giulia Ferri", mks: "Giulia Ferri", ops: "Giulia Ferri", tec: "Tom Ashford", hro: "Sara Conti", rsk: "Luca Bianchi", tax: "Luca Bianchi" };
const roleMatch: Record<string, RegExp> = { fin: /finance/i, mks: /sales/i, ops: /operations|facilities/i, tec: /\bIT\b/, hro: /\bHR\b|people/i, gov: /CEO/, str: /CEO/ };
export function ownerAt(branchId: string, p: Process, state: ProcState, view?: OpsView): string {
  const assigned = view?.owner.get(stateKey(branchId, p.id));
  if (assigned) return assigned;
  if (branchId === HQ || state === "HQ") return hqOwner[p.fn];
  const local = people.find((x) => x.branchId === branchId && roleMatch[p.fn]?.test(x.role));
  return local?.name ?? branchOf(branchId).head;
}

export interface Coverage { applicable: number; running: number; hq: number; partial: number; gap: number; na: number; score: number }
// Coverage of a branch (or of one cell at a branch): share of applicable processes running locally or from HQ.
export function coverage(branchId: string, list: Process[], view?: OpsView): Coverage {
  const c = { applicable: 0, running: 0, hq: 0, partial: 0, gap: 0, na: 0, score: 0 };
  for (const p of list) {
    const s = stateAt(branchId, p.id, view);
    if (s === "N/A") { c.na += 1; continue; }
    c.applicable += 1;
    if (s === "Running") c.running += 1; else if (s === "HQ") c.hq += 1; else if (s === "Partial") c.partial += 1; else c.gap += 1;
  }
  c.score = c.applicable ? (c.running + c.hq + c.partial * 0.5) / c.applicable : 1;
  return c;
}

export const coverageStatus = (c: Coverage): Status => (c.gap ? (c.score < 0.75 ? "critical" : "watch") : c.partial ? "watch" : "onTime");
export const gapsAll = (view: OpsView) => companyBranches.reduce((s, b) => s + coverage(b.id, processes, view).gap, 0);
export const overdueAll = (view: OpsView, branchId?: string) =>
  companyBranches.filter((b) => !branchId || b.id === branchId).flatMap((b) => processes.map((p) => ({ b, p, r: runInfo(b.id, p, view) }))).filter((x) => x.r.overdue);

// ── Triage of overdue runs ──────────────────────────────────────────────────
// The escalation ladder: who has to act on an overdue run, by how late it is. A yearly process two weeks late, or
// anything two months late, goes to the owner; an escalated run goes to the monthly operations review.
export const levels = ["Owner", "Branch head", "Review", "You"] as const;
export type Level = (typeof levels)[number];
export const levelLabel: Record<Level, string> = { Owner: "L1 · Process owner", "Branch head": "L2 · Branch head", Review: "L3 · Monthly review", You: "L4 · You" };
export const levelStatus: Record<Level, Status> = { Owner: "watch", "Branch head": "watch", Review: "delayed", You: "critical" };
export function levelOf(p: Process, r: RunInfo, escalated: boolean): Level {
  if (r.daysLate > 60 || (p.cadence === "yearly" && r.daysLate > 14)) return "You";
  if (escalated || r.daysLate >= 15) return "Review";
  return r.daysLate >= 4 ? "Branch head" : "Owner";
}

export interface TriageRow {
  key: string; branchId: string; p: Process; state: ProcState; r: RunInfo; owner: string; head: string; level: Level; escalated: boolean;
}
// Every overdue run, the latest first, with who answers for it and where it sits on the ladder.
export function triageQueue(view: OpsView): TriageRow[] {
  return overdueAll(view).map(({ b, p, r }) => {
    const k = stateKey(b.id, p.id), state = stateAt(b.id, p.id, view), escalated = view.escalated.has(k);
    return { key: k, branchId: b.id, p, state, r, owner: ownerAt(b.id, p, state, view), head: b.head, level: levelOf(p, r, escalated), escalated };
  }).sort((a, b) => b.r.daysLate - a.r.daysLate || a.p.code.localeCompare(b.p.code));
}
