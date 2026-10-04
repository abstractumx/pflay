"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Camera, MapPin, Plus, Star, Trash2, X } from "lucide-react";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import { euro } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { eventKinds, type Attachment, type CostCategory, type EventKind, type JourneyNode } from "@/lib/journey";
import { companions } from "@/lib/profile";
import { eventMinutes, useTrip } from "@/lib/store";
import { sched } from "@/lib/schedule";

// People already in the user's Contacts (sample). Anyone else is a name typed once.
const contacts = [...companions.map((c) => c.name), "Sara Lind", "Marco Bianchi"];
const pin = (place: string) => `https://maps.apple.com/?q=${encodeURIComponent(place)}`;
const defaultCategory = (k: EventKind): CostCategory => (k === "Restaurant" ? "Food" : k === "Tour" ? "Transport" : "Activities");

// Events: what the traveller did between phases. Each event is a Journey Timeline node. Spec: product doc §5.16.
export default function EventsSector() {
  const { nodes, archived } = useTrip();
  const [adding, setAdding] = useState(false);
  const events = nodes.filter((n) => n.type === "event");
  const live = events.filter((n) => !n.deleted);
  const activities = live.filter((n) => n.category === "Activities").reduce((s, n) => s + (n.amount ?? 0), 0);
  const people = nodes.filter((n) => n.parentEvent && !n.deleted).length;
  const openReceipts = live.filter((n) => n.event?.payer === "You" && (n.amount ?? 0) > 0 && !n.event.receipt).length;
  const minutes = live.reduce((s, n) => s + eventMinutes(n), 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-px border border-line bg-separator sm:grid-cols-5">
        <Fig label="Events" value={String(live.length)} sub={events.length > live.length ? `${events.length - live.length} deleted` : "on the timeline"} />
        <Fig label="Activities" value={euro(activities, true)} sub="on the cost dashboard" />
        <Fig label="People" value={String(people)} sub="encounter nodes" />
        <Fig label="Open receipts" value={String(openReceipts)} sub="you paid, no receipt" color={openReceipts ? "var(--watch)" : undefined} />
        <Fig label="Time in events" value={`${minutes} min`} sub="not time cost" />
      </div>

      {!archived && (adding ? (
        <EventForm onDone={() => setAdding(false)} />
      ) : (
        <button onClick={() => { haptic("selection"); setAdding(true); }}
          className="hud-label inline-flex items-center gap-1.5 bg-live px-3 py-2 font-bold text-black">
          <Plus size={12} aria-hidden /> Log an event
        </button>
      ))}

      <section className="space-y-3">
        <SectionLabel>Events · newest first</SectionLabel>
        {events.length === 0 && <p className="text-sm text-label-3">Nothing logged yet.</p>}
        <ul className="space-y-3">
          {[...events].reverse().map((n) => <EventCard key={n.id} node={n} />)}
        </ul>
      </section>
      <p className="font-mono text-[11px] uppercase text-label-3">
        The venue charges you. Aether records only the amount you confirm or scan; the Aether fee does not change.
      </p>
    </div>
  );
}

