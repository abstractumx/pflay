"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SectionLabel, StatusPill } from "@/components/ui";
import { addDays, asOf, branchOf, companyBranches, people, shortDate } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { cadenceLabel, functions, levelLabel, levels, levelStatus, triageQueue, type Level, type TriageRow } from "@/lib/matrix";
import { parseDecisions, queueForAgents } from "@/lib/ops/triage";
import { haptic } from "@/lib/haptics";

// Overdue triage (SEC-06.10): every late run with its rung on the escalation ladder (L1 process owner 1–3 days late,
// L2 branch head 4–14, L3 monthly review 15+ or escalated, L4 you: 60+ or a yearly process 15+). Each decision is a
// Business Journey entry and holds until the next finished run. The agent bridge copies the queue out for the
// coordinator agent and records its decisions back after the owner checks them. Deep link #branch=<id>&fn=<id>.
// Spec: §5.17.

const sel = "border border-line bg-black px-2 py-1.5 font-mono text-sm outline-none focus:border-live";
const btn = "hud-label border border-line px-2.5 py-1.5 hover:border-live disabled:opacity-40";

export default function Triage() {
  const { ops, rescheduleRun, reassignRun, escalateRun, setProcState, applyTriage } = useBusiness();
  const queue = triageQueue(ops);
  const [branch, setBranch] = useState("all");
  const [fn, setFn] = useState("all");
  const [level, setLevel] = useState<Level | "all">("all");
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [bulkReason, setBulkReason] = useState("");

  // Deep link #branch=<id>&fn=<id> (from the Team page's agents and the branch dossier).
  useEffect(() => {
    const t = setTimeout(() => {
      const h = new URLSearchParams(window.location.hash.slice(1));
      const b = h.get("branch"), f = h.get("fn");
      if (b && companyBranches.some((x) => x.id === b)) setBranch(b);
      if (f && functions.some((x) => x.id === f)) setFn(f);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const rows = queue.filter((x) => (branch === "all" || x.branchId === branch) && (fn === "all" || x.p.fn === fn) && (level === "all" || x.level === level));
  const chosen = rows.filter((x) => picked.includes(x.key));
  const count = (l: Level) => queue.filter((x) => x.level === l).length;
  const toggle = (k: string) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));

  const bulk = (what: "escalate" | "week") => {
    if (!bulkReason.trim() || !chosen.length) return;
    haptic("success");
    for (const x of chosen) {
      if (what === "escalate") escalateRun(x.branchId, x.p.id, bulkReason.trim());
      else rescheduleRun(x.branchId, x.p.id, addDays(asOf, 7), bulkReason.trim());
    }
    setPicked([]); setBulkReason("");
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        <button onClick={() => { haptic("selection"); setLevel("all"); }} className={`glass space-y-1 p-3 text-left ${level === "all" ? "live" : ""}`}>
          <p className="hud-label text-label-3">Overdue</p><p className="num text-2xl text-delayed">{queue.length}</p>
        </button>
        {levels.map((l) => (
          <button key={l} onClick={() => { haptic("selection"); setLevel(level === l ? "all" : l); }} aria-pressed={level === l} className={`glass space-y-1 p-3 text-left ${level === l ? "live" : ""}`}>
            <p className="hud-label text-label-3">{levelLabel[l]}</p><p className="num text-2xl">{count(l)}</p>
          </button>
        ))}
        <div className="glass space-y-1 p-3">
          <p className="hud-label text-label-3">Held</p>
          <p className="num text-xs leading-5">{ops.due.size} rescheduled<br />{ops.escalated.size} escalated<br />{ops.owner.size} reassigned</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select value={branch} onChange={(e) => setBranch(e.target.value)} aria-label="Branch" className={sel}>
          <option value="all">All branches</option>
          {companyBranches.map((b) => <option key={b.id} value={b.id}>{b.city} ({queue.filter((x) => x.branchId === b.id).length})</option>)}
        </select>
        <select value={fn} onChange={(e) => setFn(e.target.value)} aria-label="Function" className={sel}>
          <option value="all">All functions</option>
          {functions.map((f) => <option key={f.id} value={f.id}>{f.name} ({queue.filter((x) => x.p.fn === f.id).length})</option>)}
        </select>
        <button className={btn} onClick={() => setPicked(picked.length ? [] : rows.map((x) => x.key))}>{picked.length ? "Clear selection" : `Select ${rows.length}`}</button>
        <Link href="/business/operations" className="hud-label ml-auto text-live">Operations journal →</Link>
      </div>

      {chosen.length > 0 && (
        <div className="glass live flex flex-wrap items-center gap-2 p-3">
          <span className="hud-label text-live">{chosen.length} selected</span>
          <input value={bulkReason} onChange={(e) => setBulkReason(e.target.value)} placeholder="Reason (required)" aria-label="Reason for the selected runs" className={`${sel} min-w-56 flex-1`} />
          <button className={btn} disabled={!bulkReason.trim()} onClick={() => bulk("week")}>Reschedule +7 d</button>
          <button className={btn} disabled={!bulkReason.trim()} onClick={() => bulk("escalate")}>Escalate to review</button>
        </div>
      )}

      <section className="space-y-2" aria-label="Overdue runs">
        <SectionLabel code="01">Queue · latest first</SectionLabel>
        {rows.length === 0 && <p className="glass p-4 text-sm text-label-2">Nothing overdue here. The wheel is turning.</p>}
        {rows.map((x) => (
          <Row key={x.key} x={x} checked={picked.includes(x.key)} onCheck={() => toggle(x.key)} open={open === x.key} onOpen={() => setOpen(open === x.key ? null : x.key)}
            act={{ rescheduleRun, reassignRun, escalateRun, setProcState }} />
        ))}
      </section>

      <AgentBridge rows={queue} onApply={applyTriage} />
    </div>
  );
}

type Acts = Pick<ReturnType<typeof useBusiness>, "rescheduleRun" | "reassignRun" | "escalateRun" | "setProcState">;

function Row({ x, checked, onCheck, open, onOpen, act }: { x: TriageRow; checked: boolean; onCheck: () => void; open: boolean; onOpen: () => void; act: Acts }) {
  const b = branchOf(x.branchId);
  const [reason, setReason] = useState("");
  const [due, setDue] = useState(addDays(asOf, 7));
  const [owner, setOwner] = useState(x.owner);
  const team = [...people.filter((p) => p.branchId === x.branchId), ...people.filter((p) => p.branchId !== x.branchId)];
  const why = reason.trim();
  const done = (f: () => void) => { if (!why) return; haptic("success"); f(); setReason(""); };

  return (
    <div className={`glass p-3 ${checked ? "border-live" : ""}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <input type="checkbox" checked={checked} onChange={onCheck} aria-label={`Select ${x.p.code} ${b.city}`} className="accent-[var(--live)]" />
        <StatusPill status={levelStatus[x.level]} text={levelLabel[x.level]} />
        <Link href={`/business/processes/${x.p.id}#branch=${x.branchId}`} className="min-w-0 flex-1 truncate font-semibold hover:text-live">{x.p.code} · {x.p.title}</Link>
        <span className="num text-[11px] text-label-2">{b.iata}</span>
        <span className="num text-sm text-delayed">{x.r.daysLate} d late</span>
      </div>
      <p className="mt-1 font-mono text-[10.5px] uppercase text-label-3">
        {cadenceLabel[x.p.cadence]} · {x.state} · owner {x.owner} · head {x.head} · last {x.r.last ? shortDate(x.r.last) : "—"} · due {x.r.due ? shortDate(x.r.due) : "—"}
        {x.r.rescheduled && <span className="text-watch"> · rescheduled</span>}{x.escalated && <span className="text-delayed"> · escalated</span>}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Link href={`/business/processes/${x.p.id}#branch=${x.branchId}`} className="hud-label border border-live bg-live/10 px-2.5 py-1.5 text-live">Run now →</Link>
        <button className={btn} onClick={onOpen} aria-expanded={open}>{open ? "Close" : "Decide"}</button>
      </div>
      {open && (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required for every decision)" aria-label="Reason" className={`${sel} w-full`} />
          <div className="flex flex-wrap items-center gap-2">
            <input type="date" value={due} min={addDays(asOf, 1)} onChange={(e) => setDue(e.target.value)} aria-label="New due date" className={sel} />
            <button className={btn} disabled={!why || due <= asOf} onClick={() => done(() => act.rescheduleRun(x.branchId, x.p.id, due, why))}>Reschedule</button>
            <select value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="New owner" className={sel}>
              {[...new Set([x.owner, ...team.map((p) => p.name)])].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            <button className={btn} disabled={!why || owner === x.owner} onClick={() => done(() => act.reassignRun(x.branchId, x.p.id, owner, why))}>Reassign</button>
            <button className={btn} disabled={!why || x.escalated} onClick={() => done(() => act.escalateRun(x.branchId, x.p.id, why))}>Escalate</button>
            {x.branchId !== "mil" && <button className={btn} disabled={!why} onClick={() => done(() => act.setProcState(x.branchId, x.p.id, "HQ", why))}>HQ runs it</button>}
            <button className={btn} disabled={!why} onClick={() => done(() => act.setProcState(x.branchId, x.p.id, "N/A", why))}>Not applicable</button>
          </div>
        </div>
      )}
    </div>
  );
}

// Copy the live queue out for the coordinator agent; paste its decisions back, check them, record on confirmation.
function AgentBridge({ rows, onApply }: { rows: TriageRow[]; onApply: ReturnType<typeof useBusiness>["applyTriage"] }) {
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const [recorded, setRecorded] = useState(0);
  const { ok, errors } = parseDecisions(text);

  const copy = async () => {
    try { await navigator.clipboard.writeText(queueForAgents(rows)); setCopied(true); haptic("light"); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); }
  };
  const record = () => { if (!ok.length) return; haptic("success"); onApply(ok, "biz-coordinator"); setRecorded(ok.length); setText(""); };

  return (
    <section className="space-y-2" aria-label="Agent decisions">
      <SectionLabel code="02">Agent bridge · biz-coordinator</SectionLabel>
      <div className="glass space-y-3 p-4">
        <p className="text-sm text-label-2">
          Copy the queue, ask <span className="font-mono text-live">biz-coordinator</span> to triage it (skill <span className="font-mono">ops-triage</span>), then paste its decisions here.
          Nothing is recorded until you press Record.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button className={btn} onClick={copy}>{copied ? "Copied" : `Copy queue for agents (${rows.length})`}</button>
          {recorded > 0 && <span className="hud-label text-on-time">{recorded} decisions recorded on the Business Journey</span>}
        </div>
        <textarea value={text} onChange={(e) => { setText(e.target.value); setRecorded(0); }} rows={5} aria-label="Agent decisions (JSON)"
          placeholder='[{ "action": "reschedule", "branch": "gru", "process": "HRO-09", "due": "2026-11-15", "reason": "Branch opening; training booked" }]'
          className={`${sel} w-full text-xs`} />
        {(ok.length > 0 || errors.length > 0) && (
          <div className="space-y-1.5">
            {ok.map((d, i) => (
              <p key={i} className="font-mono text-[11px] text-label-2">
                <span className="text-on-time">✓</span> {d.action} · {d.code} · {d.branchId}{d.due ? ` → ${shortDate(d.due)}` : ""}{d.owner ? ` → ${d.owner}` : ""}{d.state ? ` → ${d.state}` : ""} · {d.reason}
              </p>
            ))}
            {errors.map((e) => <p key={e} className="font-mono text-[11px] text-critical">✕ {e}</p>)}
            <button className="hud-label border border-live bg-live/10 px-2.5 py-1.5 text-live disabled:opacity-40" disabled={!ok.length} onClick={record}>
              Record {ok.length} decision{ok.length === 1 ? "" : "s"}{errors.length ? ` · skip ${errors.length} with errors` : ""}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
