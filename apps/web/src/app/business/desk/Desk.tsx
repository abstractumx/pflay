"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bot, CalendarClock, CheckCircle2, Hand, ShieldCheck, TriangleAlert, Users } from "lucide-react";
import { SectionLabel, StatusPill } from "@/components/ui";
import { addDays, asOf, branchOf, companyBranches, people, shortDate } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import type { BizAgent } from "@/lib/agents";
import { functionOf, HQ, operations, processes, processOf, runInfo, stateAt, triageQueue } from "@/lib/matrix";
import type { DeskSteps, PeopleStep } from "@/lib/ops/desk";
import type { Load } from "@/lib/ops/load";
import { approversFor, modeHint, modeLabel, personFor } from "@/lib/ops/modes";
import { haptic } from "@/lib/haptics";
import { Kpi } from "../parts";

// My desk (SEC-06.11, ADR 0014): one person's work only — approvals waiting, steps they do in open runs, late runs
// they own, and their steps in runs due in the next 14 days — grouped by operation. The agents' work is a separate
// tab, never mixed in; the team's monthly load is a third. The person is the store's `me` ("acting as"), kept across
// pages. Deep links: #person=<name>, #tab=agents|team.
type Tab = "mine" | "agents" | "team";
const sel = "border border-line bg-black px-2 py-1.5 font-mono text-sm outline-none focus:border-live";
const modeIcon = { approve: ShieldCheck, "two-person": Users, human: Hand } as const;

interface Task { key: string; kind: "approval" | "step" | "late" | "soon"; procId: string; branchId: string; op: string; title: string; detail: string; date?: string; approvalId?: string; mode?: PeopleStep["mode"] }