function EventCard({ node }: { node: JourneyNode }) {
  const { nodes, deleteNode, archived } = useTrip();
  const [del, setDel] = useState(false);
  const [reason, setReason] = useState("");
  const e = node.event!;
  const people = nodes.filter((p) => p.parentEvent === node.id);
  const openReceipt = e.payer === "You" && (node.amount ?? 0) > 0 && !e.receipt;
  return (
    <li className={`glass space-y-2 p-4 ${node.deleted ? "opacity-70" : ""}`} id={`event-${node.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Star size={14} className="text-live" aria-hidden />
        <p className={`font-semibold ${node.deleted ? "line-through decoration-critical decoration-2" : ""}`}>{node.title}</p>
        <span className="hud-label text-label-3">{e.kind === "Custom" ? e.custom : e.kind} · {e.start}–{e.end}</span>
        <StatusPill status={e.planned ? "info" : "watch"} text={e.planned ? "Planned" : "Extra"} />
        {node.lane === 1 && <StatusPill status="watch" text="Replaced a planned block" />}
        {node.deleted && <StatusPill status="critical" text={`Deleted ${node.deleted.at}`} />}
      </div>
      {node.deleted && <p className="text-sm text-critical">Reason: {node.deleted.reason} · cash and people left the totals</p>}
      <p className="text-sm text-label-2">{node.detail}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <a href={pin(node.place)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-live"><MapPin size={13} aria-hidden />{node.place} ↗</a>
        {e.recorded ? (
          <span className="num">
            {euro(e.recorded, true)} · {e.payer === "You" ? `you paid · ${node.category}` : `paid by ${e.payerName ?? "partner"} · €0 to you`}
          </span>
        ) : <span className="text-label-3">No cash</span>}
        {e.gapId && <span className="hud-label text-label-2">Used free time: lounge → boarding</span>}
        {openReceipt ? <StatusPill status="watch" text="Receipt open" /> : e.recorded && e.payer === "You" ? <StatusPill status="onTime" text="Receipt attached" /> : null}
      </div>
      {people.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="hud-label text-label-3">People</span>
          {people.map((p) => (
            <Link key={p.id} href={`/trips/journey#node=${p.id}`} className={`hud-label border border-line px-2 py-0.5 ${p.deleted ? "text-label-3 line-through" : "text-label-2 hover:text-live"}`}>
              {p.person?.name}{contacts.includes(p.person?.name ?? "") ? " · Contacts" : " · new"}
            </Link>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/trips/journey#node=${node.id}`} className="hud-label text-live">On timeline →</Link>
        {!node.deleted && !archived && !del && (
          <button onClick={() => setDel(true)} className="hud-label inline-flex items-center gap-1 text-critical"><Trash2 size={11} aria-hidden /> Delete</button>
        )}
      </div>
      {del && (
        <form onSubmit={(ev) => { ev.preventDefault(); if (reason.trim().length >= 3) { haptic("warning"); deleteNode(node.id, reason.trim()); setDel(false); } }}
          className="flex flex-wrap gap-2 border border-critical/40 bg-critical/5 p-2" aria-label="Delete event">
          <input value={reason} onChange={(ev) => setReason(ev.target.value)} placeholder="Why? (kept as a trace)" aria-label="Reason"
            className="min-w-48 flex-1 border border-line bg-black px-2 py-1.5 text-sm outline-none focus:border-critical" />
          <button type="submit" disabled={reason.trim().length < 3} className="hud-label bg-critical px-3 py-1.5 font-bold text-black disabled:opacity-40">Delete with reason</button>
          <button type="button" onClick={() => setDel(false)} className="hud-label border border-line px-3 py-1.5 text-label-2">Cancel</button>
        </form>
      )}
    </li>
  );
}

function EventForm({ onDone }: { onDone: () => void }) {
  const { addNode, updateNode, clockNow } = useTrip();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<EventKind>("Social meeting");
  const [custom, setCustom] = useState("");
  const [place, setPlace] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [people, setPeople] = useState<string[]>([]);
  const [typed, setTyped] = useState("");
  const [amount, setAmount] = useState(0);
  const [category, setCategory] = useState<CostCategory>("Activities");
  const [payer, setPayer] = useState<"You" | "Partner">("You");
  const [payerName, setPayerName] = useState("");
  const [planned, setPlanned] = useState(false);
  const [replaced, setReplaced] = useState(false);
  const [useGap, setUseGap] = useState(false);
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [receipt, setReceipt] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const counter = useRef(0);

  const togglePerson = (name: string) => setPeople((l) => (l.includes(name) ? l.filter((x) => x !== name) : [...l, name]));
  const pick = (list: FileList | null) => {
    if (!list) return;
    // Copy the files now: the input is cleared right after, before a deferred state update would read it.
    const added = [...list].filter((f) => f.type.startsWith("image/") || f.type.startsWith("video/")).map((f): Attachment => {
      counter.current += 1;
      return { id: `e${Date.now()}-${counter.current}`, kind: f.type.startsWith("video/") ? "video" : "photo", name: f.name, url: URL.createObjectURL(f), size: f.size };
    });
    setFiles((l) => [...l, ...added]);
  };

  const save = () => {
    const now = clockNow();
    if (title.trim().length < 2) return setError("Give the event a title.");
    if (kind === "Custom" && custom.trim().length < 2) return setError("Name the custom event type.");
    if (!/^\d\d:\d\d$/.test(start) || !/^\d\d:\d\d$/.test(end)) return setError("Set a start and an end time.");
    if (end <= start) return setError("The end must be after the start.");
    if (start > now) return setError(`Events record what you did: start at ${now} or earlier.`);
    if (useGap && (start < sched.securityCleared || end > now)) return setError(`A free-time event must sit inside the airside wait (${sched.securityCleared} → ${now}).`);
    if (!place.trim()) return setError("Add the place (it becomes a Maps pin).");

    const paidByYou = payer === "You" && amount > 0;
    const id = addNode({
      type: "event", title: title.trim(), detail: note.trim() || `${kind === "Custom" ? custom.trim() : kind} at ${place.trim()}`,
      place: place.trim(), coords: "Maps pin", source: "You", origin: "/trips/events", manual: true, pending: true, at: start, phase: "preflight",
      lane: replaced ? 1 : 0, links: ["Maps", ...(people.length ? ["Contacts" as const] : []), ...(files.length ? ["Photos" as const] : [])],
      attachments: files,
      ...(paidByYou ? { amount, category, ...(planned ? {} : { cost: amount }) } : {}),
      event: {
        kind, custom: kind === "Custom" ? custom.trim() : undefined, start, end, people, payer,
        payerName: payer === "Partner" ? payerName.trim() || "partner" : undefined,
        recorded: amount > 0 ? amount : undefined, planned, gapId: useGap ? "g1" : undefined, receipt: receipt && files.length > 0,
      },
    });
    // People on the event become encounter nodes (they reach "Who I met" and can match Contacts).
    people.forEach((name) => addNode({
      type: "encounter", title: `Met ${name}`, detail: `At ${title.trim()}`, place: place.trim(), coords: "Maps pin", source: "Event",
      at: start, phase: "preflight", parentEvent: id, links: ["Contacts"],
      person: { name, role: contacts.includes(name) ? "In your Contacts" : "Name typed once · not in Contacts", context: `Met at ${title.trim()} (${kind === "Custom" ? custom.trim() : kind})` },
    }));
    setTimeout(() => updateNode(id, { pending: false }), 1800);
    haptic("success");
    onDone();
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="glass live space-y-3 p-4" aria-label="Log an event">
      <p className="hud-label text-live">New event · becomes a Journey Timeline node</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_12rem]">
        <F label="Title"><input value={title} onChange={(e) => { setTitle(e.target.value); setError(null); }} autoFocus className={inp} placeholder="Dinner with the team" /></F>
        <F label="Type">
          <select value={kind} onChange={(e) => { const k = e.target.value as EventKind; setKind(k); setCategory(defaultCategory(k)); }} className={inp}>
            {eventKinds.map((k) => <option key={k}>{k}</option>)}
          </select>
        </F>
      </div>
      {kind === "Custom" && <F label="Custom type name"><input value={custom} onChange={(e) => setCustom(e.target.value)} className={inp} placeholder="Wine tasting" /></F>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_7rem_7rem]">
        <F label="Place (Maps pin)"><input value={place} onChange={(e) => setPlace(e.target.value)} className={inp} placeholder="Caffè Milano, Malpensa T1" /></F>
        <F label="Start"><input type="time" value={start} onChange={(e) => setStart(e.target.value)} className={`${inp} [color-scheme:dark]`} /></F>
        <F label="End"><input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className={`${inp} [color-scheme:dark]`} /></F>
      </div>

      <F label="Who was there">
        <div className="flex flex-wrap gap-1.5">
          {[...new Set([...contacts, ...people])].map((name) => (
            <button key={name} type="button" onClick={() => togglePerson(name)} aria-pressed={people.includes(name)}
              className={`hud-label border px-2 py-1 ${people.includes(name) ? "border-live bg-live/15 text-live" : "border-line text-label-2"}`}>
              {name}{contacts.includes(name) ? "" : " · typed"}
            </button>
          ))}
          <span className="inline-flex">
            <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type a name once" aria-label="Type a name"
              className="w-40 border border-line bg-black px-2 py-1 text-xs outline-none focus:border-live" />
            <button type="button" onClick={() => { if (typed.trim()) { togglePerson(typed.trim()); setTyped(""); } }}
              className="border border-l-0 border-line px-2 text-live" aria-label="Add name"><Plus size={12} /></button>
          </span>
        </div>
      </F>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <F label="Amount €"><input type="number" min={0} step="0.5" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className={`num ${inp}`} /></F>
        <F label="Cost line">
          <select value={category} onChange={(e) => setCategory(e.target.value as CostCategory)} className={inp}>
            {(["Activities", "Food", "Transport"] as CostCategory[]).map((c) => <option key={c}>{c}</option>)}
          </select>
        </F>
        <F label="Payer">
          <select value={payer} onChange={(e) => setPayer(e.target.value as "You" | "Partner")} className={inp}>
            <option>You</option><option>Partner</option>
          </select>
        </F>
        {payer === "Partner"
          ? <F label="Partner name"><input value={payerName} onChange={(e) => setPayerName(e.target.value)} className={inp} placeholder="Marco" /></F>
          : <F label="Budget"><select value={planned ? "Planned" : "Extra"} onChange={(e) => setPlanned(e.target.value === "Planned")} className={inp}><option>Extra</option><option>Planned</option></select></F>}
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-2">
        <Check label="Used the airside free time (lounge → boarding)" checked={useGap} onChange={setUseGap} />
        <Check label="Replaced a planned block (draws a branch)" checked={replaced} onChange={setReplaced} />
      </div>

      <F label="Note"><textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={inp} /></F>
      <div className="flex flex-wrap items-center gap-3">
        <label className="hud-label inline-flex cursor-pointer items-center gap-1.5 border border-live/50 px-2.5 py-1.5 text-live hover:bg-live/10">
          <Camera size={12} aria-hidden /> Photo or receipt
          <input type="file" accept="image/*,video/*" multiple className="sr-only" onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
        </label>
        {files.map((f) => (
          <span key={f.id} className="hud-label inline-flex items-center gap-1 border border-line px-2 py-1 text-label-2">
            {f.name}
            <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((l) => l.filter((x) => x.id !== f.id))}><X size={11} /></button>
          </span>
        ))}
        {files.length > 0 && <Check label="This is the receipt" checked={receipt} onChange={setReceipt} />}
      </div>

      <p className="text-xs text-label-3">The venue charges you. Aether records the amount you confirm; the Aether fee does not change. Time inside the event is not time cost.</p>
      {error && <p role="alert" className="text-sm text-critical">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="hud-label bg-live px-3 py-2 font-bold text-black">Add event</button>
        <button type="button" onClick={onDone} className="hud-label border border-line px-3 py-2 text-label-2">Cancel</button>
      </div>
    </form>
  );
}

const inp = "w-full border border-line bg-black px-3 py-2 text-sm outline-none focus:border-live";

function F({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1"><span className="hud-label text-label-3">{label}</span>{children}</label>;
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="hud-label flex items-center gap-1.5 text-label-2">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-[var(--live)]" /> {label}
    </label>
  );
}

function Fig({ label, value, sub, color }: { label: string; value: string; sub: string; color?: string }) {
  return (
    <Card className="border-0! bg-black! p-4">
      <p className="hud-label text-label-3">{label}</p>
      <p className="num text-xl" style={{ color }}>{value}</p>
      <p className="font-mono text-[10px] uppercase text-label-3">{sub}</p>
    </Card>
  );
}
