"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Camera, Paperclip, Pin, Plus, Send, ShieldAlert, Trash2 } from "lucide-react";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import { euro } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import {
  defaultSeverity, dispositions, incidentKinds, incidentStates, isSafetyIncident,
  type Attachment, type Disposition, type Impact, type IncidentKind, type IncidentState, type JourneyNode, type Payer,
} from "@/lib/journey";
import { incidentTotals, rateFor, timeCost, useTrip } from "@/lib/store";

const impactLevel = { Safe: "onTime", Tight: "watch", Blocked: "critical" } as const;
const severityLevel = { Low: "info", Medium: "watch", High: "critical", Critical: "critical" } as const;

// Incident log: things that changed cost, time, inventory or safety. Spec: product doc §5.7.
// Every row is a Journey Timeline node; cash and minutes flow into the cost dashboard and the time ledger.
export default function IncidentLog() {
  const { nodes, pricing: { rates, tripType }, archived } = useTrip();
  const [reporting, setReporting] = useState(false);
  const totals = incidentTotals(nodes, rates, tripType);
  const incidents = nodes.filter((n) => n.type === "incident").reverse(); // includes deleted traces
  const statuses = nodes.filter((n) => n.type === "status").reverse();

  return (
    <div className="max-w-4xl space-y-6">
      <div className="grid grid-cols-2 gap-px border border-line bg-separator sm:grid-cols-4">
        <Fig label="Cash" value={euro(totals.cash)} sub="stays cash · on the cost dashboard" />
        <Fig label="Time · non-cash" value={euro(totals.time)} sub={`${totals.timeMin} min × €${rates[tripType]}/h`} color="var(--watch)" />
        <Fig label="Awareness" value={euro(totals.cash + totals.time)} sub="cash + time · never billed" />
        <Fig label="Open" value={String(totals.open)} sub={totals.open ? "blocks a clean archive" : "all resolved"} color={totals.open ? "var(--critical)" : "var(--on-time)"} />
      </div>
      <p className="font-mono text-[11px] uppercase text-label-3">
        Cash {euro(totals.cash)} · time {euro(totals.time)} ({totals.timeMin} min × €{rates[tripType]}) · awareness {euro(totals.cash + totals.time)}, cash still {euro(totals.cash)}
        {archived ? " · frozen at archive" : ""}
      </p>

      {!archived && (reporting ? (
        <ReportForm onDone={() => setReporting(false)} />
      ) : (
        <button onClick={() => { haptic("selection"); setReporting(true); }} className="hud-label inline-flex items-center gap-1.5 bg-live px-3 py-2 font-bold text-black">
          <Plus size={12} aria-hidden /> Report an incident
        </button>
      ))}

      <section className="space-y-3">
        <SectionLabel>Incidents · newest first · from the Journey Timeline</SectionLabel>
        {incidents.length === 0 && <p className="text-sm text-label-3">No incidents. Status changes are listed below.</p>}
        <ul className="space-y-3">
          {incidents.map((n) => <IncidentRow key={n.id} node={n} />)}
        </ul>
      </section>

      <section className="space-y-2">
        <SectionLabel>Not incidents · status history</SectionLabel>
        <p className="text-xs text-label-3">Gate and platform changes stay on the flight as status. They become incidents only if the buffer goes tight, a bag misses, or money is spent.</p>
        <ul className="glass divide-y divide-separator">
          {statuses.map((n) => (
            <li key={n.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
              <span className="num w-12 text-label-2">{n.time}</span>
              <span className="flex-1">{n.title} <span className="text-label-3">· {n.detail}</span></span>
              <span className="font-mono text-[10px] uppercase text-label-3">{n.source}</span>
              <Link href={`/trips/journey#node=${n.statusOf ?? n.id}`} className="hud-label text-live">On flight node →</Link>
            </li>
          ))}
          {statuses.length === 0 && <li className="px-4 py-2.5 text-sm text-label-3">No status changes.</li>}
        </ul>
      </section>
    </div>
  );
}

function IncidentRow({ node }: { node: JourneyNode }) {
  const { addNode, updateNode, deleteNode, archived, pricing: { rates, tripType } } = useTrip();
  const [resolving, setResolving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reason, setReason] = useState("");
  const counter = useRef(0);
  const inc = node.incident;
  const rate = rateFor(node, rates, tripType);
  const minutes = node.waitMin ?? 0;
  const timeEur = timeCost(minutes, rate);
  const locked = archived || !!node.deleted;
  const set = (patch: Partial<NonNullable<JourneyNode["incident"]>>) => inc && updateNode(node.id, { incident: { ...inc, ...patch } });

  const addReceipt = (list: FileList | null) => {
    if (!list) return;
    // Copy now: the input is cleared right after.
    const added = [...list].filter((f) => f.type.startsWith("image/") || f.type.startsWith("video/") || f.type === "application/pdf").map((f): Attachment => {
      counter.current += 1;
      return { id: `r${Date.now()}-${counter.current}`, kind: f.type.startsWith("video/") ? "video" : "photo", name: f.name, url: URL.createObjectURL(f), size: f.size };
    });
    updateNode(node.id, { attachments: [...(node.attachments ?? []), ...added] });
    if (inc?.state === "Needs document") set({ state: "Open" });
    haptic("success");
  };

  const sendToInsurer = () => {
    haptic("success");
    set({ state: "With insurer" });
    addNode({
      type: "note", title: `Sent to insurer · ${node.title}`, detail: `Allianz Travel · claim pack with ${node.attachments?.length ?? 0} receipts${inc?.packDiff ? " and the pack diff" : ""}`,
      place: "Incident log", coords: "—", source: "Incident log", origin: "/trips/incidents", phase: node.phase,
    });
  };

  return (
    <li id={`incident-${node.id}`} className={`glass scroll-mt-24 space-y-3 p-4 ${node.deleted ? "opacity-70" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <p className={`font-semibold ${node.deleted ? "line-through decoration-critical decoration-2" : ""}`}>{node.title}</p>
        {inc && <StatusPill status={severityLevel[inc.severity]} text={`${inc.kind} · ${inc.severity}`} />}
        {node.manual && <span className="hud-label border border-line px-1 text-label-3">Manual</span>}
        {node.deleted && <StatusPill status="critical" text={`Deleted ${node.deleted.at}`} />}
        <span className="ml-auto font-mono text-[11px] uppercase text-label-3">{node.lane === 1 ? `Branch · ${node.branch ?? "detour"}` : "Trunk"} · {node.time} · {node.source}</span>
      </div>
      {node.deleted && <p className="text-sm text-critical">Reason: {node.deleted.reason} · left every total</p>}
      <p className="text-sm text-label-2">{node.place} · {node.detail}</p>

      <dl className="grid grid-cols-2 gap-px bg-separator sm:grid-cols-5">
        <Cell label="Cash" value={euro(node.amount ?? 0)} />
        <Cell label="Time · non-cash" value={euro(timeEur)} sub={`${minutes} min × €${rate}/h`} color={timeEur ? "var(--watch)" : undefined} />
        <Cell label="Who pays">
          <select disabled={locked || !inc} value={inc?.payer ?? "Unknown"} onChange={(e) => set({ payer: e.target.value as Payer })} aria-label="Who pays" className={sel}>
            {(["Traveller", "Airline", "Insurer", "Unknown"] as Payer[]).map((p) => <option key={p}>{p}</option>)}
          </select>
        </Cell>
        <Cell label="Impact · next phase">
          {inc && <StatusPill status={impactLevel[inc.impact]} text={inc.impact} />}
        </Cell>
        <Cell label="State">
          {inc?.state === "Resolved" ? (
            <StatusPill status="onTime" text={`Resolved · ${inc.disposition}`} />
          ) : (
            <select disabled={locked || !inc} value={inc?.state ?? "Open"} aria-label="State"
              onChange={(e) => { const st = e.target.value as IncidentState; if (st === "Resolved") setResolving(true); else set({ state: st }); }} className={sel}>
              {incidentStates.map((st) => <option key={st}>{st}</option>)}
            </select>
          )}
        </Cell>
      </dl>

      {resolving && inc && (
        <div className="flex flex-wrap items-center gap-2 border border-on-time/40 bg-on-time/5 p-3" role="group" aria-label="Disposition">
          <span className="text-sm">Resolve as</span>
          {dispositions.map((d) => (
            <button key={d} onClick={() => { haptic("success"); set({ state: "Resolved", disposition: d as Disposition }); setResolving(false); }}
              className="hud-label border border-on-time/60 px-2.5 py-1 text-on-time hover:bg-on-time/10">{d}</button>
          ))}
          <button onClick={() => setResolving(false)} className="hud-label text-label-3">Cancel</button>
        </div>
      )}

      {(node.attachments?.length ?? 0) > 0 && (
        <p className="hud-label flex items-center gap-1.5 text-label-2"><Paperclip size={11} aria-hidden /> {node.attachments!.map((a) => a.name).join(" · ")}</p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/trips/journey#node=${node.id}`} className={act}>Timeline node →</Link>
        {(node.amount ?? 0) > 0 && <Link href={`/trips/cost#spend-${node.id}`} className={act}>Cost line →</Link>}
        {!locked && inc && (
          <>
            <label className={`${act} cursor-pointer`}>
              <Camera size={11} aria-hidden /> Add receipt
              <input type="file" accept="image/*,video/*,application/pdf" multiple className="sr-only" onChange={(e) => { addReceipt(e.target.files); e.target.value = ""; }} />
            </label>
            <button onClick={() => set({ packDiff: !inc.packDiff })} aria-pressed={!!inc.packDiff} className={act}>
              {inc.packDiff ? "Pack diff attached" : "Attach pack diff"}
            </button>
            {inc.state !== "With insurer" && inc.state !== "Resolved" && (
              <button onClick={sendToInsurer} className={act}><Send size={11} aria-hidden /> Send to insurer</button>
            )}
            <button onClick={() => set({ pinned: !inc.pinned })} aria-pressed={!!inc.pinned} className={act}>
              <Pin size={11} aria-hidden /> {inc.pinned ? "Unpin emergency" : "Pin to emergency"}
            </button>
          </>
        )}
        {inc?.packDiff && <Link href="/trips/archive#close-out-1" className={act}>Pack diff →</Link>}
        {isSafetyIncident(node) && !node.deleted && (
          <Link href={`/trips/emergency#attach=${node.id}`} className="hud-label inline-flex items-center gap-1 border border-critical/60 bg-critical/10 px-2 py-1 text-critical">
            <ShieldAlert size={11} aria-hidden /> Emergency line
          </Link>
        )}
        {node.manual && !locked && !deleting && (
          <button onClick={() => setDeleting(true)} className="hud-label inline-flex items-center gap-1 text-critical"><Trash2 size={11} aria-hidden /> Delete</button>
        )}
      </div>

      {deleting && (
        <form onSubmit={(e) => { e.preventDefault(); if (reason.trim().length >= 3) { haptic("warning"); deleteNode(node.id, reason.trim()); setDeleting(false); } }}
          className="flex flex-wrap gap-2 border border-critical/40 bg-critical/5 p-2" aria-label="Delete incident">
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why? (kept as a trace)" aria-label="Reason"
            className="min-w-48 flex-1 border border-line bg-black px-2 py-1.5 text-sm outline-none focus:border-critical" />
          <button type="submit" disabled={reason.trim().length < 3} className="hud-label bg-critical px-3 py-1.5 font-bold text-black disabled:opacity-40">Delete with reason</button>
          <button type="button" onClick={() => setDeleting(false)} className="hud-label border border-line px-3 py-1.5 text-label-2">Cancel</button>
        </form>
      )}
    </li>
  );
}

function ReportForm({ onDone }: { onDone: () => void }) {
  const { addNode, updateNode, clockNow } = useTrip();
  const [kind, setKind] = useState<IncidentKind>("Delay");
  const [title, setTitle] = useState("");
  const [time, setTime] = useState(() => clockNow());
  const [place, setPlace] = useState("Malpensa T1 airside");
  const [minutes, setMinutes] = useState(0);
  const [cash, setCash] = useState(0);
  const [payer, setPayer] = useState<Payer>("Traveller");
  const [impact, setImpact] = useState<Impact>("Safe");
  const [note, setNote] = useState("");
  const [branch, setBranch] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const counter = useRef(0);

  const pick = (list: FileList | null) => {
    if (!list) return;
    const added = [...list].map((f): Attachment => {
      counter.current += 1;
      return { id: `i${Date.now()}-${counter.current}`, kind: f.type.startsWith("video/") ? "video" : "photo", name: f.name, url: URL.createObjectURL(f), size: f.size };
    });
    setFiles((l) => [...l, ...added]);
  };

  const save = () => {
    const now = clockNow();
    if (title.trim().length < 2) return setError("Give the incident a title.");
    if (!/^\d\d:\d\d$/.test(time)) return setError("Time must be HH:MM.");
    if (time > now) return setError(`Report what already happened: ${now} or earlier.`);
    if (minutes === 0 && cash === 0 && !["Bag", "Medical", "Theft", "Refusal at security"].includes(kind)) {
      return setError("An incident changes cost, time, inventory or safety. Add minutes lost or cash, or log it as a note.");
    }
    const id = addNode({
      type: "incident", title: title.trim(), detail: note.trim() || `${kind} reported manually`, place: place.trim() || "Unknown place",
      coords: "—", source: "You", origin: "/trips/incidents", manual: true, pending: true, at: time, phase: "preflight",
      lane: branch ? 1 : 0, attachments: files, links: files.length ? ["Photos"] : [],
      ...(minutes > 0 ? { waitMin: minutes } : {}),
      ...(cash > 0 ? { amount: cash, cost: cash, category: "Unexpected" as const } : {}),
      incident: { kind, severity: defaultSeverity(kind, impact), payer, impact, state: files.length || cash === 0 ? "Open" : "Needs document", pinned },
    });
    setTimeout(() => updateNode(id, { pending: false }), 1800);
    haptic("success");
    onDone();
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="glass live space-y-3 p-4" aria-label="Report an incident">
      <p className="hud-label text-live">New incident · written to the Journey Timeline, cost dashboard and time ledger</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[12rem_1fr_7rem]">
        <F label="Type">
          <select value={kind} onChange={(e) => setKind(e.target.value as IncidentKind)} className={inp}>
            {incidentKinds.map((k) => <option key={k}>{k}</option>)}
          </select>
        </F>
        <F label="Title"><input value={title} onChange={(e) => { setTitle(e.target.value); setError(null); }} autoFocus placeholder="What happened?" className={inp} /></F>
        <F label="Time"><input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={`${inp} [color-scheme:dark]`} /></F>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <F label="Place"><input value={place} onChange={(e) => setPlace(e.target.value)} className={inp} /></F>
        <F label="Minutes lost"><input type="number" min={0} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className={`num ${inp}`} /></F>
        <F label="Cash €"><input type="number" min={0} step="0.5" value={cash} onChange={(e) => setCash(Number(e.target.value))} className={`num ${inp}`} /></F>
        <F label="Who pays">
          <select value={payer} onChange={(e) => setPayer(e.target.value as Payer)} className={inp}>
            {(["Traveller", "Airline", "Insurer", "Unknown"] as Payer[]).map((p) => <option key={p}>{p}</option>)}
          </select>
        </F>
        <F label="Next phase">
          <select value={impact} onChange={(e) => setImpact(e.target.value as Impact)} className={inp}>
            {(["Safe", "Tight", "Blocked"] as Impact[]).map((p) => <option key={p}>{p}</option>)}
          </select>
        </F>
      </div>
      <F label="Note"><textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={inp} /></F>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <label className="hud-label inline-flex cursor-pointer items-center gap-1.5 border border-live/50 px-2.5 py-1.5 text-live hover:bg-live/10">
          <Camera size={12} aria-hidden /> Receipt or photo
          <input type="file" accept="image/*,video/*,application/pdf" multiple className="sr-only" onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
        </label>
        {files.length > 0 && <span className="hud-label text-label-2">{files.map((f) => f.name).join(" · ")}</span>}
        <Check label="Drew a branch off the plan" checked={branch} onChange={setBranch} />
        <Check label="Pin to the emergency line" checked={pinned} onChange={setPinned} />
      </div>
      <p className="text-xs text-label-3">Severity follows the type and impact ({defaultSeverity(kind, impact)}). Medical and theft get the emergency line automatically. Cash with no receipt starts as “Needs document”.</p>
      {error && <p role="alert" className="text-sm text-critical">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="hud-label bg-live px-3 py-2 font-bold text-black">Report incident</button>
        <button type="button" onClick={onDone} className="hud-label border border-line px-3 py-2 text-label-2">Cancel</button>
      </div>
    </form>
  );
}

const inp = "w-full border border-line bg-black px-3 py-2 text-sm outline-none focus:border-live";
const sel = "w-full border border-line bg-black px-1.5 py-1 font-mono text-[11px] uppercase text-label outline-none focus:border-live disabled:opacity-60";
const act = "hud-label inline-flex items-center gap-1 border border-line px-2 py-1 text-label-2 hover:border-live hover:text-live";

function F({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1"><span className="hud-label text-label-3">{label}</span>{children}</label>;
}
function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="hud-label flex items-center gap-1.5 text-label-2"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-[var(--live)]" /> {label}</label>;
}
function Fig({ label, value, sub, color }: { label: string; value: string; sub: string; color?: string }) {
  return (
    <Card className="border-0! bg-black! p-4">
      <p className="hud-label text-label-3">{label}</p>
      <p className="num text-2xl" style={{ color }}>{value}</p>
      <p className="font-mono text-[10px] uppercase text-label-3">{sub}</p>
    </Card>
  );
}
function Cell({ label, value, sub, color, children }: { label: string; value?: string; sub?: string; color?: string; children?: React.ReactNode }) {
  return (
    <div className="bg-black px-3 py-2">
      <dt className="hud-label text-label-3">{label}</dt>
      <dd className="mt-0.5">{children ?? <span className="num" style={{ color }}>{value}</span>}</dd>
      {sub && <p className="font-mono text-[10px] uppercase text-label-3">{sub}</p>}
    </div>
  );
}
