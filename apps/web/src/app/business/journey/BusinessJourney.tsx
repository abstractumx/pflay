"use client";

import Link from "next/link";
import { useState } from "react";
import { Plus } from "lucide-react";
import { ScrambleText } from "@/components/hud";
import { SectionLabel, StatusPill } from "@/components/ui";
import {
  asOf, calendarEntries, companyBranches, opKinds, quarterOf, quarterRange, quarters, shortDate,
  type OpEntry, type OpKind, type Quarter,
} from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { euro } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { businessSpend, useTrip } from "@/lib/store";
import { BranchSelect, cityOf, Field, inp, useHashParam } from "../parts";

// Business Journey: the single record of company operations, the business twin of the trip's Journey Timeline (§5.12).
// Trunk = plan, contracts, assets, budget, team; the travel lane forks for a trip and merges back. Done entries are
// solid, what is still scheduled this year is hollow on a dashed trunk. Spec: §5.17.

const TRUNK = 14;
const LANE = 38;
const NODE_Y = 22;

const opColor: Record<OpKind, string> = {
  Plan: "var(--live)", Contract: "var(--info)", Asset: "var(--carbon)", Budget: "var(--on-time)",
  Travel: "var(--watch)", Team: "var(--label-2)", Branch: "var(--accent)", Process: "var(--label)",
};

type Row = OpEntry & { upcoming?: boolean };
const sortKey = (o: Row) => `${o.date}${o.time ?? (o.upcoming ? "99:99" : "00:00")}`;