export default function Desk({ steps, load, agents }: { steps: DeskSteps; load: Load; agents: BizAgent[] }) {
  const { ops, log, me, setMe, decideApproval, checkStep } = useBusiness();
  const [tab, setTab] = useState<Tab>("mine");
  const [op, setOp] = useState("all");
  useEffect(() => {
    const t = setTimeout(() => {
      const h = new URLSearchParams(window.location.hash.slice(1));
      const n = h.get("person"), tb = h.get("tab");
      if (n && people.some((p) => p.name === n)) setMe(n);
      if (tb === "agents" || tb === "team") setTab(tb);
    }, 0);
    return () => clearTimeout(t);
  }, [setMe]);

  // ── The person's tasks ──
  const where = (procId: string, branchId: string) => (processOf(procId).central ? HQ : branchId);
  const ticked = (runId: string) => new Set(log.filter((o) => o.runId === runId && o.event === "step").map((o) => o.step));
  const tasksFor = (name: string): Task[] => {
    const out: Task[] = [];
    // 1. Approvals waiting for them.
    for (const [id, x] of ops.pending) {
      const r = x.request, a = r.approval!;
      if (!a.approvers.includes(name) || x.approvedBy.includes(name)) continue;
      out.push({ key: `a-${id}`, kind: "approval", procId: r.procId!, branchId: r.branchId, op: processOf(r.procId!).op, approvalId: id, mode: a.mode,
        title: r.title.replace(/^(Two-person approval|Approval) · /, ""), detail: `prepared by ${a.agent}${a.approvers.length > 1 ? ` · with ${a.approvers.filter((n) => n !== name).join(", ")}${x.approvedBy.length ? " ✓" : ""}` : ""}` });
    }
    // 2. Their steps in open runs: human steps of any run, and the decisions of runs run by hand (an agent run asks
    //    for those as approvals instead).
    for (const run of ops.open.values()) {
      if (!run.procId || !run.runId) continue;
      const p = processOf(run.procId), done = ticked(run.runId);
      for (const s of steps.people[p.id] ?? []) {
        if (done.has(s.i) || (run.agent && s.mode !== "human")) continue;
        if ([...ops.pending.values()].some((x) => x.request.runId === run.runId && x.request.step === s.i)) continue;
        const who = s.mode === "human" ? [personFor(s.role, where(p.id, run.branchId), p, ops)] : approversFor(s, p, run.branchId, ops);
        if (!who.includes(name)) continue;
        out.push({ key: `s-${run.runId}-${s.i}`, kind: "step", procId: p.id, branchId: run.branchId, op: p.op, mode: s.mode,
          title: `${p.code} step ${s.i + 1} · ${s.title}`, detail: `${modeLabel[s.mode]} · run started ${shortDate(run.date)}${run.agent ? ` · agent ${run.agent} did its part` : ""}` });
      }
    }
    // 3. Late runs they own.
    for (const x of triageQueue(ops).filter((x) => x.owner === name)) {
      out.push({ key: `l-${x.key}`, kind: "late", procId: x.p.id, branchId: x.branchId, op: x.p.op, date: x.r.due ?? undefined,
        title: `${x.p.code} · ${x.p.title}`, detail: `${x.r.daysLate} d late · ${x.level === "You" ? "L4" : x.level === "Review" ? "L3 · monthly review" : x.level === "Branch head" ? "L2 · branch head" : "L1"} · start it, or decide it in triage` });
    }
    // 4. Runs due in the next 14 days where they have a step.
    const horizon = addDays(asOf, 14);
    for (const b of companyBranches) for (const p of processes) {
      const s = stateAt(b.id, p.id, ops);
      if (s === "N/A" || s === "Gap" || (s === "HQ" && b.id !== HQ)) continue;
      const r = runInfo(b.id, p, ops);
      if (!r.due || r.overdue || r.due > horizon || [...ops.open.values()].some((o) => o.procId === p.id && o.branchId === b.id)) continue;
      const mine = (steps.people[p.id] ?? []).filter((st) => (st.mode === "human" ? [personFor(st.role, where(p.id, b.id), p, ops)] : approversFor(st, p, b.id, ops)).includes(name));
      if (!mine.length) continue;
      out.push({ key: `u-${b.id}-${p.id}`, kind: "soon", procId: p.id, branchId: b.id, op: p.op, date: r.due,
        title: `${p.code} · ${p.title}`, detail: `due ${shortDate(r.due)} · your step${mine.length > 1 ? "s" : ""} ${mine.map((x) => x.i + 1).join(", ")} of ${steps.total[p.id]} · ${steps.agentSteps[p.id]} by the agent` });
    }
    return out;
  };
  const tasks = tasksFor(me);
  const shown = tasks.filter((t) => op === "all" || t.op === op);
  const now = shown.filter((t) => t.kind === "approval" || t.kind === "step");
  const late = shown.filter((t) => t.kind === "late");
  const soon = shown.filter((t) => t.kind === "soon").sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  const mineLoad = load.people.find((x) => x.name === me);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="hud-label text-label-3">Acting as</span>
        <select value={me} onChange={(e) => { haptic("selection"); setMe(e.target.value); }} aria-label="Person" className={sel}>
          {people.map((p) => <option key={p.id} value={p.name}>{p.name} · {p.role} · {branchOf(p.branchId).city}</option>)}
        </select>
        <div role="tablist" aria-label="View" className="ml-auto flex border border-line p-0.5">
          {([["mine", `My tasks · ${tasks.filter((t) => t.kind !== "soon").length}`], ["agents", "Agents"], ["team", "Team load"]] as const).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => { haptic("selection"); setTab(k); }}
              className={`hud-label px-3 py-1.5 ${tab === k ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>{label}</button>
          ))}
        </div>
      </div>

      {tab === "mine" && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Kpi label="Do now" value={`${tasks.filter((t) => t.kind === "approval" || t.kind === "step").length}`} sub="approvals and your steps" tone={tasks.some((t) => t.kind === "approval" || t.kind === "step") ? "var(--watch)" : undefined} />
            <Kpi label="Late, you own" value={`${tasks.filter((t) => t.kind === "late").length}`} sub="runs past due" tone={tasks.some((t) => t.kind === "late") ? "var(--delayed)" : undefined} />
            <Kpi label="Next 14 days" value={`${tasks.filter((t) => t.kind === "soon").length}`} sub="runs with a step of yours" />
            <Kpi label="Your month" value={mineLoad ? `${Math.round(mineLoad.approve + mineLoad.twoPerson + mineLoad.human)}` : "0"} sub="approvals and steps · the rest is agents'" />
          </div>
          <div role="radiogroup" aria-label="Operation" className="flex flex-wrap border border-line p-0.5">
            {[{ id: "all", name: "All operations" }, ...operations].map((o) => {
              const n = tasks.filter((t) => o.id === "all" || t.op === o.id).length;
              return (
                <button key={o.id} role="radio" aria-checked={op === o.id} onClick={() => { haptic("selection"); setOp(o.id); }} disabled={!n && o.id !== "all"}
                  className={`hud-label px-2.5 py-1.5 disabled:opacity-30 ${op === o.id ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>{o.name} {n > 0 && <span className="num text-label-3">{n}</span>}</button>
              );
            })}
          </div>

          <TaskList code="01" title="Do now" empty={`Nothing for ${me} to do right now. Agents are working; approvals and your steps appear here when a run needs you.`}
            tasks={now} render={(t) => t.kind === "approval"
              ? <ApprovalCard key={t.key} t={t} me={me} onDecide={decideApproval} />
              : <StepCard key={t.key} t={t} onDone={() => { const [, runId, i] = t.key.match(/^s-(.+)-(\d+)$/)!; haptic("success"); checkStep(runId, Number(i), t.title.replace(/^.*? · /, ""), me); }} />} />
          <TaskList code="02" title="Late runs you own" empty="None. Your runs are on time." tasks={late} render={(t) => <PlainCard key={t.key} t={t} Icon={TriangleAlert} tone="text-delayed" />} />
          <TaskList code="03" title="Coming up · next 14 days" empty="Nothing scheduled for you in the next two weeks." tasks={soon} render={(t) => <PlainCard key={t.key} t={t} Icon={CalendarClock} tone="text-label-2" />} />
        </>
      )}

      {tab === "agents" && <AgentsTab agents={agents} steps={steps} load={load} />}
      {tab === "team" && <TeamTab load={load} pick={(n) => { setMe(n); setTab("mine"); }} me={me} waiting={(n) => tasksFor(n).filter((t) => t.kind === "approval" || t.kind === "step").length} />}
    </div>
  );
}

