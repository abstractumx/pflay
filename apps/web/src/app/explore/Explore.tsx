"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Briefcase, Loader2, Radar, User } from "lucide-react";
import { SectionLabel } from "@/components/ui";
import { SandboxBadge } from "@/components/BookingStatus";
import { api, ApiError, minutes, modeLabel, money, when, type Mode, type Offer, type SearchQuery, type SearchResponse } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { futureDate } from "@/lib/searchDates";
import { useBusiness } from "@/lib/businessStore";
import { lensName, useLens } from "@/lib/lens";
import { useTrip } from "@/lib/store";
import { kerbReady, places } from "@/lib/schedule";
import AirportPicker from "./AirportPicker";
import FlightPreview from "./FlightPreview";
import { ChipGroup, FilterBar, OptionGroup, RangeFilter, SortGroup, Toggle } from "./Filters";
import { HotelForm, HotelPartnerStrip, HotelResults, useHotelSearch } from "./hotels/HotelSearch";
import { CarChooser, CarModeSwitch, RentResults, RideResults, type CarMode } from "./Cars";
import { useBook } from "./useBook";
import { TrainsForm, TrainsResults, useTrains } from "./Trains";

const modes: Mode[] = ["flights", "hotels", "trains", "cars", "events"];

type Form = Omit<SearchQuery, "mode">;
// A slot is one search with its own form and results: each mode, with cars split into rent and ride.
// Hotels have their own search (merged per property, by city or area): hotels/HotelSearch.tsx.
type Slot = Exclude<Mode, "cars" | "hotels" | "trains" | "art"> | CarMode; // art lives in Services → Art
const slotOf = (mode: Mode, car: CarMode | null): Slot | null => (mode === "cars" ? car : mode === "hotels" || mode === "trains" || mode === "art" ? null : mode);
const defaults: Record<Slot, Form> = {
  flights: { origin: "MXP", destination: "JFK", start_date: "2026-10-21", end_date: null, travellers: 1 },
  rent: { city: "JFK Airport", dropoff: "", start_date: "2026-10-21", start_time: "10:00", end_date: "2026-10-23", end_time: "10:00", travellers: 1 },
  // The arrival ride: JFK kerb → hotel, at the kerb time the schedule derives.
  ride: { origin: places.jfk, destination: places.hotel, start_date: "2026-10-21", start_time: kerbReady, travellers: 1 },
  events: { city: "New York", start_date: "2026-10-21", end_date: "2026-10-23", keyword: "", travellers: 2 },
};

// Which inputs each mode asks for: [field, label, input type] ("airport" = AirportPicker, picked from the list).
const fields: Record<Slot, [keyof Form, string, string][]> = {
  flights: [["origin", "From", "airport"], ["destination", "To", "airport"], ["start_date", "Depart", "date"], ["end_date", "Return", "date"], ["travellers", "Pax", "number"]],
  rent: [["city", "Pickup", "text"], ["dropoff", "Return (if different)", "text"], ["start_date", "From", "date"], ["start_time", "At", "time"],
    ["end_date", "Until", "date"], ["end_time", "At", "time"]],
  ride: [["origin", "Pickup", "text"], ["destination", "Drop-off", "text"], ["start_date", "Date", "date"], ["start_time", "Time", "time"]],
  events: [["city", "City", "text"], ["start_date", "From", "date"], ["end_date", "Until", "date"], ["keyword", "Keyword", "text"], ["travellers", "Tickets", "number"]],
};

const sorts = ["Price", "Departure", "Duration"] as const;
type Sort = (typeof sorts)[number];

