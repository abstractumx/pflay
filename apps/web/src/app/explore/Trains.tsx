"use client";

import { useMemo, useState } from "react";
import { ArrowLeftRight, ArrowRight, Loader2, Plus, Radar, X } from "lucide-react";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import { SandboxBadge } from "@/components/BookingStatus";
import { api, ApiError, minutes, money, type Offer, type RailConnection, type SearchResponse } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { futureDate } from "@/lib/searchDates";
import { account } from "@/lib/profile";
import { useTrip } from "@/lib/store";
import StationPicker from "./StationPicker";
import { useBook } from "./useBook";
import { ChipGroup, FilterBar, SortGroup, Toggle } from "./Filters";

// Trains: PFLAY searches between two directory stations and hands off; the operator or its seller
// charges the traveller; PFLAY keeps the trip record.

export interface Leg { origin_id: string; destination_id: string; start_date: string; start_time: string }

const firstLeg: Leg = { origin_id: account.homeStation, destination_id: "eu:8544", start_date: "2026-10-22", start_time: "07:00" };

export function useTrains() {
  const [legs, setLegs] = useState<Leg[]>([firstLeg]);
  const [travellers, setTravellers] = useState(1);
  const [results, setResults] = useState<(SearchResponse | null)[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const ready = legs.every((l) => l.origin_id && l.destination_id && l.origin_id !== l.destination_id && l.start_date);

  const setLeg = (i: number, patch: Partial<Leg>) => setLegs((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const swap = (i: number) => { haptic("selection"); setLeg(i, { origin_id: legs[i].destination_id, destination_id: legs[i].origin_id }); };
  // Multi-city: the next leg starts where the last one ends.
  const addLeg = () => setLegs((ls) => [...ls, { origin_id: ls[ls.length - 1].destination_id, destination_id: "", start_date: ls[ls.length - 1].start_date, start_time: "09:00" }]);
  const removeLeg = (i: number) => { setLegs((ls) => ls.filter((_, j) => j !== i)); setResults((rs) => rs.filter((_, j) => j !== i)); setActive(0); };

  const search = async () => {
    if (!ready) return;
    haptic("light");
    setLoading(true);
    setError(null);
    try {
      // Past dates (the sample trip's, once it is over) slide forward; the form shows what was searched.
      const dated = legs.map((l) => ({ ...l, start_date: futureDate(l.start_date) }));
      setLegs(dated);
      setResults(await Promise.all(dated.map((l) => api.search({ mode: "trains", ...l, travellers }))));
      setActive(0);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };
  return { legs, setLeg, swap, addLeg, removeLeg, travellers, setTravellers, search, results, loading, error, ready, active, setActive };
}

export type TrainsState = ReturnType<typeof useTrains>;

export function TrainsForm({ t }: { t: TrainsState }) {
  return (
    <form onSubmit={(e) => { e.preventDefault(); t.search(); }} className="space-y-2">
      {t.legs.map((leg, i) => (
        <div key={i} className="flex flex-wrap items-end gap-2">
          {t.legs.length > 1 && <span className="hud-label w-12 pb-2 text-label-3">Leg {i + 1}</span>}
          <StationPicker label="From" value={leg.origin_id} onChange={(id) => t.setLeg(i, { origin_id: id })} />
          <button type="button" onClick={() => t.swap(i)} aria-label={`Swap From and To${t.legs.length > 1 ? ` on leg ${i + 1}` : ""}`}
            className="grid size-[34px] place-items-center border border-line text-label-2 hover:border-live hover:text-live">
            <ArrowLeftRight size={14} aria-hidden />
          </button>
          <StationPicker label="To" value={leg.destination_id} onChange={(id) => t.setLeg(i, { destination_id: id })} />
          <label className="flex w-36 flex-col gap-1">
            <span className="hud-label text-label-3">Date</span>
            <input type="date" required value={leg.start_date} onChange={(e) => t.setLeg(i, { start_date: e.target.value })}
              className="num border border-line bg-black px-2 py-1.5 text-sm outline-none [color-scheme:dark] focus:border-live" />
          </label>
          <label className="flex w-32 flex-col gap-1">
            <span className="hud-label text-label-3">From time</span>
            <input type="time" value={leg.start_time} onChange={(e) => t.setLeg(i, { start_time: e.target.value })}
              className="num border border-line bg-black px-2 py-1.5 text-sm outline-none [color-scheme:dark] focus:border-live" />
          </label>
          {i > 0 && (
            <button type="button" onClick={() => t.removeLeg(i)} aria-label={`Remove leg ${i + 1}`} className="grid size-[34px] place-items-center text-label-3 hover:text-critical">
              <X size={14} aria-hidden />
            </button>
          )}
        </div>
      ))}
      <div className="flex flex-wrap items-end gap-2">
        <button type="button" onClick={t.addLeg} className="hud-label inline-flex h-[34px] items-center gap-1.5 border border-line px-3 text-label-2 hover:border-live hover:text-live">
          <Plus size={13} aria-hidden /> Add leg
        </button>
        <label className="flex w-16 flex-col gap-1">
          <span className="hud-label text-label-3">Pax</span>
          <input type="number" min={1} max={9} value={t.travellers} onChange={(e) => t.setTravellers(Math.max(1, Math.min(9, Number(e.target.value) || 1)))}
            className="num border border-line bg-black px-2 py-1.5 text-sm outline-none focus:border-live" />
        </label>
        <button type="submit" disabled={!t.ready || t.loading} title={t.ready ? undefined : "Pick both stations on every leg"}
          className="hud-label ml-auto inline-flex h-[34px] items-center gap-2 bg-live px-4 font-bold text-black disabled:opacity-50">
          {t.loading ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Radar size={14} aria-hidden />} Scan
        </button>
      </div>
    </form>
  );
}

export function TrainsResults({ t }: { t: TrainsState }) {
  if (t.error) return <p role="alert" className="hud-label border border-critical/50 bg-critical/5 px-3 py-2 text-critical">{t.error}</p>;
  if (!t.results.length) return <p className="hud-label text-label-3">{t.loading ? "Scanning rail partners…" : "Pick From and To stations, then Scan."}</p>;
  const res = t.results[t.active];
  return (
    <div className="space-y-4">
      {t.results.length > 1 && (
        <div role="tablist" className="flex flex-wrap gap-1">
          {t.results.map((r, i) => (
            <button key={i} role="tab" aria-selected={t.active === i} onClick={() => t.setActive(i)}
              className={`hud-label border px-3 py-1.5 ${t.active === i ? "border-live text-live" : "border-line text-label-2"}`}>
              Leg {i + 1} · {r?.query.origin} → {r?.query.destination}
            </button>
          ))}
        </div>
      )}
      {res && <LegResults key={t.active} res={res} />}
    </div>
  );
}

const sorts = ["Departure", "Price", "Duration"] as const;
const hhmm = (iso?: string | null) => iso?.slice(11, 16) ?? "—";

function LegResults({ res }: { res: SearchResponse }) {
  const [classes, setClasses] = useState<string[]>([]);
  const [operators, setOperators] = useState<string[]>([]);
  const [directOnly, setDirectOnly] = useState(false);
  const [sort, setSort] = useState<(typeof sorts)[number]>("Departure");
  const [open, setOpen] = useState<string | null>(null);

  const allClasses = [...new Set(res.offers.map((o) => o.rail?.travel_class ?? ""))].filter(Boolean);
  const allOperators = [...new Set(res.offers.flatMap((o) => o.rail?.legs.map((l) => l.operator) ?? []))];
  const shown = useMemo(() => {
    const key = (o: Offer) => (sort === "Price" ? o.price ?? Infinity : sort === "Duration" ? o.duration_min ?? Infinity : o.start ?? "");
    return res.offers
      .filter((o) => (!classes.length || classes.includes(o.rail?.travel_class ?? "")) && (!directOnly || !o.rail?.changes) &&
        (!operators.length || o.rail?.legs.some((l) => operators.includes(l.operator))))
      .sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  }, [res.offers, classes, operators, directOnly, sort]);
  const direct = shown.filter((o) => !o.rail?.changes);
  const changes = shown.filter((o) => o.rail?.changes);


  return (
    <div className="space-y-4">
      <FilterBar>
        <SortGroup options={sorts} value={sort} onChange={setSort} />
        <ChipGroup label="Class" values={allClasses} picked={classes} onChange={setClasses} />
        <ChipGroup label="Operator" values={allOperators} picked={operators} onChange={setOperators} />
        <Toggle label="Direct only" on={directOnly} onChange={setDirectOnly} />
      </FilterBar>
      {([["Direct", direct], ["With changes", changes]] as const).map(([label, list]) => list.length > 0 && (
        <section key={label} className="space-y-2">
          <SectionLabel>{label} · {list.length}</SectionLabel>
          {list.map((o) => <TrainRow key={o.id} o={o} open={open === o.id} onToggle={() => setOpen(open === o.id ? null : o.id)} />)}
        </section>
      ))}
      {!shown.length && <p className="hud-label text-label-3">No train matches these filters.</p>}
      <p className="hud-label text-label-3">
        Stations: Trainline EU stations (ODbL) and Amtrak GTFS. Live delays become status nodes on the train in your Journey Timeline.
      </p>
    </div>
  );
}

function TrainRow({ o, open, onToggle }: { o: Offer; open: boolean; onToggle: () => void }) {
  const rail = o.rail!;
  const days = o.end && o.start && o.end.slice(0, 10) !== o.start.slice(0, 10) ? " +1" : "";
  return (
    <article className={`glass ${open ? "live" : ""}`}>
      <button onClick={() => { haptic("selection"); onToggle(); }} aria-expanded={open}
        className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-1 p-4 text-left hover:bg-white/[0.03]">
        <div className="num text-lg">
          {hhmm(o.start)} <ArrowRight size={13} className="inline text-label-3" aria-hidden /> {hhmm(o.end)}<span className="text-xs text-label-3">{days}</span>
          <p className="hud-label text-label-3">{minutes(o.duration_min)} · {rail.changes ? `${rail.changes} change${rail.changes > 1 ? "s" : ""}` : "Direct"}</p>
        </div>
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {rail.legs.map((l) => `${l.operator} ${l.number}`).join(" → ")}
            {o.partner.mock && <SandboxBadge />}
          </p>
          <p className="hud-label flex flex-wrap gap-x-3 text-label-3">
            <span className="text-label-2">{rail.travel_class}</span>
            <span className={o.refundable ? "text-on-time" : ""}>{rail.refund_rule}</span>
            <span>Seller {rail.seller}</span>
          </p>
          {rail.connections.map((c) => <ConnectionLine key={c.station_id + c.arrive} c={c} compact />)}
        </div>
        <p className="num text-right text-xl">{o.price != null ? money(o.price, o.currency) : <span className="hud-label text-label-2">Price at {rail.seller}</span>}</p>
      </button>
      {open && <Confirm o={o} />}
    </article>
  );
}

// The same free-time gap used on flights: minutes between trains, the walk, safe or tight.
function ConnectionLine({ c, compact }: { c: RailConnection; compact?: boolean }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <StatusPill status={c.status === "safe" ? "onTime" : "watch"} text={c.status} />
      <span>Change at {c.station} · <span className="num">{c.gap_min} min</span></span>
      {!compact && <span className="text-label-2">({hhmm(c.arrive)} → {hhmm(c.depart)}, {c.minimum} min minimum transfer, {c.buffer_min} min spare)</span>}
      {c.walk_note && <span className="hud-label text-label-3">{c.walk_note}</span>}
    </p>
  );
}

// Confirm on PFLAY, pay at the seller. PFLAY's fee is its own line, shown before the redirect.
function Confirm({ o }: { o: Offer }) {
  const rail = o.rail!;
  const { decl } = useTrip();
  const { book, busy, error } = useBook(o);
  const fee = o.fee;
  const total = o.price != null ? o.price + (fee?.added_to_price && fee.amount ? fee.amount : 0) : null;
  const petsDeclared = decl.pet || decl.review.pets === "reviewed";
  return (
    <div className="space-y-4 border-t border-separator p-4">
      <ol className="space-y-2">
        {rail.legs.map((l, i) => (
          <li key={i} className="space-y-1">
            <p className="num text-sm">
              <span className="text-label-2">{hhmm(l.depart)}</span> {l.origin}{l.platform_from && <span className="hud-label text-label-3"> pl. {l.platform_from}</span>}
              {" → "}<span className="text-label-2">{hhmm(l.arrive)}</span> {l.destination}{l.platform_to && <span className="hud-label text-label-3"> pl. {l.platform_to}</span>}
              <span className="hud-label ml-2 text-label-3">{l.operator} {l.number}</span>
            </p>
            {rail.connections[i] && <ConnectionLine c={rail.connections[i]} />}
          </li>
        ))}
      </ol>
      <Card className="space-y-1.5">
        <SectionLabel>Before you leave PFLAY</SectionLabel>
        <Line k={`Fare · ${rail.travel_class}`} v={o.price != null ? money(o.price, o.currency) : `Set at ${rail.seller}`} />
        <Line k="PFLAY fee" v={!fee ? `None quoted by ${rail.seller}` : fee.amount != null
          ? `${fee.added_to_price ? "+ " : ""}${money(fee.amount, fee.currency)}${fee.rate != null ? ` (${(fee.rate * 100).toFixed(1)} %)` : ""}`
          : "Not quoted"} note={fee?.note ?? undefined} />
        <Line k={`You pay ${rail.seller}`} v={total != null ? money(total, o.currency) : "At the seller"} strong />
        <p className="hud-label text-label-3">
          Payment {rail.apple_pay ? "by card or Apple Pay" : "by card"} at {rail.seller}. Fare and any deposit stay with the seller; PFLAY never sees card data.
        </p>
        <p className="hud-label text-label-3">Refund: {rail.refund_rule}</p>
        {rail.luggage_rule && <p className="hud-label text-label-3">Luggage: {rail.luggage_rule}</p>}
        {petsDeclared && rail.pet_rule && <p className="hud-label text-watch">Pet declared on this trip · {rail.pet_rule}</p>}
      </Card>
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={book} disabled={busy} className="hud-label inline-flex items-center gap-2 bg-live px-4 py-2 font-bold text-black disabled:opacity-60">
          {busy && <Loader2 size={13} className="animate-spin" aria-hidden />} Continue to {rail.seller}
        </button>
        {error && <span className="hud-label text-critical">{error}</span>}
      </div>
    </div>
  );
}

function Line({ k, v, note, strong }: { k: string; v: string; note?: string; strong?: boolean }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-separator pb-1.5 last:border-0">
      <span className="text-sm text-label-2">{k}{note && <span className="hud-label block text-label-3">{note}</span>}</span>
      <span className={`num ${strong ? "text-lg font-semibold" : ""}`}>{v}</span>
    </div>
  );
}
