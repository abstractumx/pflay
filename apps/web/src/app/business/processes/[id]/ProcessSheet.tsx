"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, Circle, Play } from "lucide-react";
import { SectionLabel, StatusPill, statusMeta } from "@/components/ui";
import { addDays, asOf, companyBranches, currentQuarter, shortDate } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { HQ, isArchived, ownerAt, processOf, procGlyph, procStates, procStatus, runInfo, stateAt, type ProcState } from "@/lib/matrix";
import type { StepLink } from "@/lib/ops/catalog";
import { labelOf } from "@/lib/ops/design/chain";
import { haptic } from "@/lib/haptics";

interface SheetStep { title: string; role: string; detail?: string; link: StepLink | null }

// The live side of a process: pick a branch, see its state and last run, run the steps (each tick is a journal entry),
// close the run (done, handing on its events and any exception picked, or with a deviation), and compare every branch.
// A run started in an archived month is frozen.
// Spec: §5.17.
export default function ProcessSheet({ id, steps }: { id: string; steps: SheetStep[] }) {
  const p = processOf(id);
  const { ops, log, setProcState, startRun, checkStep, finishRun, logDeviation, addItem } = useBusiness();
  const [branch, setBranch] = useState(p.central ? HQ : "nyc");
  const [note, setNote] = useState("");
  const [raised, setRaised] = useState<string[]>([]);
  const toggleRaise = (e: string) => { haptic("selection"); setRaised((r) => (r.includes(e) ? r.filter((x) => x !== e) : [...r, e])); };
  useEffect(() => {
    const t = setTimeout(() => {
      const m = window.location.hash.match(/branch=(\w+)/);
      if (m && companyBranches.some((b) => b.id === m[1])) setBranch(m[1]);
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const pickBranch = (b: string) => { haptic("selection"); setBranch(b); history.replaceState(null, "", `#branch=${b}`); };

  const state = stateAt(branch, id, ops);
  const info = runInfo(branch, p, ops);
  const open = [...ops.open.values()].find((o) => o.procId === id && o.branchId === branch);
  const frozen = !!open && isArchived(open.date, ops);
  const done = new Set(log.filter((o) => o.runId && o.runId === open?.runId && o.event === "step").map((o) => o.step));
  const entries = log.filter((o) => o.procId === id && o.branchId === branch && o.event !== "step").slice(-8).reverse();
  const city = companyBranches.find((b) => b.id === branch)!.city;
  const stateColor = (s: ProcState) => (procStatus[s] ? statusMeta[procStatus[s]!].color : "var(--label-3)");

  return (
    <div className="space-y-6">
      <div role="radiogroup" aria-label="Branch" className="flex flex-wrap gap-1.5">
        {companyBranches.map((b) => {
          const s = stateAt(b.id, id, ops), late = runInfo(b.id, p, ops).overdue;
          return (
            <button key={b.id} role="radio" aria-checked={branch === b.id} onClick={() => pickBranch(b.id)}
              className={`num inline-flex items-center gap-1.5 border px-2 py-1 text-[11px] ${branch === b.id ? "border-live bg-live/10" : "border-line"}`}>
              <span style={{ color: stateColor(s) }} aria-hidden>{procGlyph[s]}</span>{b.iata}<span className="text-label-3">{s}</span>
              {late && <span className="text-delayed">late</span>}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <div className="glass space-y-1 p-3"><p className="hud-label text-label-3">{city} · state</p>
          {procStatus[state] ? <StatusPill status={procStatus[state]!} text={state} /> : <span className="hud-label text-label-3">– N/A</span>}</div>
        <div className="glass space-y-1 p-3"><p className="hud-label text-label-3">Owner</p><p className="text-sm font-semibold">{ownerAt(branch, p, state, ops)}</p></div>
        <div className="glass space-y-1 p-3"><p className="hud-label text-label-3">Last run</p><p className="num text-sm">{info.last ? shortDate(info.last) : "—"}</p></div>
        <div className="glass space-y-1 p-3"><p className="hud-label text-label-3">Next due</p>
          <p className={`num text-sm ${info.overdue ? "text-delayed" : ""}`}>{info.due ? `${shortDate(info.due)}${info.overdue ? ` · ${info.daysLate} d late` : ""}` : p.cadence === "per-event" ? "When needed" : state === "HQ" ? "Run by HQ" : "—"}</p></div>
      </div>

      <section className="space-y-2">
        <SectionLabel code="01">Steps · {steps.length}{open ? ` · run in progress ${done.size}/${steps.length}` : ""}</SectionLabel>
        <div className="flex flex-wrap items-center gap-2">
          {!open ? (
            <button onClick={() => { haptic("success"); startRun(branch, id); }} disabled={state === "N/A"}
              className="hud-label inline-flex items-center gap-1.5 bg-live px-3 py-1.5 font-bold text-black disabled:opacity-40"><Play size={12} aria-hidden /> Start a run · {city}</button>
          ) : frozen ? (
            <span className="hud-label text-label-3">Run started in an archived month · frozen</span>
          ) : (
            <>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" aria-label="Run note" className="w-56 border border-line bg-black px-2 py-1.5 font-mono text-sm outline-none focus:border-live" />
              <button onClick={() => { haptic("success"); finishRun(open.runId!, "done", note, raised); setNote(""); setRaised([]); }} className="hud-label bg-on-time px-3 py-1.5 font-bold text-black">Close run · done</button>
              <button onClick={() => { haptic("warning"); finishRun(open.runId!, "deviation", note || "Closed with a deviation"); setNote(""); setRaised([]); }} className="hud-label border border-delayed px-3 py-1.5 text-delayed">Close with deviation</button>
              <span className="hud-label basis-full text-label-3">Done hands on: {(p.emits ?? []).map(labelOf).join(" · ")}</span>
              {!!p.raises?.length && (
                <span className="flex basis-full flex-wrap items-center gap-1.5" role="group" aria-label="Also raise">
                  <span className="hud-label text-label-3">Also raise:</span>
                  {p.raises.map((e) => (
                    <button key={e} onClick={() => toggleRaise(e)} aria-pressed={raised.includes(e)}
                      className={`hud-label border px-2 py-1 ${raised.includes(e) ? "border-watch bg-watch/15 text-watch" : "border-line text-label-2 hover:text-label"}`}>{labelOf(e)}</button>
                  ))}
                </span>
              )}
            </>
          )}
          {state === "HQ" && <span className="hud-label text-label-3">HQ runs this for {city}; runs here are extra.</span>}
        </div>
        <ol className="glass divide-y divide-separator">
          {steps.map((s, i) => {
            const ticked = done.has(i);
            return (
              <li key={i}>
                <div className="flex gap-3 px-3 py-2.5">
                  <button onClick={() => { if (open && !frozen && !ticked) { haptic("selection"); checkStep(open.runId!, i, s.title); } }} disabled={!open || frozen || ticked}
                    aria-label={ticked ? `Step ${i + 1} done` : `Mark step ${i + 1} done`} className={`mt-0.5 shrink-0 ${ticked ? "text-on-time" : open ? "text-label-2 hover:text-live" : "text-label-3"}`}>
                    {ticked ? <CheckCircle2 size={16} /> : <Circle size={16} />}
                  </button>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-semibold"><span className="num mr-2 text-[11px] text-label-3">{String(i + 1).padStart(2, "0")}</span>{s.title}</p>
                    <p className="hud-label text-label-3">{s.role}</p>
                    {s.detail && <p className="text-xs leading-relaxed text-label-2">{s.detail}</p>}
                    {s.link && <Link href={s.link.href} className="hud-label text-live hover:underline">Open · {s.link.label} →</Link>}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {id === "ops-review" && (
        <section className="space-y-2">
          <SectionLabel>Review actions → quarter plan</SectionLabel>
          <form onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget), title = String(fd.get("title") ?? "").trim(), b = String(fd.get("branch"));
            if (!title) return;
            haptic("success");
            addItem({ q: currentQuarter, kind: "Operation", title, branchId: b, date: addDays(asOf, 14), owner: String(fd.get("owner") || "You"), status: "Planned", progress: 0,
              note: `From operations review ${shortDate(asOf)}` });
            e.currentTarget.reset();
          }} className="glass grid grid-cols-1 gap-2 p-3 md:grid-cols-[1fr_9rem_9rem_auto]">
            <input name="title" placeholder="Action (e.g. close the São Paulo tax-calendar gap)" aria-label="Action" className="border border-line bg-black px-2 py-1.5 font-mono text-sm outline-none focus:border-live" />
            <select name="branch" aria-label="Branch" className="border border-line bg-black px-2 py-1.5 font-mono text-sm">{companyBranches.map((b) => <option key={b.id} value={b.id}>{b.city}</option>)}</select>
            <input name="owner" placeholder="Owner" aria-label="Owner" className="border border-line bg-black px-2 py-1.5 font-mono text-sm outline-none focus:border-live" />
            <button className="hud-label bg-live px-3 py-1.5 font-bold text-black">Add to plan</button>
          </form>
          <p className="font-mono text-[10.5px] uppercase text-label-3">Each action becomes a plan item due in two weeks · <Link href="/business/plan" className="text-live">Quarter planner →</Link></p>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="space-y-2">
          <SectionLabel code="02">{city} · state and deviations</SectionLabel>
          <div className="glass space-y-3 p-3">
            <div role="radiogroup" aria-label="State" className="flex flex-wrap gap-1">
              {procStates.map((s) => (
                <button key={s} role="radio" aria-checked={state === s} onClick={() => { haptic(s === "Gap" ? "warning" : "success"); setProcState(branch, id, s); }}
                  className={`hud-label border px-2 py-0.5 ${state === s ? "" : "border-line text-label-2 hover:text-label"}`} style={state === s ? { color: stateColor(s), borderColor: stateColor(s) } : undefined}>
                  {procGlyph[s]} {s}
                </button>
              ))}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); const t = new FormData(e.currentTarget).get("dev") as string; if (t?.trim()) { haptic("warning"); logDeviation(branch, id, t.trim()); e.currentTarget.reset(); } }} className="flex gap-2">
              <input name="dev" placeholder="Log a deviation from the procedure" aria-label="Deviation" className="min-w-0 flex-1 border border-line bg-black px-2 py-1.5 font-mono text-sm outline-none focus:border-live" />
              <button className="hud-label border border-delayed px-3 text-delayed">Log</button>
            </form>
          </div>
        </section>
        <section className="space-y-2">
          <SectionLabel code="03">{city} · on the journal</SectionLabel>
          <ul className="glass divide-y divide-separator">
            {entries.length === 0 && <li className="px-3 py-2 text-sm text-label-3">Nothing recorded yet.</li>}
            {entries.map((o) => (
              <li key={o.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                <span className="num w-20 shrink-0 text-[11px] text-label-3">{o.time ?? shortDate(o.date)}</span>
                <span className="min-w-0 flex-1 truncate">{o.title}<span className="block truncate text-xs text-label-3">{o.detail}</span></span>
                {o.status && <StatusPill status={o.status} text={o.event} />}
              </li>
            ))}
          </ul>
          <Link href={`/business/operations#branch=${branch}`} className="hud-label text-live">Operations journal · {city} →</Link>
        </section>
      </div>
    </div>
  );
}
