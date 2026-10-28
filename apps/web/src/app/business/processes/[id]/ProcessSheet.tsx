"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bot, CheckCircle2, Circle, Clock, Hand, Orbit, Play, ShieldCheck, Users } from "lucide-react";
import { SectionLabel, StatusPill, statusMeta } from "@/components/ui";
import { addDays, asOf, companyBranches, currentQuarter, shortDate } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { HQ, isArchived, ownerAt, processOf, procGlyph, procStates, procStatus, runInfo, stateAt, type ProcState } from "@/lib/matrix";
import type { StepLink } from "@/lib/ops/catalog";
import { labelOf } from "@/lib/ops/design/chain";
import { approversFor, modeHint, modeLabel } from "@/lib/ops/modes";
import type { StepMode } from "@/lib/ops/types";
import { haptic } from "@/lib/haptics";

interface SheetStep { title: string; role: string; detail?: string; mode: StepMode; link: StepLink | null }

const modeIcon = { agent: Bot, approve: ShieldCheck, "two-person": Users, human: Hand } as const;

// The live side of a process: pick a branch, see its state and last run, run the steps (each tick is a journal entry),
// close the run (done, handing on its events and any exception picked, or with a deviation), and compare every branch.
// A run started in an archived month is frozen.
// Spec: §5.17.
export default function ProcessSheet({ id, steps, agent }: { id: string; steps: SheetStep[]; agent: string | null }) {
  const p = processOf(id);
  const { ops, log, me, setProcState, startRun, agentRun, checkStep, finishRun, logDeviation, addItem } = useBusiness();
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
  // Approvals waiting on this run, by step.
  const waiting = new Map([...ops.pending.values()].filter((x) => x.request.runId === open?.runId).map((x) => [x.request.step, x]));
  const tally = steps.reduce((m, s) => ({ ...m, [s.mode]: (m[s.mode] ?? 0) + 1 }), {} as Partial<Record<StepMode, number>>);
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
            <>
              {agent && (
                <button onClick={() => { haptic("success"); agentRun(branch, id, steps, agent); }} disabled={state === "N/A"}
                  className="hud-label inline-flex items-center gap-1.5 bg-live px-3 py-1.5 font-bold text-black disabled:opacity-40"><Bot size={12} aria-hidden /> Agent run · {agent}</button>
              )}
              <button onClick={() => { haptic("success"); startRun(branch, id); }} disabled={state === "N/A"}
                className="hud-label inline-flex items-center gap-1.5 border border-line px-3 py-1.5 text-label-2 hover:border-live disabled:opacity-40"><Play size={12} aria-hidden /> Run by hand · {city}</button>
              <Link href={`/business/map#node=${id}`} className="hud-label inline-flex items-center gap-1.5 border border-line px-3 py-1.5 text-label-2 hover:border-live hover:text-live"><Orbit size={12} aria-hidden /> View on map</Link>
              <span className="hud-label basis-full text-label-3">
                {(["agent", "approve", "two-person", "human"] as const).filter((m) => tally[m]).map((m) => `${tally[m]} ${modeLabel[m].toLowerCase()}`).join(" · ")}
              </span>
            </>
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
        {(() => {
          // People's steps first (what someone has to do or approve; the acting person's own are marked), the agent's
          // steps folded below, so a person reads only their part.
          const row = (s: SheetStep, i: number) => {
            const ticked = done.has(i);
            const wait = waiting.get(i);
            const who = approversFor(s, p, branch, ops);
            const ModeIcon = modeIcon[s.mode];
            return (
              <li key={i}>
                <div className={`flex gap-3 px-3 py-2.5 ${who.includes(me) ? "bg-live/5" : ""}`}>
                  <button onClick={() => { if (open && !frozen && !ticked && !wait) { haptic("selection"); checkStep(open.runId!, i, s.title); } }} disabled={!open || frozen || ticked || !!wait}
                    aria-label={ticked ? `Step ${i + 1} done` : `Mark step ${i + 1} done`} className={`mt-0.5 shrink-0 ${ticked ? "text-on-time" : open ? "text-label-2 hover:text-live" : "text-label-3"}`}>
                    {ticked ? <CheckCircle2 size={16} /> : <Circle size={16} />}
                  </button>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-semibold"><span className="num mr-2 text-[11px] text-label-3">{String(i + 1).padStart(2, "0")}</span>{s.title}</p>
                    <p className="hud-label flex flex-wrap items-center gap-x-2 gap-y-1 text-label-3">
                      <span>{s.role}</span>
                      {who.includes(me) && <span className="border border-live px-1.5 py-px text-live">Yours</span>}
                      <span title={modeHint[s.mode]} className={`inline-flex items-center gap-1 border px-1.5 py-px ${s.mode === "agent" ? "border-line text-label-2" : s.mode === "human" ? "border-info/50 text-info" : "border-watch/50 text-watch"}`}>
                        <ModeIcon size={11} aria-hidden /> {modeLabel[s.mode]}{who.length ? ` · ${who.join(" + ")}` : agent ? ` · ${agent}` : ""}
                      </span>
                      {wait && (
                        <Link href={`/business/desk#person=${encodeURIComponent(wait.request.approval!.approvers.find((a) => !wait.approvedBy.includes(a)) ?? "")}`} className="inline-flex items-center gap-1 text-watch hover:underline">
                          <Clock size={11} aria-hidden /> waiting for {wait.request.approval!.approvers.filter((a) => !wait.approvedBy.includes(a)).join(" + ")}{wait.approvedBy.length ? ` · approved by ${wait.approvedBy.join(", ")}` : ""}
                        </Link>
                      )}
                    </p>
                    {s.detail && <p className="text-xs leading-relaxed text-label-2">{s.detail}</p>}
                    {s.link && <Link href={s.link.href} className="hud-label text-live hover:underline">Open · {s.link.label} →</Link>}
                  </div>
                </div>
              </li>
            );
          };
          const peopleSteps = steps.map((s, i) => [s, i] as const).filter(([s]) => s.mode !== "agent");
          const agentSteps = steps.map((s, i) => [s, i] as const).filter(([s]) => s.mode === "agent");
          const yours = peopleSteps.filter(([s]) => approversFor(s, p, branch, ops).includes(me)).length;
          return (
            <>
              <p className="hud-label flex items-center gap-2 text-label-2"><Users size={12} aria-hidden /> People · {peopleSteps.length} step{peopleSteps.length === 1 ? "" : "s"}{yours ? <span className="text-live"> · {yours} yours ({me})</span> : ""}</p>
              {peopleSteps.length ? <ol className="glass divide-y divide-separator">{peopleSteps.map(([s, i]) => row(s, i))}</ol>
                : <p className="glass p-3 text-sm text-label-3">No step needs a person: the agent runs this process end to end, and a person spot-checks a sample.</p>}
              {agentSteps.length > 0 && (
                <details className="glass group">
                  <summary className="hud-label flex cursor-pointer items-center gap-2 px-3 py-2 text-label-2 hover:text-label">
                    <Bot size={12} aria-hidden /> Agent · {agentSteps.length} step{agentSteps.length === 1 ? "" : "s"}{agent ? ` · ${agent}` : ""}
                    {open && <span className="text-label-3"> · {agentSteps.filter(([, i]) => done.has(i)).length}/{agentSteps.length} done</span>}
                    <span className="ml-auto text-label-3 group-open:hidden">Show</span><span className="ml-auto hidden text-label-3 group-open:inline">Hide</span>
                  </summary>
                  <ol className="divide-y divide-separator border-t border-line">{agentSteps.map(([s, i]) => row(s, i))}</ol>
                </details>
              )}
            </>
          );
        })()}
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
