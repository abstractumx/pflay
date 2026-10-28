import { addDays, asOf, budgetFor, companyBranches, currentQuarter, daysUntil, type OpEntry, type PlanItem } from "@/lib/business";
import { HQ, archiveDue, coverage, monthLabel, overdueAll, processes, processOf, runInfo, type OpsView } from "@/lib/matrix";

// The operating wheel: the standard operations structure every process of every function goes round, in a loop.
// Plan → Schedule → Run → Record → Measure → Review → Archive → Plan. Each stage reads what the previous one wrote:
// plan items and budgets set the work; cadences schedule process runs per branch; runs write the journal; the journal
// gives coverage, on-time rate and deviations; the operations review turns them into plan items and matrix changes;
// archiving closes the reviewed month and freezes its runs.

export const stages = ["Plan", "Schedule", "Run", "Record", "Measure", "Review", "Archive"] as const;
export type Stage = (typeof stages)[number];

export interface StageInfo { stage: Stage; value: string; detail: string; href: string; alert: boolean }
export interface WheelState {
  stages: StageInfo[]; next: Stage; dueSoon: { branchId: string; procId: string; due: string }[]; reviewDue: string; lastReview: string | null;
  archive: ReturnType<typeof archiveDue>;
}

const REVIEW = "ops-review";

export function wheel(plan: PlanItem[], log: OpEntry[], ops: OpsView, spendFor: (costCenter: string) => number = () => 0): WheelState {
  // Plan: open work this quarter, and cost centers close to their budget.
  const openItems = plan.filter((i) => i.q === currentQuarter && i.status !== "Done");
  const atRisk = openItems.filter((i) => i.status === "At risk" || i.status === "Blocked").length;
  const hot = companyBranches.filter((b) => budgetFor(b.costCenter, currentQuarter, spendFor(b.costCenter)).used > 0.9).length;

  // Schedule: runs due in the next 14 days, and overdue ones.
  const horizon = addDays(asOf, 14);
  const dueSoon = companyBranches.flatMap((b) => processes.map((p) => ({ branchId: b.id, procId: p.id, r: runInfo(b.id, p, ops) })))
    .filter((x) => x.r.due && !x.r.overdue && x.r.due <= horizon).map((x) => ({ branchId: x.branchId, procId: x.procId, due: x.r.due! }))
    .sort((a, b) => a.due.localeCompare(b.due));
  const late = overdueAll(ops);

  // Run and record.
  const open = ops.open.size;
  const procEntries = log.filter((o) => o.kind === "Process");
  const today = procEntries.filter((o) => o.live).length;
  const qStart = `${asOf.slice(0, 4)}-${String((Number(currentQuarter[1]) - 1) * 3 + 1).padStart(2, "0")}-01`;
  const doneQ = procEntries.filter((o) => o.event === "run-done" && o.date >= qStart);

  // Measure: coverage across the group, on-time share of tracked periodic processes, deviations this quarter.
  const cov = companyBranches.map((b) => coverage(b.id, processes, ops));
  const avgCov = cov.reduce((s, c) => s + c.score, 0) / cov.length;
  const tracked = companyBranches.flatMap((b) => processes.map((p) => runInfo(b.id, p, ops))).filter((r) => r.due);
  const onTime = tracked.length ? 1 - tracked.filter((r) => r.overdue).length / tracked.length : 1;
  const deviations = procEntries.filter((o) => o.event === "deviation" && o.date >= qStart).length;
  const rescheduled = procEntries.filter((o) => o.event === "reschedule" && o.date >= qStart).length;

  // Review: the monthly operations review at HQ.
  const reviewInfo = runInfo(HQ, processOf(REVIEW), ops);
  const lastReview = reviewInfo.last;
  const reviewDue = reviewInfo.due ?? asOf;
  const actions = plan.filter((i) => i.note?.startsWith("From operations review")).length;
  const escalated = ops.escalated.size;

  // Archive: the last archived month, and the next ended month waiting to be closed.
  const archive = archiveDue(ops, log);
  const archived = ops.archivedThrough;

  const stagesOut: StageInfo[] = [
    { stage: "Plan", value: `${openItems.length}`, detail: `open ${currentQuarter} items · ${atRisk} at risk · ${hot} budgets > 90%`, href: "/business/plan", alert: atRisk > 0 || hot > 0 },
    { stage: "Schedule", value: `${dueSoon.length}`, detail: `runs due in 14 days · ${late.length} overdue`, href: late.length ? "/business/triage" : "/business/operations", alert: late.length > 0 },
    { stage: "Run", value: `${open}`, detail: `runs in progress · ${doneQ.length} done in ${currentQuarter}${ops.pending.size ? ` · ${ops.pending.size} approvals waiting` : ""}`, href: "/business/operations", alert: false },
    { stage: "Record", value: `${today}`, detail: `journal entries today · ${procEntries.length} process entries`, href: "/business/journey", alert: false },
    { stage: "Measure", value: `${Math.round(onTime * 100)}%`, detail: `runs on time · coverage ${Math.round(avgCov * 100)}% · ${deviations} deviations${rescheduled ? ` · ${rescheduled} rescheduled` : ""}`, href: "/business/kpis", alert: onTime < 0.9 || deviations > 0 },
    { stage: "Review", value: lastReview ? `${-daysUntil(lastReview)} d` : "—", detail: `since the last review · next due ${reviewDue} · ${actions} actions${escalated ? ` · ${escalated} escalated` : ""}`, href: `/business/processes/${REVIEW}#branch=${HQ}`, alert: reviewInfo.overdue },
    { stage: "Archive", value: archived ? monthLabel(archived).slice(0, 3) : "—",
      detail: archive ? `${monthLabel(archive.period)} to archive · ${archive.runs} runs · ${archive.deviations} deviations` : `every ended month archived${archived ? ` · last ${monthLabel(archived)}` : ""}`,
      href: "/business/operations", alert: !!archive?.late },
  ];
  const next = stagesOut.find((s) => s.alert)?.stage ?? "Run";
  return { stages: stagesOut, next, dueSoon, reviewDue, lastReview, archive };
}
