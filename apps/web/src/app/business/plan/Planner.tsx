"use client";

import Link from "next/link";
import { useState } from "react";
import { Minus, Plane, Plus } from "lucide-react";
import { Card, SectionLabel, SegmentMeter, StatusPill, statusMeta } from "@/components/ui";
import {
  asOf, branchOf, calendarEntries, companyBranches, currentQuarter, exploreHref, planKinds, planStatus, planStatuses, quarterMonths, quarterOf, quarterRange, quarterState, quarters,
  shortDate, YEAR, type CalendarEntry, type PlanItem, type PlanKind, type PlanStatus, type Quarter,
} from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { processes, runInfo, type OpsView } from "@/lib/matrix";
import { haptic } from "@/lib/haptics";
import { useTrip } from "@/lib/store";
import { BranchSelect, cityOf, Field, inp, useHashParam } from "../parts";

const weekdays = ["M", "T", "W", "T", "F", "S", "S"];

// Quarter planner: the calendar year in quarters. Plan items, contract renewals and notice deadlines, and asset
// services all land on the same calendar. Every change is recorded on the Business Journey. Spec: §5.17.
// Process runs falling due this quarter (monthly and slower cadences), one calendar entry per day and branch.
function dueRuns(q: Quarter, ops: OpsView): CalendarEntry[] {
  const by = new Map<string, { date: string; branchId: string; codes: string[]; late: boolean }>();
  for (const b of companyBranches) for (const p of processes) {
    if (p.cadence === "daily" || p.cadence === "weekly") continue;
    const r = runInfo(b.id, p, ops);
    const date = r.overdue ? asOf : r.due;
    if (!date || quarterOf(date) !== q || !date.startsWith(String(YEAR))) continue;
    const k = `${date}:${b.id}`, x = by.get(k) ?? { date, branchId: b.id, codes: [], late: false };
    x.codes.push(p.code); x.late ||= r.overdue; by.set(k, x);
  }
  return [...by.values()].map((x) => ({ id: `runs-${x.date}-${x.branchId}`, date: x.date, kind: "Runs" as const, branchId: x.branchId, status: x.late ? "delayed" as const : "info" as const,
    title: `${x.codes.length} process run${x.codes.length === 1 ? "" : "s"} ${x.late ? "overdue" : "due"} · ${x.codes.slice(0, 4).join(", ")}${x.codes.length > 4 ? "…" : ""}`, href: `/business/operations#branch=${x.branchId}` }));
}

