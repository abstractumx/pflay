"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";
import {
  asOf, branchOf, sampleAssets, shortDate, sampleContracts, samplePlan, seedLog,
  type Asset, type Contract, type ContractStatus, type OpEntry, type PlanItem, type PlanStatus,
} from "@/lib/business";
import { archiveDue, HQ, monthLabel, opsView, ownerAt, processOf, procStatus, runInfo, seedArchives, seedRuns, stateAt, type OpsView, type ProcState } from "@/lib/matrix";
import type { CheckedDecision } from "@/lib/ops/triage";
import { approversFor, modeOf } from "@/lib/ops/modes";
import type { ProcessStep } from "@/lib/ops/types";

export type AgentStep = Pick<ProcessStep, "title" | "role" | "detail" | "mode">;
import { casesOf, seedCases, sideRuns, stageSignals, type CaseKind } from "@/lib/ops/cases";
import { inModel, labelOf, subscribers } from "@/lib/ops/design/chain";
import type { BusinessModel, ProcessMeta } from "@/lib/ops/types";
import { useTrip, type TripBusiness } from "@/lib/store";

// Business store (SEC-06): the company's plan, contracts and assets, in memory like the trip store.
// Every change writes an entry to the Business Journey (`log`), the single record of operations. Spec: §5.17.

type NewOp = Omit<OpEntry, "id" | "date" | "time" | "lane" | "live"> & Partial<Pick<OpEntry, "lane">>;

interface BusinessStore {
  plan: PlanItem[];
  contracts: Contract[];
  assets: Asset[];
  log: OpEntry[];
  ops: OpsView;
  record: (op: NewOp) => void;
  addItem: (i: Omit<PlanItem, "id">) => void;
  setItemStatus: (id: string, status: PlanStatus, progress?: number) => void;
  setContractStatus: (id: string, status: ContractStatus) => void;
  addAsset: (a: Omit<Asset, "id">) => void;
  tagTrip: (b: TripBusiness | null) => void;
  setProcState: (branchId: string, procId: string, state: ProcState, note?: string) => void;
  startRun: (branchId: string, procId: string) => string;
  checkStep: (runId: string, step: number, title: string, by?: string) => void;
  // Closing a run done fires its `emits` plus the `raised` exceptions picked; closing with a deviation fires
  // deviation.logged. Listening processes start a run (see fire).
  finishRun: (runId: string, outcome: "done" | "deviation", note?: string, raised?: string[]) => void;
  logDeviation: (branchId: string, procId: string, note: string) => void;
  // Agent runs (ADR 0014): the function's agent does its steps, asks the named people to approve the rest and leaves
  // human steps to people; the run closes by itself when every step is done.
  agentRun: (branchId: string, procId: string, steps: AgentStep[], agent: string) => string;
  decideApproval: (id: string, by: string, ok: boolean, note?: string) => void;
  // Who is using the Business sector ("acting as"): the desk and the process sheet show that person's work first.
  me: string;
  setMe: (name: string) => void;
  rescheduleRun: (branchId: string, procId: string, due: string, reason: string) => void;
  reassignRun: (branchId: string, procId: string, owner: string, reason: string) => void;
  escalateRun: (branchId: string, procId: string, reason: string) => void;
  applyTriage: (decisions: CheckedDecision[], source: string) => void;
  archivePeriod: () => void;
  setModel: (model: BusinessModel) => void;
  openCase: (kind: CaseKind, branchId: string, client: string, value: number, from?: string) => string;
  advanceCase: (caseId: string) => void;
}

const Ctx = createContext<BusinessStore | null>(null);

