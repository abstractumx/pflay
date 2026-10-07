"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { StatusPill } from "@/components/ui";
import { companyBranches, shortDate, type OpEntry } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { coverage, functions, operations, overdueAll, processes, processOf, runInfo } from "@/lib/matrix";
import { haptic } from "@/lib/haptics";

// The operations journal: the Business Journey's Process entries, one lane per branch. A run (start, steps, close)
// shows as one card. Deep link #branch=<id> opens that lane on small screens. Spec: §5.17.

type Ev = "all" | "runs" | "state" | "deviation" | "review";
interface RunCard { kind: "run"; key: string; branchId: string; procId: string; date: string; time?: string; start?: OpEntry; end?: OpEntry; steps: number }
interface One { kind: "one"; key: string; e: OpEntry }
type Item = RunCard | One;

function lane(entries: OpEntry[]): Item[] {
  const runs = new Map<string, RunCard>(), out: Item[] = [];
  for (const e of entries) {
    if (e.runId && (e.event === "run-start" || e.event === "step" || e.event === "run-done")) {
      let r = runs.get(e.runId);
      if (!r) { r = { kind: "run", key: e.runId, branchId: e.branchId, procId: e.procId!, date: e.date, time: e.time, steps: 0 }; runs.set(e.runId, r); out.push(r); }
      if (e.event === "run-start") r.start = e;
      if (e.event === "step") r.steps += 1;
      if (e.event === "run-done") { r.end = e; r.date = e.date; r.time = e.time ?? r.time; }
    } else out.push({ kind: "one", key: e.id, e });
  }
  const at = (i: Item) => (i.kind === "run" ? `${i.date}${i.time ?? ""}` : `${i.e.date}${i.e.time ?? ""}`);
  return out.sort((a, b) => at(b).localeCompare(at(a)));
}