export default function Planner() {
  const { plan, contracts, assets, ops } = useBusiness();
  const [qHash, setQHash] = useHashParam("q");
  const [itemHash] = useHashParam("item");
  const linked = plan.find((i) => i.id === itemHash);
  const q = (quarters as string[]).includes(qHash ?? "") ? (qHash as Quarter) : linked?.q ?? currentQuarter;
  const [day, setDay] = useState<string | null>(null);
  const entries = [...calendarEntries(q, plan, contracts, assets), ...dueRuns(q, ops)].sort((a, b) => a.date.localeCompare(b.date));
  const items = plan.filter((i) => i.q === q);
  const objectives = items.filter((i) => i.kind === "Objective");
  const others = items.filter((i) => i.kind !== "Objective" && i.kind !== "Key result").sort((a, b) => a.date.localeCompare(b.date));
  const dayEntries = day ? entries.filter((e) => e.date === day || (e.end && e.date <= day && day <= e.end)) : [];

  return (
    <div className="space-y-6">
      <div role="radiogroup" aria-label="Quarter" className="grid grid-cols-4 border border-line p-0.5">
        {quarters.map((x) => (
          <button key={x} role="radio" aria-checked={q === x} onClick={() => { haptic("selection"); setQHash(x); setDay(null); }}
            className={`flex flex-col items-center py-2 ${q === x ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>
            <span className="font-display text-lg font-bold">{x}</span>
            <span className="hud-label text-[9px]! text-label-3">{quarterState(x) === "current" ? "Live" : quarterState(x) === "closed" ? "Closed" : "Ahead"} · {quarterRange(x)}</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {quarterMonths(q).map((m) => (
          <Card key={m.key} className="space-y-2">
            <p className="hud-label text-label-2">{m.name}</p>
            <div className="grid grid-cols-7 gap-px text-center">
              {weekdays.map((w, i) => <span key={i} className="hud-label text-[9px]! text-label-3">{w}</span>)}
              {Array.from({ length: m.firstWeekday }, (_, i) => <span key={`b${i}`} />)}
              {Array.from({ length: m.days }, (_, i) => {
                const d = `${m.key}-${String(i + 1).padStart(2, "0")}`;
                const on = entries.filter((e) => e.date === d || (e.end && e.date <= d && d <= e.end));
                const today = d === asOf;
                return (
                  <button key={d} onClick={() => setDay(day === d ? null : d)} aria-pressed={day === d} aria-label={`${d}: ${on.length} entries`}
                    className={`relative flex h-9 flex-col items-center justify-start gap-0.5 pt-1 ${day === d ? "bg-live/15" : on.length ? "bg-white/[0.03] hover:bg-white/[0.06]" : "hover:bg-white/[0.03]"} ${today ? "outline outline-1 outline-live" : ""}`}>
                    <span className={`num text-[11px] ${today ? "text-live" : d < asOf ? "text-label-3" : "text-label-2"}`}>{i + 1}</span>
                    <span className="flex gap-px">
                      {on.slice(0, 3).map((e) => <span key={e.id} className="size-1" style={{ background: statusMeta[e.status].color }} />)}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>
        ))}
      </div>

      {day && (
        <Card live className="space-y-2">
          <p className="hud-label text-live">{shortDate(day)} · {dayEntries.length} entr{dayEntries.length === 1 ? "y" : "ies"}</p>
          {dayEntries.length === 0 ? <p className="text-sm text-label-3">Nothing on this day.</p> : <EntryList list={dayEntries} />}
        </Card>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          <section className="space-y-3">
            <SectionLabel code="01">Objectives · key results</SectionLabel>
            {objectives.length === 0 && <p className="text-sm text-label-3">No objectives in {q}.</p>}
            {objectives.map((o) => (
              <Card key={o.id} className="space-y-3">
                <ItemRow item={o} strong />
                <ul className="space-y-2 border-l border-separator pl-3">
                  {items.filter((k) => k.parentId === o.id).map((k) => <li key={k.id}><ItemRow item={k} /></li>)}
                </ul>
              </Card>
            ))}
          </section>
          <section className="space-y-3">
            <SectionLabel code="02">Milestones · operations · travel</SectionLabel>
            <ul className="space-y-2">
              {others.map((i) => <li key={i.id} className="glass p-3"><ItemRow item={i} /></li>)}
            </ul>
          </section>
        </div>
        <div className="space-y-6">
          <AddItem q={q} />
          <section className="space-y-2">
            <SectionLabel code="03">Calendar · {q}</SectionLabel>
            <EntryList list={entries} />
          </section>
        </div>
      </div>
    </div>
  );
}

function ItemRow({ item, strong }: { item: PlanItem; strong?: boolean }) {
  const { setItemStatus } = useBusiness();
  const { business } = useTrip();
  const [hash] = useHashParam("item");
  const href = exploreHref(item);
  const thisTrip = business?.visitId === item.id;
  return (
    <div id={`item-${item.id}`} className={`scroll-mt-24 space-y-1.5 ${hash === item.id ? "-m-1.5 bg-live/10 p-1.5" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="hud-label border border-line px-1 text-label-3">{item.kind}</span>
        <span className={`min-w-0 flex-1 ${strong ? "font-semibold" : ""}`}>{item.title}</span>
        <StatusPill status={planStatus[item.status]} text={item.status} />
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="font-mono text-[11px] uppercase text-label-3">
          {cityOf(item.branchId)} · {item.owner} · {item.end ? `${shortDate(item.date)}–${shortDate(item.end)}` : `by ${shortDate(item.date)}`}
        </span>
        <span className="w-24"><SegmentMeter value={item.progress / 100} segments={10} label={`${item.title} progress`} /></span>
        <span className="num text-[11px] text-label-2">{item.progress}%</span>
        <span className="ml-auto flex items-center gap-1">
          <button aria-label="Less progress" onClick={() => setItemStatus(item.id, item.status, Math.max(0, item.progress - 10))} className="border border-line p-0.5 text-label-2 hover:text-label"><Minus size={11} /></button>
          <button aria-label="More progress" onClick={() => setItemStatus(item.id, item.progress + 10 >= 100 ? "Done" : item.status, Math.min(100, item.progress + 10))} className="border border-line p-0.5 text-label-2 hover:text-label"><Plus size={11} /></button>
          <select value={item.status} aria-label="Status" onChange={(e) => { haptic("selection"); setItemStatus(item.id, e.target.value as PlanStatus); }}
            className="hud-label border border-line bg-black px-1 py-0.5 text-label-2 outline-none focus:border-live">
            {planStatuses.map((s) => <option key={s}>{s}</option>)}
          </select>
        </span>
      </div>
      {item.travel && (
        <p className="flex flex-wrap items-center gap-2">
          <Plane size={12} className="text-watch" aria-hidden />
          <span className="num text-[11px] text-label-2">{item.travel.origin} → {item.travel.destination}</span>
          {thisTrip ? <Link href="/trips" className="hud-label text-live">This trip · Command center →</Link>
            : item.status !== "Done" && href && <Link href={href} className="hud-label border border-live/50 px-2 py-0.5 text-live hover:bg-live/10">Book travel</Link>}
        </p>
      )}
    </div>
  );
}

function EntryList({ list }: { list: CalendarEntry[] }) {
  return (
    <ul className="glass divide-y divide-separator">
      {list.map((e) => (
        <li key={e.id}>
          <Link href={e.href} className="flex items-center gap-3 px-3 py-2 hover:bg-white/[0.03]">
            <span className="num w-20 shrink-0 text-[11px] text-label-2">{shortDate(e.date)}{e.end ? `–${shortDate(e.end)}` : ""}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">{e.title}</span>
              <span className="hud-label block text-label-3">{e.kind} · {cityOf(e.branchId)}</span>
            </span>
            <span className="size-2 shrink-0" style={{ background: statusMeta[e.status].color }} aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function AddItem({ q }: { q: Quarter }) {
  const { addItem, plan } = useBusiness();
  const first = quarterMonths(q)[0].key;
  const [kind, setKind] = useState<PlanKind>("Milestone");
  const [title, setTitle] = useState("");
  const [branchId, setBranch] = useState("mil");
  const [date, setDate] = useState(`${first}-15`);
  const [end, setEnd] = useState("");
  const [owner, setOwner] = useState("You");
  const [parentId, setParent] = useState("");
  const objectives = plan.filter((i) => i.q === q && i.kind === "Objective");
  const inQ = date.slice(0, 7) >= first && date.slice(0, 7) <= quarterMonths(q)[2].key;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !inQ) return;
    haptic("success");
    const travel = kind === "Visit" ? { origin: branchOf("mil").iata, destination: branchOf(branchId).iata, start_date: date, end_date: end || date } : undefined;
    addItem({ q, kind, title: title.trim(), branchId, date, end: end || undefined, owner, status: "Planned", progress: 0,
      parentId: kind === "Key result" ? parentId || undefined : undefined, travel });
    setTitle("");
  };

  return (
    <form onSubmit={save} className="glass live grid grid-cols-2 gap-3 p-4">
      <p className="hud-label col-span-2 text-live">Add to {q}</p>
      <Field label="Kind">
        <select value={kind} onChange={(e) => setKind(e.target.value as PlanKind)} className={inp}>
          {planKinds.map((k) => <option key={k}>{k}</option>)}
        </select>
      </Field>
      <Field label="Branch"><BranchSelect value={branchId} onChange={setBranch} /></Field>
      <div className="col-span-2"><Field label="Title"><input required value={title} onChange={(e) => setTitle(e.target.value)} className={inp}
        placeholder={kind === "Visit" ? `${cityOf(branchId)} branch visit` : "Launch supplier portal"} /></Field></div>
      <Field label={kind === "Visit" || kind === "Operation" ? "From" : "Date"}><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inp} /></Field>
      <Field label="Until · optional"><input type="date" value={end} min={date} onChange={(e) => setEnd(e.target.value)} className={inp} /></Field>
      <Field label="Owner"><input value={owner} onChange={(e) => setOwner(e.target.value)} className={inp} /></Field>
      {kind === "Key result" && (
        <Field label="Objective">
          <select value={parentId} onChange={(e) => setParent(e.target.value)} className={inp}>
            <option value="">—</option>
            {objectives.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
          </select>
        </Field>
      )}
      {!inQ && <p className="hud-label col-span-2 text-watch">Date must be in {q} ({quarterRange(q)})</p>}
      {kind === "Visit" && <p className="col-span-2 font-mono text-[11px] uppercase text-label-3">Travel MXP → {branchOf(branchId).iata} · book it from the item with Book travel</p>}
      <button type="submit" disabled={!inQ} className="hud-label col-span-2 bg-live py-2.5 font-bold text-black disabled:opacity-40">Add · records on Business journey</button>
    </form>
  );
}