export function BusinessProvider({ children }: { children: React.ReactNode }) {
  const { clockNow, setBusiness, business, setLens } = useTrip();
  const [plan, setPlan] = useState<PlanItem[]>(samplePlan);
  const [contracts, setContracts] = useState<Contract[]>(sampleContracts);
  const [assets, setAssets] = useState<Asset[]>(sampleAssets);
  const [me, setMe] = useState("You");
  const [log, setLog] = useState<OpEntry[]>(() => [...seedLog(), ...seedRuns(), ...seedArchives(), ...seedCases()].sort((a, b) => a.date.localeCompare(b.date)));
  const ops = opsView(log);
  const counter = useRef(0);
  const next = (p: string) => { counter.current += 1; return `${p}${counter.current}`; };

  const record = useCallback((op: NewOp) => {
    counter.current += 1;
    const entry: OpEntry = { lane: 0, ...op, id: `op${counter.current}`, date: asOf, time: clockNow(), live: true };
    setLog((l) => [...l, entry]);
  }, [clockNow]);

  const addItem = (i: Omit<PlanItem, "id">) => {
    const id = next("pi");
    setPlan((p) => [...p, { ...i, id }]);
    record({ kind: i.kind === "Visit" ? "Travel" : "Plan", title: `${i.kind} planned · ${i.title}`, detail: `${i.q} · ${branchOf(i.branchId).city} · owner ${i.owner}`,
      branchId: i.branchId, href: `/business/plan#item=${id}` });
  };

  const setItemStatus = (id: string, status: PlanStatus, progress?: number) => {
    const item = plan.find((i) => i.id === id);
    if (!item) return;
    const pct = progress ?? (status === "Done" ? 100 : item.progress);
    setPlan((p) => p.map((i) => (i.id === id ? { ...i, status, progress: pct } : i)));
    record({ kind: "Plan", title: `${item.kind} → ${status} · ${item.title}`, detail: `${item.q} · ${pct}% · was ${item.status}`, branchId: item.branchId,
      href: `/business/plan#item=${id}`, status: status === "Done" || status === "On track" ? "onTime" : status === "Blocked" ? "critical" : status === "At risk" ? "watch" : "info" });
  };

  const setContractStatus = (id: string, status: ContractStatus) => {
    const c = contracts.find((x) => x.id === id);
    if (!c) return;
    setContracts((l) => l.map((x) => (x.id === id ? { ...x, status } : x)));
    record({ kind: "Contract", title: `${status} · ${c.vendor}`, detail: `${c.what} · was ${c.status}`, branchId: c.branchId,
      amount: status === "Renewed" ? c.annual : undefined, href: `/business/contracts#contract=${id}`, status: status === "Cancelled" ? "critical" : "info" });
  };

  const addAsset = (a: Omit<Asset, "id">) => {
    const id = next("as");
    setAssets((l) => [...l, { ...a, id }]);
    record({ kind: "Asset", title: `Asset added · ${a.name}`, detail: `${a.kind} · ${branchOf(a.branchId).city}`, branchId: a.branchId, amount: a.value, href: `/business/assets#asset=${id}` });
  };

  // Tag or untag the current trip as a business trip: it then spends that cost center's budget.
  const tagTrip = (b: TripBusiness | null) => {
    const prev = business;
    setBusiness(b);
    setLens(b ? "business" : "personal"); // the lens follows the tag: a personal trip has no business side to show
    const target = b ?? prev;
    if (!target) return;
    record({ kind: "Travel", lane: 1, title: b ? `Trip tagged business · ${b.purpose}` : "Trip untagged · personal", detail: b ? `Spends ${b.costCenter}` : `No longer spends ${prev?.costCenter}`,
      branchId: target.branchId, href: "/business/budget", status: b ? "info" : "watch" });
  };

  // Operating matrix: how a process runs at a branch, and its runs. Everything is a Process entry on the journal;
  // the matrix and the operations journal read it back (lib/matrix.ts opsView).
  const procEntry = (branchId: string, procId: string, e: Omit<NewOp, "kind" | "branchId">) => {
    const p = processOf(procId);
    record({ kind: "Process", branchId, procId, fn: p.fn, op: p.op, href: `/business/processes/${procId}#branch=${branchId}`, ...e });
  };

  const setProcState = (branchId: string, procId: string, state: ProcState, note?: string) => {
    const was = stateAt(branchId, procId, ops);
    if (was === state) return;
    const p = processOf(procId);
    procEntry(branchId, procId, { event: "state", state, title: `${p.code} → ${state} · ${p.title}`,
      detail: `${branchOf(branchId).city} · was ${was}${note ? ` · ${note}` : ""}`, status: procStatus[state] ?? "info" });
  };

  const startRun = (branchId: string, procId: string) => {
    const runId = next("run");
    const p = processOf(procId);
    procEntry(branchId, procId, { event: "run-start", runId, title: `${p.code} run started · ${p.title}`, detail: branchOf(branchId).city, status: "info" });
    return runId;
  };

  const runOf = (runId: string) => log.find((o) => o.runId === runId && o.event === "run-start");

  const checkStep = (runId: string, step: number, title: string, by?: string) => {
    const r = runOf(runId);
    if (!r?.procId || log.some((o) => o.runId === runId && o.event === "step" && o.step === step)) return;
    procEntry(r.branchId, r.procId, { event: "step", runId, step, title: `Step ${step + 1} · ${title}`, detail: `${processOf(r.procId).code}${by ? ` · ${by}` : ""}`, status: "onTime" });
    closeIfComplete(runId, 1);
  };

  // An agent run closes itself (done, handing on its events) once all its steps are done and nothing awaits approval.
  // `extra` counts steps written in this same handler, which the log does not hold yet.
  const closeIfComplete = (runId: string, extra: number) => {
    const r = runOf(runId);
    if (!r?.agent || !r.stepCount) return;
    const done = new Set(log.filter((o) => o.runId === runId && o.event === "step").map((o) => o.step)).size + extra;
    const waiting = [...ops.pending.values()].some((x) => x.request.runId === runId);
    if (done >= r.stepCount && !waiting) finishRun(runId, "done", `All ${r.stepCount} steps done · agent run by ${r.agent}`);
  };

  const agentRun = (branchId: string, procId: string, steps: AgentStep[], agent: string) => {
    const runId = next("run");
    const p = processOf(procId), city = branchOf(branchId).city;
    procEntry(branchId, procId, { event: "run-start", runId, agent, stepCount: steps.length, title: `${p.code} agent run started · ${p.title}`,
      detail: `${city} · ${agent}`, status: "info" });
    steps.forEach((s, i) => {
      const mode = modeOf(s);
      if (mode === "agent") {
        procEntry(branchId, procId, { event: "step", runId, step: i, title: `Step ${i + 1} · ${s.title}`, detail: `${p.code} · done by ${agent}`, status: "onTime" });
      } else if (mode === "approve" || mode === "two-person") {
        const approvers = approversFor(s, p, branchId, ops);
        procEntry(branchId, procId, { event: "approval-request", runId, step: i, approval: { id: next("apr"), mode, approvers, agent },
          title: `${mode === "two-person" ? "Two-person approval" : "Approval"} · ${p.code} step ${i + 1} · ${s.title}`,
          detail: `${city} · prepared by ${agent} · for ${approvers.join(" + ")}`, status: "watch" });
      }
    });
    // All agent work: nothing to wait for, so close now (finishRun cannot see a run started in this same handler).
    if (steps.length && steps.every((s) => modeOf(s) === "agent")) {
      procEntry(branchId, procId, { event: "run-done", runId, title: `${p.code} run done · ${p.title}`,
        detail: `${city} · ${steps.length} steps · agent run by ${agent}${p.emits?.length ? ` · hands on ${p.emits.map(labelOf).join(", ")}` : ""}`, status: "onTime" });
      fire(p.emits ?? [], branchId, p);
    }
    return runId;
  };

  // A person's decision on a prepared step. Approval by every approver ticks the step (and may close the run);
  // a rejection leaves the step open for a person, or for the agent to prepare again.
  const decideApproval = (id: string, by: string, ok: boolean, note?: string) => {
    const x = ops.pending.get(id);
    const req = x?.request;
    if (!x || !req?.approval || !req.procId || !req.approval.approvers.includes(by) || x.approvedBy.includes(by)) return;
    const p = processOf(req.procId), n = (req.step ?? 0) + 1;
    procEntry(req.branchId, req.procId, { event: "approval", runId: req.runId, step: req.step, approval: { ...req.approval, by, ok },
      title: `${ok ? "Approved" : "Rejected"} by ${by} · ${p.code} step ${n}`, detail: `${branchOf(req.branchId).city}${note ? ` · ${note}` : ""}`,
      status: ok ? "onTime" : "delayed" });
    const complete = ok && req.approval.approvers.every((a) => a === by || x.approvedBy.includes(a));
    if (complete && req.runId && req.step !== undefined) {
      procEntry(req.branchId, req.procId, { event: "step", runId: req.runId, step: req.step, title: `Step ${n} · approved`,
        detail: `${p.code} · prepared by ${req.approval.agent} · approved by ${[...x.approvedBy, by].join(" + ")}`, status: "onTime" });
      // The request is still pending in this render's view; count it as cleared.
      const r = runOf(req.runId);
      if (r?.agent && r.stepCount) {
        const done = new Set(log.filter((o) => o.runId === req.runId && o.event === "step").map((o) => o.step)).size + 1;
        const waiting = [...ops.pending.values()].some((y) => y.request.runId === req.runId && y.request.approval!.id !== id);
        if (done >= r.stepCount && !waiting) finishRun(req.runId, "done", `All ${r.stepCount} steps done · agent run by ${r.agent}`);
      }
    }
  };

  // Event flow: the events a run hands on start a run of every process listening to them (`on`) — at HQ if it runs
  // centrally, else at the same branch — unless one is already open there, it is N/A there, it is outside the business
  // model, or it is the sender itself. One hop per finished run: the new runs hand on when they are closed in turn.
  const fire = (events: string[], branchId: string, from: ProcessMeta) => {
    const started = new Set<string>();
    for (const e of events) for (const p of subscribers(e)) {
      const where = p.central ? HQ : branchId, key = `${where}:${p.id}`;
      if (p.id === from.id || started.has(key) || !inModel(p.scope, ops.model) || stateAt(where, p.id, ops) === "N/A") continue;
      if ([...ops.open.values()].some((o) => o.procId === p.id && o.branchId === where)) continue;
      started.add(key);
      procEntry(where, p.id, { event: "run-start", runId: next("run"), signal: e, title: `${p.code} started · ${labelOf(e)}`,
        detail: `From ${from.code} · ${branchOf(where).city}`, status: "info" });
    }
  };

  const finishRun = (runId: string, outcome: "done" | "deviation", note?: string, raised: string[] = []) => {
    const r = runOf(runId);
    if (!r?.procId) return;
    const p = processOf(r.procId);
    const done = log.filter((o) => o.runId === runId && o.event === "step").length;
    const events = outcome === "done" ? [...(p.emits ?? []), ...raised.filter((e) => p.raises?.includes(e))] : [];
    procEntry(r.branchId, r.procId, { event: "run-done", runId, title: `${p.code} run ${outcome === "done" ? "done" : "closed with a deviation"} · ${p.title}`,
      detail: `${branchOf(r.branchId).city} · ${done} step${done === 1 ? "" : "s"} ticked${note ? ` · ${note}` : ""}${events.length ? ` · hands on ${events.map(labelOf).join(", ")}` : ""}`,
      status: outcome === "done" ? "onTime" : "watch" });
    if (outcome === "deviation") logDeviation(r.branchId, r.procId, note || `Run closed after ${done} steps`);
    else fire(events, r.branchId, p);
  };

  const logDeviation = (branchId: string, procId: string, note: string) => {
    const p = processOf(procId);
    procEntry(branchId, procId, { event: "deviation", title: `Deviation · ${p.code} ${p.title}`, detail: `${branchOf(branchId).city} · ${note}`, status: "delayed" });
    fire(["deviation.logged"], branchId, p);
  };

  // Triage of overdue runs (/business/triage). Each decision is a journal entry; it holds until the next finished run.
  // A reschedule keeps the original due date in the detail, so Measure can still count it as late.
  const rescheduleRun = (branchId: string, procId: string, due: string, reason: string) => {
    const p = processOf(procId), was = runInfo(branchId, p, ops).due;
    procEntry(branchId, procId, { event: "reschedule", due, title: `${p.code} rescheduled to ${shortDate(due)} · ${p.title}`,
      detail: `${branchOf(branchId).city} · was due ${was ? shortDate(was) : "—"} · ${reason}`, status: "watch" });
  };
  const reassignRun = (branchId: string, procId: string, owner: string, reason: string) => {
    const p = processOf(procId), was = ownerAt(branchId, p, stateAt(branchId, procId, ops), ops);
    if (was === owner) return;
    procEntry(branchId, procId, { event: "reassign", owner, title: `${p.code} reassigned to ${owner} · ${p.title}`,
      detail: `${branchOf(branchId).city} · was ${was} · ${reason}`, status: "info" });
  };
  const escalateRun = (branchId: string, procId: string, reason: string) => {
    const p = processOf(procId);
    procEntry(branchId, procId, { event: "escalate", title: `${p.code} escalated to the monthly review · ${p.title}`,
      detail: `${branchOf(branchId).city} · ${reason}`, href: `/business/processes/ops-review#branch=${HQ}`, status: "delayed" });
  };
  // A batch of decisions (from the coordinator agent, checked by parseDecisions) recorded in one go.
  const applyTriage = (decisions: CheckedDecision[], source: string) => {
    for (const d of decisions) {
      const why = `${d.reason} (${source})`;
      if (d.action === "start") startRun(d.branchId, d.procId);
      if (d.action === "reschedule" && d.due) rescheduleRun(d.branchId, d.procId, d.due, why);
      if (d.action === "reassign" && d.owner) reassignRun(d.branchId, d.procId, d.owner, why);
      if (d.action === "escalate") escalateRun(d.branchId, d.procId, why);
      if (d.action === "state" && d.state) setProcState(d.branchId, d.procId, d.state, why);
    }
  };

  // Archive (the wheel's last stage): close the next ended month; its runs are frozen from then on.
  const archivePeriod = () => {
    const due = archiveDue(ops, log);
    if (!due) return;
    record({ kind: "Process", branchId: HQ, event: "archive", period: due.period, title: `${monthLabel(due.period)} archived`,
      detail: `${due.runs} run${due.runs === 1 ? "" : "s"} · ${due.deviations} deviation${due.deviations === 1 ? "" : "s"} frozen`, href: "/business/operations", status: "info" });
  };

  // Value chain: the business model, and cases (one sale each) moving through the chain. Advancing a case completes
  // the stage's processes for that client, fires the stage's events and opens runs in every other function that
  // listens to them (IT access, capacity planning, R&D ideas…), so the whole wheel moves.
  const setModel = (model: BusinessModel) => {
    if (model === ops.model) return;
    record({ kind: "Process", branchId: HQ, event: "model", model, title: `Business model → ${model === "both" ? "services and products" : `${model}s only`}`,
      detail: `Was ${ops.model === "both" ? "services and products" : `${ops.model}s only`}`, href: "/business/value-chain", status: "info" });
  };

  const openCase = (kind: CaseKind, branchId: string, client: string, value: number, from = "attract") => {
    const caseId = next("case");
    record({ kind: "Process", branchId, event: "case-open", caseId, signal: kind, stage: from, amount: value, title: `New ${kind} sale · ${client}`,
      detail: `${branchOf(branchId).city} · ${from === "attract" ? "new client" : "upsell"}`, href: `/business/value-chain#case=${caseId}`, status: "info" });
    return caseId;
  };

  const advanceCase = (caseId: string) => {
    const c = casesOf(log).find((x) => x.id === caseId);
    const st = c?.next;
    if (!c || !st) return;
    for (const pid of st.processes) {
      const p = processOf(pid);
      const where = p.central ? HQ : c.branchId;
      procEntry(where, pid, { event: "run-done", runId: `${caseId}-${pid}`, caseId, title: `${p.code} done · ${c.client}`,
        detail: `${st.name} · ${c.kind}`, status: "onTime", amount: st.id === "collect" ? c.value : undefined });
    }
    record({ kind: "Process", branchId: c.branchId, event: "stage", caseId, stage: st.id, signal: st.emits, title: `${c.client} · ${st.name} done`,
      detail: (stageSignals[st.id] ?? []).map(labelOf).join(" · "), href: `/business/value-chain#case=${caseId}`, status: "onTime" });
    for (const { event, p } of sideRuns(st.id, c.kind)) {
      const where = p.central ? HQ : c.branchId;
      if ([...ops.open.values()].some((o) => o.procId === p.id && o.branchId === where)) continue;
      procEntry(where, p.id, { event: "run-start", runId: next("run"), caseId, title: `${p.code} started · ${labelOf(event)}`, detail: `${c.client} · ${branchOf(where).city}`, status: "info" });
    }
  };

  return (
    <Ctx.Provider value={{ plan, contracts, assets, log, ops, record, addItem, setItemStatus, setContractStatus, addAsset, tagTrip, setProcState, startRun, checkStep, finishRun, logDeviation, agentRun, decideApproval, me, setMe, rescheduleRun, reassignRun, escalateRun, applyTriage, archivePeriod, setModel, openCase, advanceCase }}>
      {children}
    </Ctx.Provider>
  );
}

export function useBusiness() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useBusiness must be used inside BusinessProvider");
  return ctx;
}