export default function OperationsJournal() {
  const { log, ops } = useBusiness();
  const [fn, setFn] = useState("all");
  const [op, setOp] = useState("all");
  const [ev, setEv] = useState<Ev>("all");
  const [focus, setFocus] = useState("nyc");
  useEffect(() => {
    const t = setTimeout(() => {
      const m = window.location.hash.match(/branch=(\w+)/);
      if (m && companyBranches.some((b) => b.id === m[1])) setFocus(m[1]);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const keep = (e: OpEntry) => e.kind === "Process" && !!e.procId && (fn === "all" || e.fn === fn) && (op === "all" || e.op === op) && (
    ev === "all" || (ev === "runs" && !!e.runId) || (ev === "state" && e.event === "state") || (ev === "deviation" && e.event === "deviation") || (ev === "review" && (e.event === "review" || e.procId === "ops-review")));
  const entries = log.filter(keep);
  const sel = "border border-line bg-black px-2 py-1.5 font-mono text-sm outline-none focus:border-live";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select value={fn} onChange={(e) => setFn(e.target.value)} aria-label="Function" className={sel}>
          <option value="all">All functions</option>{functions.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
        <select value={op} onChange={(e) => setOp(e.target.value)} aria-label="Operation" className={sel}>
          <option value="all">All operations</option>{operations.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <div role="radiogroup" aria-label="Event" className="flex flex-wrap border border-line p-0.5">
          {(["all", "runs", "state", "deviation", "review"] as const).map((k) => (
            <button key={k} role="radio" aria-checked={ev === k} onClick={() => { haptic("selection"); setEv(k); }} className={`hud-label px-2.5 py-1.5 ${ev === k ? "bg-live/15 text-live" : "text-label-2"}`}>{k}</button>
          ))}
        </div>
        <Link href="/business/journey" className="hud-label ml-auto text-live">Business journey →</Link>
      </div>

      {/* small screens: one lane */}
      <div role="radiogroup" aria-label="Branch" className="flex flex-wrap gap-1.5 lg:hidden">
        {companyBranches.map((b) => (
          <button key={b.id} role="radio" aria-checked={focus === b.id} onClick={() => setFocus(b.id)} className={`num border px-2 py-1 text-[11px] ${focus === b.id ? "border-live bg-live/10" : "border-line"}`}>{b.iata}</button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 2xl:grid-cols-7">
        {companyBranches.map((b) => (
          <div key={b.id} className={focus === b.id ? "" : "hidden lg:block"}>
            <Lane branchId={b.id} items={lane(entries.filter((e) => e.branchId === b.id))} ops={ops} fn={fn} />
          </div>
        ))}
      </div>
    </div>
  );
}

function Lane({ branchId, items, ops, fn }: { branchId: string; items: Item[]; ops: ReturnType<typeof useBusiness>["ops"]; fn: string }) {
  const b = companyBranches.find((x) => x.id === branchId)!;
  const list = processes.filter((p) => fn === "all" || p.fn === fn);
  const cov = coverage(branchId, list, ops);
  const late = overdueAll(ops, branchId).filter((x) => fn === "all" || x.p.fn === fn);
  const open = [...ops.open.values()].filter((o) => o.branchId === branchId && (fn === "all" || o.fn === fn));
  const due = list.map((p) => ({ p, r: runInfo(branchId, p, ops) })).filter((x) => x.r.due && !x.r.overdue).sort((x, y) => x.r.due!.localeCompare(y.r.due!)).slice(0, 3);
  return (
    <section className="glass flex max-h-[80vh] min-w-0 flex-col" aria-label={`${b.city} lane`}>
      <header className="space-y-1 border-b border-line p-2.5">
        <p className="flex items-baseline justify-between"><span className="font-semibold">{b.city}</span><span className="num text-[11px] text-label-3">{b.iata}</span></p>
        <p className="num text-[10.5px] uppercase text-label-3">{Math.round(cov.score * 100)}% · <span className={cov.gap ? "text-critical" : ""}>{cov.gap} gaps</span> · <span className={late.length ? "text-delayed" : ""}>{late.length} late</span> · {open.length} open</p>
      </header>
      <div className="flex-1 space-y-2 overflow-y-auto p-2">
        {open.map((o) => <Link key={o.runId} href={`/business/processes/${o.procId}#branch=${branchId}`} className="block border border-live/40 bg-live/5 p-2 text-xs"><span className="hud-label text-live">Running · </span>{processOf(o.procId!).code} {processOf(o.procId!).title}</Link>)}
        {late.slice(0, 4).map((x) => (
          <Link key={x.p.id} href={`/business/processes/${x.p.id}#branch=${branchId}`} className="block border border-delayed/40 bg-delayed/5 p-2 text-xs">
            <span className="hud-label text-delayed">Overdue {x.r.daysLate} d · </span>{x.p.code} {x.p.title}
          </Link>
        ))}
        {late.length > 4 && <p className="hud-label text-delayed">+{late.length - 4} more overdue</p>}
        {due.map((x) => <p key={x.p.id} className="text-[11px] text-label-3"><span className="num">Due {shortDate(x.r.due!)}</span> · {x.p.code}</p>)}
        <div className="h-px bg-separator" />
        {items.length === 0 && <p className="text-xs text-label-3">No entries.</p>}
        {items.map((i) => (i.kind === "run" ? <RunCardView key={i.key} r={i} /> : <OneView key={i.key} e={i.e} />))}
      </div>
    </section>
  );
}

function RunCardView({ r }: { r: RunCard }) {
  const p = processOf(r.procId);
  const status = r.end?.status ?? "info";
  return (
    <Link href={`/business/processes/${r.procId}#branch=${r.branchId}`} className="block space-y-1 border border-line p-2 hover:border-live">
      <p className="flex flex-wrap items-center justify-between gap-1"><span className="num text-[10.5px] text-label-3">{r.time ?? shortDate(r.date)}</span>
        <StatusPill status={status} text={!r.end ? "Open" : status === "onTime" ? "Done" : /deviation/i.test(r.end.title) ? "Deviation" : "Partial"} /></p>
      <p className="text-xs font-semibold">{p.code} · {p.title}</p>
      <p className="font-mono text-[10px] uppercase text-label-3">{r.start ? `${r.steps} step${r.steps === 1 ? "" : "s"} ticked` : r.end?.detail}</p>
    </Link>
  );
}

function OneView({ e }: { e: OpEntry }) {
  return (
    <Link href={e.href ?? "#"} className="block space-y-1 border border-line p-2 hover:border-live">
      <p className="flex flex-wrap items-center justify-between gap-1"><span className="num text-[10.5px] text-label-3">{e.time ?? shortDate(e.date)}</span>{e.status && <StatusPill status={e.status} text={e.event} />}</p>
      <p className="text-xs font-semibold">{e.title}</p>
      <p className="text-[11px] text-label-3">{e.detail}</p>
    </Link>
  );
}