// Explore: one scanner over partner inventory for every mode. Spec: product doc §5.2–5.3.
// Results come from the backend, which asks each connected partner; booking hands off to the partner's checkout.
export default function Explore() {
  const [mode, setMode] = useState<Mode>("flights");
  const [car, setCar] = useState<CarMode | null>(null); // cars search nothing until rent or ride is picked
  const [forms, setForms] = useState(defaults);
  const [results, setResults] = useState<Partial<Record<Slot, SearchResponse>>>({});
  const [loading, setLoading] = useState<Slot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ref, setRef] = useState<string | null>(null); // Business plan item this search books travel for
  const slot = slotOf(mode, car);
  const hotels = useHotelSearch();
  const trains = useTrains(); // trains run their own legs (multi-city) between directory stations

  const run = async (m: Slot, given: Form = forms[m]) => {
    // Past dates (the sample trip's, once it is over) slide forward; the form shows what was searched.
    const form = { ...given, start_date: futureDate(given.start_date), end_date: given.end_date ? futureDate(given.end_date) : given.end_date };
    setForms((f) => ({ ...f, [m]: form }));
    haptic("light");
    setLoading(m);
    setError(null);
    const base = m === "rent" || m === "ride" ? { mode: "cars" as const, car_mode: m } : { mode: m };
    try {
      const res = await api.search({ ...base, ...form, end_date: form.end_date || null, keyword: form.keyword || null,
        dropoff: form.dropoff || null, start_time: form.start_time || null, end_time: form.end_time || null });
      setResults((r) => ({ ...r, [m]: res }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setLoading(null);
    }
  };

  // First scan on arrival, deferred out of the effect body. `?mode=cars&car=ride` opens a mode directly.
  useEffect(() => {
    const t = setTimeout(() => {
      const q = new URLSearchParams(window.location.search);
      const m = (modes as string[]).includes(q.get("mode") ?? "") ? (q.get("mode") as Mode) : "flights";
      const c = q.get("car") === "rent" || q.get("car") === "ride" ? (q.get("car") as CarMode) : null;
      setMode(m);
      setCar(c);
      const first = slotOf(m, c);
      // Prefill from the link (Business → Quarter planner "Book travel": route, dates and the plan item it serves).
      const prefill = first ? { ...defaults[first] } : null;
      if (prefill) for (const k of ["origin", "destination", "city", "start_date", "end_date"] as const) {
        const v = q.get(k);
        if (v) (prefill as Record<string, unknown>)[k] = v;
      }
      if (first && prefill) setForms((f) => ({ ...f, [first]: prefill }));
      setRef(q.get("ref"));
      if (first) run(first, prefill ?? defaults[first]);
      if (m === "trains") trains.search();
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (m: Mode) => {
    haptic("selection");
    setMode(m);
    setError(null);
    const next = slotOf(m, car);
    if (next && !results[next]) run(next);
    if (m === "trains" && !trains.results.length) trains.search();
  };
  const pickCar = (c: CarMode) => {
    setCar(c);
    if (!results[c]) run(c);
  };
  const set = (k: keyof Form, v: string) => slot &&
    setForms((f) => ({ ...f, [slot]: { ...f[slot], [k]: k === "travellers" ? Math.max(1, Math.min(9, Number(v) || 1)) : v } }));

  const res = slot ? results[slot] : undefined;
  return (
    <div className="space-y-6">
      {/* Scanner: stays pinned under the HUD bar while results scroll. */}
      <div className="sticky top-9 z-20 -mx-4 space-y-3 border-b border-separator bg-black/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div role="radiogroup" aria-label="Mode" className="flex border border-line p-0.5">
          {modes.map((m) => (
            <button key={m} role="radio" aria-checked={mode === m} onClick={() => pick(m)}
              className={`hud-label flex-1 px-2 py-2 transition ${mode === m ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>
              {modeLabel[m]}
            </button>
          ))}
        </div>
        {mode === "cars" && !car && <CarChooser onPick={pickCar} />}
        {mode === "cars" && car && <CarModeSwitch value={car} onChange={pickCar} />}
        {slot && <form onSubmit={(e) => { e.preventDefault(); run(slot); }} className="flex flex-wrap items-end gap-2">
          {fields[slot].map(([k, label, type]) => type === "airport" ? (
            <AirportPicker key={k} label={label} value={String(forms[slot][k] ?? "")} onChange={(code) => set(k, code)} />
          ) : (
            <label key={k} className={`flex flex-col gap-1 ${type === "number" ? "w-16" : type === "date" ? "w-36" : type === "time" ? "w-32" : "min-w-28 flex-1"}`}>
              <span className="hud-label text-label-3">{label}</span>
              <input type={type} value={(forms[slot][k] as string | number | null | undefined) ?? ""} min={type === "number" ? 1 : undefined}
                max={type === "number" ? 9 : undefined} required={k === "start_date"} onChange={(e) => set(k, e.target.value)}
                className="num border border-line bg-black px-2 py-1.5 text-sm outline-none [color-scheme:dark] focus:border-live" />
            </label>
          ))}
          <button type="submit" disabled={loading === slot}
            className="hud-label inline-flex h-[34px] items-center gap-2 bg-live px-4 font-bold text-black disabled:opacity-60">
            {loading === slot ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Radar size={14} aria-hidden />} Scan
          </button>
        </form>}
        {res && <PartnerStrip res={res} />}
        {mode === "trains" && <TrainsForm t={trains} />}
        {mode === "trains" && trains.results[trains.active] && <PartnerStrip res={trains.results[trains.active]!} />}
        {mode === "hotels" && <HotelForm h={hotels} />}
        {mode === "hotels" && hotels.res && <HotelPartnerStrip res={hotels.res} />}
      </div>

      {ref ? <PlanRef id={ref} onClear={() => setRef(null)} /> : <LensLine />}
      {error && <p role="alert" className="hud-label border border-critical/50 bg-critical/5 px-3 py-2 text-critical">{error}</p>}
      {mode === "events" && (
        <p className="text-sm text-label-2">
          Tickets come from event partners. Events you log during a trip (meetings, dinners) live in <Link href="/trips/events" className="text-live">Trips → Events</Link>.
        </p>
      )}
      {mode === "hotels" && <HotelResults h={hotels} />}
      {mode === "trains" && <TrainsResults t={trains} />}
      {!slot ? null : !res ? !error && <p className="hud-label text-label-3">Scanning partners…</p>
        : slot === "ride" ? <RideResults key="ride" res={res} />
        : slot === "rent" ? <RentResults key="rent" res={res} />
        : <Results key={slot} mode={mode} res={res} />}
    </div>
  );
}

// Who pays for what is booked here: the Personal / Business view decides which side the booking's spend lands on.
function LensLine() {
  const { lens } = useLens();
  const { business } = useTrip();
  const Icon = lens === "business" ? Briefcase : User;
  return (
    <p className="flex flex-wrap items-center gap-2 border border-line px-3 py-2 text-sm">
      <Icon size={14} className="text-live" aria-hidden />
      <span className="hud-label text-live">{lensName[lens]} view</span>
      <span className="text-label-2">
        {lens === "personal" ? "What you book lands on the timeline as personal spend."
          : business ? `What you book lands as company spend on ${business.costCenter} · ${business.purpose}.`
          : "The trip is not tagged business: bookings stay personal until it is."}
      </span>
      {lens === "business" && <Link href="/business/plan" className="hud-label ml-auto text-live">Quarter planner →</Link>}
    </p>
  );
}

// Booking travel for a Business plan item (a branch visit): shows which one, and links back to it.
function PlanRef({ id, onClear }: { id: string; onClear: () => void }) {
  const { plan } = useBusiness();
  const item = plan.find((i) => i.id === id);
  if (!item) return null;
  return (
    <p className="flex flex-wrap items-center gap-2 border border-live/40 bg-live/5 px-3 py-2 text-sm">
      <Briefcase size={14} className="text-live" aria-hidden />
      <span className="hud-label text-live">Business · {item.q}</span>
      <span>{item.title}</span>
      <span className="font-mono text-[11px] uppercase text-label-3">{item.travel?.origin} → {item.travel?.destination} · {item.date} → {item.end ?? item.date}</span>
      <Link href={`/business/plan#item=${item.id}`} className="hud-label ml-auto text-live">Plan item →</Link>
      <button onClick={onClear} className="hud-label text-label-3 hover:text-label">Clear</button>
    </p>
  );
}

function PartnerStrip({ res }: { res: SearchResponse }) {
  return (
    <p className="hud-label flex flex-wrap items-center gap-x-4 gap-y-1 text-label-3">
      {res.partners.map((p) => (
        <span key={p.id} className="inline-flex items-center gap-1.5" title={p.error ?? undefined}>
          <span className={`size-1.5 ${p.status === "ok" ? "bg-on-time" : "bg-critical"}`} aria-hidden />
          <span className="text-label-2">{p.name}</span> {p.status === "ok" ? `${p.count} · ${(p.latency_ms / 1000).toFixed(1)} s` : p.status}
          {p.mock && <SandboxBadge />}
        </span>
      ))}
      {res.cached && <span>cached</span>}
    </p>
  );
}

function Results({ mode, res }: { mode: Mode; res: SearchResponse }) {
  const prices = res.offers.map((o) => o.price ?? 0);
  const ceiling = Math.ceil(Math.max(0, ...prices));
  const [maxPrice, setMaxPrice] = useState(ceiling);
  const [partners, setPartners] = useState<string[]>([]);
  const [refundable, setRefundable] = useState(false);
  const [maxStops, setMaxStops] = useState(2);
  const [sort, setSort] = useState<Sort>("Price");
  const [pickedId, setPicked] = useState<string | null>(null);

  const shown = useMemo(() => {
    const list = res.offers.filter((o) =>
      (o.price ?? 0) <= maxPrice && (!partners.length || partners.includes(o.partner.id)) &&
      (!refundable || o.refundable) && (mode !== "flights" || (o.stops ?? 0) <= maxStops));
    const key: Record<Sort, (o: Offer) => number | string> = {
      Price: (o) => o.price ?? Infinity, Departure: (o) => o.start ?? "", Duration: (o) => o.duration_min ?? Infinity,
    };
    return [...list].sort((a, b) => (key[sort](a) < key[sort](b) ? -1 : key[sort](a) > key[sort](b) ? 1 : 0));
  }, [res.offers, maxPrice, partners, refundable, maxStops, sort, mode]);

  const offerPartners = [...new Map(res.offers.map((o) => [o.partner.id, o.partner])).values()];
  const pickedOffer = shown.find((o) => o.id === pickedId) ?? shown[0]; // defaults to the top result
  const picked = pickedOffer?.id;

  const list = (
    <section aria-label="Results" className="space-y-3">
      <SectionLabel>{shown.length} of {res.offers.length} offers</SectionLabel>
      {shown.map((o) => <OfferCard key={o.id} offer={o} picked={o.id === picked} onPick={() => setPicked(o.id)} />)}
      {!shown.length && <p className="hud-label text-label-3">No offers match. Loosen the filters or change the search.</p>}
    </section>
  );
  return (
    <div className="space-y-4">
      <FilterBar>
        <SortGroup options={sorts.filter((s) => s !== "Duration" || mode === "flights")} value={sort} onChange={setSort} />
        <ChipGroup label="Partner" values={offerPartners.map((p) => p.name)} picked={offerPartners.filter((p) => partners.includes(p.id)).map((p) => p.name)}
          onChange={(names) => setPartners(offerPartners.filter((p) => names.includes(p.name)).map((p) => p.id))} />
        {mode === "flights" && <OptionGroup label="Stops" options={[["Any", 2], ["≤1", 1], ["Nonstop", 0]] as const} value={maxStops} onChange={setMaxStops} />}
        <Toggle label="Refundable only" on={refundable} onChange={setRefundable} />
        <RangeFilter label="Max price" value={maxPrice} max={ceiling} display={money(maxPrice, res.offers[0]?.currency)} onChange={setMaxPrice} />
      </FilterBar>
      {mode === "flights" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.4fr]">
          <aside className="lg:sticky lg:top-56 lg:self-start">{pickedOffer?.route && <FlightPreview offer={pickedOffer} />}</aside>
          {list}
        </div>
      ) : list}
    </div>
  );
}

function OfferCard({ offer: o, picked, onPick }: { offer: Offer; picked: boolean; onPick: () => void }) {
  const { book, busy, error } = useBook(o);

  return (
    <article className={`glass grid grid-cols-[1fr_auto] gap-3 p-4 ${picked ? "live" : ""}`}>
      <button onClick={onPick} aria-pressed={picked} className="min-w-0 space-y-1.5 text-left">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold">{o.title}</p>
          <span className="hud-label border border-line px-1.5 py-0.5 text-label-2">{o.partner.name}</span>
          {o.partner.mock && <SandboxBadge />}
        </div>
        {o.subtitle && <p className="text-sm text-label-2">{o.subtitle}</p>}
        <p className="num text-sm">
          {when(o.start)}{o.end && <> <ArrowRight size={11} className="inline" aria-hidden /> {when(o.end)}</>}
          {o.duration_min != null && <span className="text-label-2"> · {minutes(o.duration_min)}</span>}
          {o.stops != null && o.mode === "flights" && <span className="text-label-2"> · {o.stops ? `${o.stops} stop${o.stops > 1 ? "s" : ""}` : "Nonstop"}</span>}
        </p>
        {o.place && <p className="text-sm text-label-2">{o.place}</p>}
        <p className="hud-label flex flex-wrap gap-x-3 text-label-3">
          <span className="text-label-2">{o.availability}</span>
          {o.refundable != null && <span className={o.refundable ? "text-on-time" : ""}>{o.refundable ? "Refundable" : "Non-refundable"}</span>}
          {Object.entries(o.details ?? {}).map(([k, v]) => <span key={k}>{k} {v}</span>)}
        </p>
      </button>
      <div className="flex flex-col items-end justify-between gap-2">
        <p className="num text-2xl font-medium">{money(o.price, o.currency)}</p>
        <button onClick={book} disabled={busy}
          className="hud-label inline-flex items-center gap-1.5 bg-live px-3 py-2 font-bold text-black disabled:opacity-60">
          {busy && <Loader2 size={12} className="animate-spin" aria-hidden />} {o.checkout === "deep_link" ? `Book at ${o.partner.name}` : "Book"}
        </button>
        {error && <p className="hud-label max-w-48 text-right text-critical">{error}</p>}
      </div>
    </article>
  );
}