function TaskList({ code, title, tasks, empty, render }: { code: string; title: string; tasks: Task[]; empty: string; render: (t: Task) => React.ReactNode }) {
  // Grouped by operation, so a person works one kind of work at a time.
  const groups = operations.map((o) => ({ o, list: tasks.filter((t) => t.op === o.id) })).filter((g) => g.list.length);
  return (
    <section className="space-y-2">
      <SectionLabel code={code}>{title} · {tasks.length}</SectionLabel>
      {tasks.length === 0 ? <p className="glass p-3 text-sm text-label-3">{empty}</p> : groups.map(({ o, list }) => (
        <div key={o.id} className="space-y-1.5">
          <p className="hud-label text-label-3">{o.name} · {list.length}</p>
          {list.map(render)}
        </div>
      ))}
    </section>
  );
}

function Where({ t }: { t: Task }) {
  const p = processOf(t.procId);
  return <span className="hud-label shrink-0 text-label-3">{branchOf(t.branchId).iata} · {functionOf(p.fn).name}</span>;
}

function ApprovalCard({ t, me, onDecide }: { t: Task; me: string; onDecide: (id: string, by: string, ok: boolean, note?: string) => void }) {
  const [note, setNote] = useState("");
  const Icon = modeIcon[t.mode ?? "approve"];
  const decide = (ok: boolean) => { if (!ok && !note.trim()) return; haptic(ok ? "success" : "warning"); onDecide(t.approvalId!, me, ok, note.trim() || undefined); setNote(""); };
  return (
    <div className="glass space-y-2 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill status={t.mode === "two-person" ? "delayed" : "watch"} text={modeLabel[t.mode ?? "approve"]} />
        <Link href={`/business/processes/${t.procId}#branch=${t.branchId}`} className="min-w-0 flex-1 truncate font-semibold hover:text-live"><Icon size={13} className="mr-1.5 inline" aria-hidden />{t.title}</Link>
        <Where t={t} />
      </div>
      <p className="font-mono text-[10.5px] uppercase text-label-3"><Bot size={11} className="mr-1 inline" aria-hidden />{t.detail}</p>
      {t.mode === "two-person" && <p className="text-xs text-label-2">{modeHint["two-person"]}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (required to reject)" aria-label="Note" className={`${sel} min-w-48 flex-1`} />
        <button onClick={() => decide(true)} className="hud-label bg-on-time px-3 py-1.5 font-bold text-black">Approve</button>
        <button onClick={() => decide(false)} disabled={!note.trim()} className="hud-label border border-delayed px-3 py-1.5 text-delayed disabled:opacity-40">Reject</button>
      </div>
    </div>
  );
}

function StepCard({ t, onDone }: { t: Task; onDone: () => void }) {
  const Icon = modeIcon[t.mode ?? "human"];
  return (
    <div className="glass flex flex-wrap items-center gap-2 p-3">
      <Icon size={14} className="shrink-0 text-info" aria-hidden />
      <Link href={`/business/processes/${t.procId}#branch=${t.branchId}`} className="min-w-0 flex-1 hover:text-live">
        <span className="block truncate font-semibold">{t.title}</span>
        <span className="hud-label block text-label-3">{t.detail}</span>
      </Link>
      <Where t={t} />
      <button onClick={onDone} className="hud-label inline-flex items-center gap-1.5 border border-on-time px-3 py-1.5 text-on-time"><CheckCircle2 size={12} aria-hidden /> Done</button>
    </div>
  );
}

function PlainCard({ t, Icon, tone }: { t: Task; Icon: typeof Bot; tone: string }) {
  return (
    <Link href={t.kind === "late" ? `/business/triage#branch=${t.branchId}&fn=${processOf(t.procId).fn}` : `/business/processes/${t.procId}#branch=${t.branchId}`}
      className="glass flex flex-wrap items-center gap-2 px-3 py-2 hover:border-live">
      <Icon size={14} className={`shrink-0 ${tone}`} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{t.title}</span>
        <span className={`hud-label block ${t.kind === "late" ? "text-delayed" : "text-label-3"}`}>{t.detail}</span>
      </span>
      <Where t={t} />
    </Link>
  );
}

// The agents' side, apart from the person's: each agent's runs open, what it has done, what waits on people.
function AgentsTab({ agents, steps, load }: { agents: BizAgent[]; steps: DeskSteps; load: Load }) {
  const { ops, log } = useBusiness();
  const fnAgents = agents.filter((a) => a.fn);
  return (
    <section className="space-y-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Agent steps" value={`${Math.round((load.agentSteps / load.steps) * 100)}%`} sub={`of ${load.steps.toLocaleString("en")} steps a month`} />
        <Kpi label="Agent runs open" value={`${[...ops.open.values()].filter((o) => o.agent).length}`} sub="started with Agent run" />
        <Kpi label="Waiting on people" value={`${ops.pending.size}`} sub="approvals asked" tone={ops.pending.size ? "var(--watch)" : undefined} />
        <Kpi label="Done by agents" value={`${log.filter((o) => o.event === "step" && /done by biz-/.test(o.detail)).length}`} sub="steps this session" />
      </div>
      <SectionLabel code="01">Agents · one per function</SectionLabel>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
        {fnAgents.map((a) => {
          const mine = processes.filter((p) => p.fn === a.fn);
          const share = mine.reduce((s, p) => s + steps.agentSteps[p.id], 0) / Math.max(1, mine.reduce((s, p) => s + steps.total[p.id], 0));
          const open = [...ops.open.values()].filter((o) => o.agent === a.id);
          const waiting = [...ops.pending.values()].filter((x) => x.request.approval!.agent === a.id);
          const done = log.filter((o) => o.event === "step" && o.detail.includes(`done by ${a.id}`)).length;
          return (
            <div key={a.id} className="glass space-y-2 p-3">
              <p className="flex items-center gap-2"><Bot size={14} className="text-live" aria-hidden /><span className="num text-sm">{a.id}</span>
                <span className="hud-label ml-auto text-label-3">{functionOf(a.fn!).name}</span></p>
              <p className="hud-label text-label-3">{mine.length} processes · {Math.round(share * 100)}% of their steps are agent work</p>
              <p className="num text-[12px] text-label-2">{open.length} run{open.length === 1 ? "" : "s"} open · {done} steps done · <span className={waiting.length ? "text-watch" : ""}>{waiting.length} waiting on people</span></p>
              {open.slice(0, 3).map((o) => (
                <Link key={o.runId} href={`/business/processes/${o.procId}#branch=${o.branchId}`} className="block truncate text-[12px] hover:text-live">→ {processOf(o.procId!).code} {processOf(o.procId!).title} · {branchOf(o.branchId).iata}</Link>
              ))}
            </div>
          );
        })}
      </div>
      <p className="font-mono text-[10.5px] uppercase text-label-3">{modeHint.agent} Start an agent run from any process sheet.</p>
    </section>
  );
}

function TeamTab({ load, pick, me, waiting }: { load: Load; pick: (name: string) => void; me: string; waiting: (name: string) => number }) {
  return (
    <section className="space-y-2">
      <SectionLabel code="01">Load by person · per month</SectionLabel>
      <div className="glass overflow-x-auto">
        <table className="w-full min-w-[34rem] text-sm">
          <thead>
            <tr className="hud-label text-left text-label-3">
              <th className="px-3 py-2 font-normal">Person</th>
              <th className="px-3 py-2 text-right font-normal">Approve</th>
              <th className="px-3 py-2 text-right font-normal">Two-person</th>
              <th className="px-3 py-2 text-right font-normal">Human steps</th>
              <th className="px-3 py-2 text-right font-normal">Do now</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-separator">
            {load.people.map((x) => {
              const who = people.find((p) => p.name === x.name), n = waiting(x.name);
              return (
                <tr key={x.name} className={x.name === me ? "bg-live/5" : ""}>
                  <td className="px-3 py-1.5"><button onClick={() => pick(x.name)} className="text-left hover:text-live">{x.name}</button>
                    <span className="hud-label ml-2 text-label-3">{who ? `${who.role} · ${branchOf(who.branchId).city}` : ""}</span></td>
                  <td className="num px-3 py-1.5 text-right">{x.approve}</td>
                  <td className="num px-3 py-1.5 text-right">{x.twoPerson}</td>
                  <td className="num px-3 py-1.5 text-right">{x.human}</td>
                  <td className={`num px-3 py-1.5 text-right ${n ? "text-watch" : "text-label-3"}`}>{n}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[10.5px] uppercase text-label-3">Sample estimate: each step&apos;s mode × its process cadence × the branches that run it (per-event = 2 a month). Pick a person to see their desk.</p>
    </section>
  );
}