export default function BusinessJourney() {
  const { log, plan, contracts, assets, record } = useBusiness();
  const { nodes, business } = useTrip();
  const [kind, setKind] = useState<OpKind | "All">("All");
  const [branch, setBranch] = useState("all");
  const [showUpcoming, setShowUpcoming] = useState(true);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useHashParam("op");

  // The live trip, on the travel lane: it forks today and merges when the visit ends.
  const visit = plan.find((i) => i.id === business?.visitId);
  const spend = businessSpend(nodes, business);
  const tripRows: Row[] = business ? [
    { id: "trip-out", date: asOf, time: nodes[0]?.time ?? "06:00", kind: "Travel", lane: 1, fork: true, branchId: business.branchId, live: true,
      title: `Trip out · ${business.purpose}`, detail: `${visit?.travel ? `${visit.travel.origin} → ${visit.travel.destination} · ` : ""}spends ${business.costCenter}`, href: "/trips" },
    ...spend.list.filter((n) => n.state === "done").map((n): Row => ({
      id: `trip-${n.id}`, date: asOf, time: n.time, kind: "Travel", lane: 1, branchId: business.branchId, live: true, amount: n.amount,
      title: n.title, detail: `Company spend · ${n.category ?? "Other"} · ${n.source}`, href: `/trips/journey#node=${n.id}`,
    })),
    ...(visit ? [{ id: "trip-back", date: visit.end ?? visit.date, kind: "Travel" as const, lane: 1 as const, merge: true, branchId: business.branchId, upcoming: true,
      title: `Back · ${visit.title}`, detail: `${euro(spend.total)} company spend so far · report to file`, href: `/business/plan#item=${visit.id}` }] : []),
  ] : [];

  // Still to come this year: plan items, renewals, notice deadlines, asset services.
  const upcoming: Row[] = quarters.flatMap((q) => calendarEntries(q, plan, contracts, assets))
    .filter((e) => e.date > asOf && e.id !== business?.visitId)
    .map((e) => ({ id: `up-${e.id}`, date: e.date, kind: kindOf(e.kind), lane: e.kind === "Visit" ? 1 : 0, branchId: e.branchId, upcoming: true,
      title: e.title, detail: `${e.kind} · ${e.end ? `${shortDate(e.date)}–${shortDate(e.end)}` : shortDate(e.date)}`, href: e.href, status: e.status,
      fork: e.kind === "Visit", merge: e.kind === "Visit" } as Row));

  const all: Row[] = [...log.filter((o) => o.event !== "step"), ...tripRows, ...(showUpcoming ? upcoming : [])].sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  const rows = all.filter((o) => (kind === "All" || o.kind === kind) && (branch === "all" || o.branchId === branch));
  const filtered = kind !== "All" || branch !== "all";

  const lanes = laneMap(rows);

  const total = log.filter((o) => o.date.startsWith("2026")).length + tripRows.filter((r) => !r.upcoming).length;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_17rem]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <div role="radiogroup" aria-label="Kind" className="flex flex-wrap border border-line p-0.5">
            {(["All", ...opKinds] as const).map((k) => (
              <button key={k} role="radio" aria-checked={kind === k} onClick={() => { haptic("selection"); setKind(k); }}
                className={`hud-label flex items-center gap-1.5 px-2 py-1.5 ${kind === k ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>
                {k !== "All" && <span className="size-1.5" style={{ background: opColor[k] }} aria-hidden />}{k}
              </button>
            ))}
          </div>
          <div className="w-40"><BranchSelect value={branch} onChange={setBranch} all /></div>
          <label className="hud-label flex items-center gap-1.5 text-label-2">
            <input type="checkbox" checked={showUpcoming} onChange={(e) => setShowUpcoming(e.target.checked)} className="accent-[var(--live)]" /> Scheduled
          </label>
          <button onClick={() => setAdding((a) => !a)} className="hud-label ml-auto inline-flex items-center gap-1 bg-live px-3 py-1.5 font-bold text-black">
            <Plus size={12} aria-hidden /> Log operation
          </button>
        </div>
        {adding && <AddOp onSave={(op) => { record(op); haptic("success"); setAdding(false); }} onCancel={() => setAdding(false)} />}

        <ol className="glass py-2" aria-label="Business operations">
          {rows.length === 0 && <li className="px-4 py-3 text-sm text-label-3">No operations match.</li>}
          {rows.map((o, i) => {
            const q = quarterOf(o.date);
            const newQ = i === 0 || quarterOf(rows[i - 1].date) !== q;
            const nowHere = !o.upcoming && (rows[i + 1]?.upcoming ?? false);
            return (
              <Entry key={o.id} o={o} first={i === 0} last={i === rows.length - 1} through={lanes[i].through} single={lanes[i].single} filtered={filtered}
                header={newQ ? <QuarterHeader q={q} count={rows.filter((r) => quarterOf(r.date) === q).length} first={i === 0} upcoming={!!o.upcoming} /> : null}
                nowLine={nowHere ? <NowLine /> : null} expanded={open === o.id} onToggle={() => setOpen(open === o.id ? null : o.id)} />
            );
          })}
        </ol>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-12 lg:self-start">
        <SectionLabel>Ledger · 2026</SectionLabel>
        <div className="glass divide-y divide-separator">
          <Stat label="Operations recorded" value={`${total}`} />
          <Stat label="Today" value={`${log.filter((o) => o.live).length + tripRows.filter((r) => r.live && r.id !== "trip-out").length}`} />
          <Stat label="Still scheduled" value={`${upcoming.length}`} />
          <Stat label="Trip company spend" value={euro(spend.total)} color="var(--watch)" />
        </div>
        <SectionLabel>By kind</SectionLabel>
        <ul className="glass divide-y divide-separator">
          {opKinds.map((k) => (
            <li key={k} className="flex items-center gap-2 px-3 py-2 text-sm">
              <span className="size-2" style={{ background: opColor[k] }} aria-hidden />
              <span className="flex-1">{k}</span>
              <span className="num text-label-2">{all.filter((o) => o.kind === k && !o.upcoming).length}</span>
              <span className="num w-8 text-right text-label-3">+{all.filter((o) => o.kind === k && o.upcoming).length}</span>
            </li>
          ))}
        </ul>
        <p className="font-mono text-[10px] uppercase text-label-3">Every change in Business writes here: plan status, contracts, assets, trip tags and company / personal spend.</p>
      </aside>
    </div>
  );
}

// Which rows sit inside an open travel branch (between a fork and its merge). A scheduled visit has both
// flags and draws as a short detour instead.
function laneMap(rows: Row[]) {
  return rows.reduce<{ open: boolean; out: { through: boolean; single: boolean }[] }>((acc, o) => {
    const single = !!(o.fork && o.merge);
    acc.out.push({ through: acc.open && !o.merge, single });
    if (!single && o.fork) acc.open = true;
    if (!single && o.merge) acc.open = false;
    return acc;
  }, { open: false, out: [] }).out;
}

const kindOf = (k: string): OpKind =>
  k === "Renewal" || k === "Notice" ? "Contract" : k === "Service" ? "Asset" : k === "Visit" || k === "Meeting" ? "Travel" : "Plan";

function Entry({ o, first, last, through, single, filtered, header, nowLine, expanded, onToggle }: {
  o: Row; first: boolean; last: boolean; through: boolean; single: boolean; filtered: boolean;
  header: React.ReactNode; nowLine: React.ReactNode; expanded: boolean; onToggle: () => void;
}) {
  const c = opColor[o.kind];
  const trunk = o.upcoming ? "color-mix(in srgb, var(--label-2) 45%, transparent)" : "var(--label-2)";
  const onLane = o.lane === 1;
  const x = onLane ? LANE : TRUNK;
  return (
    <>
      {nowLine}
      {header}
      <li id={`op-${o.id}`} className="grid scroll-mt-24 grid-cols-[3.75rem_3.5rem_1fr] pr-3">
        <div className={`num pt-3 text-right text-[11px] ${o.upcoming ? "text-label-3" : "text-label-2"}`}>
          {shortDate(o.date)}
          {o.time && <span className="block text-[10px] text-label-3">{o.time}</span>}
        </div>
        <div className="relative" aria-hidden>
          <span className="absolute w-0 border-l-2" style={{ left: TRUNK - 1, top: first ? NODE_Y : 0, bottom: last ? undefined : 0, height: last ? NODE_Y : undefined,
            borderColor: trunk, borderStyle: o.upcoming ? "dashed" : "solid" }} />
          {!filtered && through && <span className="absolute inset-y-0 w-0 border-l-2 border-watch" style={{ left: LANE - 1 }} />}
          {!filtered && onLane && single && (
            <svg className="absolute left-0 top-0" width="56" height={NODE_Y * 2}>
              <path d={`M${TRUNK} 0C${TRUNK} 10 ${LANE} 8 ${LANE} ${NODE_Y}C${LANE} ${NODE_Y + 14} ${TRUNK} ${NODE_Y + 12} ${TRUNK} ${NODE_Y * 2}`} fill="none" stroke="var(--watch)" strokeWidth="2" strokeDasharray={o.upcoming ? "4 3" : undefined} />
            </svg>
          )}
          {!filtered && onLane && !single && o.fork && (
            <>
              <svg className="absolute left-0 top-0" width="56" height={NODE_Y}>
                <path d={`M${TRUNK} 0C${TRUNK} 12 ${LANE} 8 ${LANE} ${NODE_Y}`} fill="none" stroke="var(--watch)" strokeWidth="2" />
              </svg>
              <span className="absolute bottom-0 w-0 border-l-2 border-watch" style={{ left: LANE - 1, top: NODE_Y }} />
            </>
          )}
          {!filtered && onLane && !single && o.merge && (
            <>
              <span className="absolute top-0 w-0 border-l-2 border-watch" style={{ left: LANE - 1, height: NODE_Y }} />
              <svg className="absolute left-0" style={{ top: NODE_Y }} width="56" height={NODE_Y}>
                <path d={`M${LANE} 0C${LANE} 12 ${TRUNK} 8 ${TRUNK} ${NODE_Y}`} fill="none" stroke="var(--watch)" strokeWidth="2" strokeDasharray={o.upcoming ? "4 3" : undefined} />
              </svg>
            </>
          )}
          <span className="absolute" style={{ left: (filtered ? TRUNK : x) - 7, top: NODE_Y - 7 }}><OpMarker kind={o.kind} color={c} hollow={!!o.upcoming} /></span>
        </div>
        <div className="min-w-0 py-1">
          <button onClick={onToggle} aria-expanded={expanded} className="flex w-full items-start gap-3 px-2 py-1.5 text-left hover:bg-white/[0.03]">
            <span className="min-w-0 flex-1">
              <span className={`flex flex-wrap items-center gap-2 font-semibold ${o.upcoming ? "text-label-2" : ""}`}>
                {o.live ? <ScrambleText text={o.title} /> : o.title}
                {o.live && <span className="hud-label border border-live/40 px-1 text-live">Live</span>}
                {o.upcoming && <span className="hud-label border border-line px-1 text-label-3">Scheduled</span>}
                <span className="hud-label text-label-3">{o.kind} · {cityOf(o.branchId)}</span>
              </span>
              <span className="block truncate text-sm text-label-2">{o.detail}</span>
            </span>
            <span className="shrink-0 text-right">
              {o.amount ? <span className="num block text-sm" style={{ color: o.kind === "Travel" ? "var(--watch)" : undefined }}>{euro(o.amount)}</span> : null}
              {o.status && <StatusPill status={o.status} />}
            </span>
          </button>
          {expanded && (
            <div className="mx-2 mb-2 space-y-1 border-l-2 pl-3 text-sm" style={{ borderColor: c }}>
              <p className="text-label-2">{o.detail}</p>
              <p className="font-mono text-[11px] uppercase text-label-3">
                {o.date}{o.time ? ` ${o.time}` : ""} · {o.kind} · {cityOf(o.branchId)} · lane {o.lane === 1 ? "travel" : "trunk"}{o.live ? " · recorded this session" : ""}
              </p>
              {o.href && <Link href={o.href} className="hud-label text-live">Open →</Link>}
            </div>
          )}
        </div>
      </li>
    </>
  );
}

function OpMarker({ kind, color, hollow }: { kind: OpKind; color: string; hollow: boolean }) {
  const p = { fill: hollow ? "#000" : color, stroke: color, strokeWidth: hollow ? 1.5 : 0 };
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden>
      {kind === "Plan" && <circle cx="8" cy="8" r="5.5" {...p} />}
      {kind === "Contract" && <rect x="2.5" y="2.5" width="11" height="11" {...p} />}
      {kind === "Asset" && <polygon points="8,0.5 15.5,8 8,15.5 0.5,8" {...p} />}
      {kind === "Budget" && <rect x="0.5" y="5.5" width="15" height="5" {...p} />}
      {kind === "Travel" && <polygon points="8,1.5 14.5,13.5 1.5,13.5" {...p} />}
      {kind === "Team" && <><circle cx="8" cy="5" r="3.5" {...p} /><path d="M2 15.5a6 5.5 0 0 1 12 0z" {...p} /></>}
      {kind === "Process" && <polygon points="8,0.8 14.2,4.4 14.2,11.6 8,15.2 1.8,11.6 1.8,4.4" {...p} />}
      {kind === "Branch" && <polygon points="8,0.8 10.1,5.6 15.3,6 11.3,9.4 12.6,14.6 8,11.8 3.4,14.6 4.7,9.4 0.7,6 5.9,5.6" {...p} />}
    </svg>
  );
}

function QuarterHeader({ q, count, first, upcoming }: { q: Quarter; count: number; first: boolean; upcoming: boolean }) {
  return (
    <li className="grid grid-cols-[3.75rem_3.5rem_1fr] items-center pr-3" aria-label={`Quarter ${q}`}>
      <span />
      <span className="relative h-8" aria-hidden>
        {!first && <span className="absolute inset-y-0 w-0 border-l-2 border-label-2" style={{ left: TRUNK - 1, borderStyle: upcoming ? "dashed" : "solid" }} />}
        <span className="absolute size-3 rotate-45 bg-live" style={{ left: TRUNK - 6, top: 10 }} />
      </span>
      <p className="flex items-center gap-3 border-l-2 border-live pl-3">
        <span className="hud-label font-bold text-live">{q}</span>
        <span className="font-mono text-[10px] uppercase text-label-3">{count} operations · {quarterRange(q)}</span>
        <span className="h-px flex-1 bg-live/30" />
      </p>
    </li>
  );
}

function NowLine() {
  return (
    <li className="grid grid-cols-[3.75rem_3.5rem_1fr] items-center pr-3" aria-label="Now">
      <span className="hud-label pr-1 text-right text-live">Now</span>
      <span className="relative h-5" aria-hidden><span className="absolute top-2 h-px w-full bg-live" /></span>
      <span className="flex items-center gap-2"><span className="h-px flex-1 bg-live" /><span className="hud-label text-live">{shortDate(asOf)}</span></span>
    </li>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <p className="flex items-center justify-between px-3 py-2 text-sm">
      <span className="text-label-2">{label}</span>
      <span className="num" style={color ? { color } : undefined}>{value}</span>
    </p>
  );
}

function AddOp({ onSave, onCancel }: { onSave: (op: Omit<OpEntry, "id" | "date" | "time" | "live">) => void; onCancel: () => void }) {
  const [kind, setKind] = useState<OpKind>("Plan");
  const [branchId, setBranch] = useState(companyBranches[0].id);
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [amount, setAmount] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (title.trim()) onSave({ kind, branchId, title: title.trim(), detail: detail.trim() || "Logged manually", amount: Number(amount) || undefined, lane: kind === "Travel" ? 1 : 0 }); }}
      className="glass live grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
      <Field label="Kind">
        <select value={kind} onChange={(e) => setKind(e.target.value as OpKind)} className={inp}>
          {opKinds.map((k) => <option key={k}>{k}</option>)}
        </select>
      </Field>
      <Field label="Branch"><BranchSelect value={branchId} onChange={setBranch} /></Field>
      <Field label="What happened"><input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Supplier audit passed" className={inp} /></Field>
      <Field label="Amount · EUR · optional"><input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} className={inp} /></Field>
      <div className="sm:col-span-2"><Field label="Detail"><input value={detail} onChange={(e) => setDetail(e.target.value)} className={inp} /></Field></div>
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" className="hud-label bg-live px-4 py-2 font-bold text-black">Record · {cityOf(branchId)}</button>
        <button type="button" onClick={onCancel} className="hud-label px-3 text-label-2 hover:text-label">Cancel</button>
      </div>
    </form>
  );
}
