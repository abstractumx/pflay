"use client";

import { useMemo, useState } from "react";
import { CarFront, Clock, Loader2, MapPin, Navigation } from "lucide-react";
import { SectionLabel } from "@/components/ui";
import { SandboxBadge } from "@/components/BookingStatus";
import { minutes, money, when, type Offer, type SearchResponse } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { ChipGroup, FilterBar, SortGroup, Toggle } from "./Filters";
import { useBook } from "./useBook";

export type CarMode = "rent" | "ride";

// Cars splits before anything is searched: rental cars and rides never share a list.
export function CarChooser({ onPick }: { onPick: (m: CarMode) => void }) {
  const choices: [CarMode, string, string, typeof CarFront][] = [
    ["rent", "Rent a car", "SIXT and other rental companies · pickup and return, insurance, mileage and deposit compared", CarFront],
    ["ride", "Ride now", "Uber, Lyft and other ride services · price, pickup time and trip time compared", Navigation],
  ];
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {choices.map(([m, title, text, Icon]) => (
        <button key={m} onClick={() => { haptic("selection"); onPick(m); }}
          className="glass flex items-start gap-3 p-4 text-left transition-colors hover:bg-white/[0.04]">
          <Icon size={18} className="mt-0.5 shrink-0 text-live" aria-hidden />
          <span>
            <span className="font-display block text-lg font-semibold uppercase tracking-[0.08em]">{title}</span>
            <span className="text-sm text-label-2">{text}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

export function CarModeSwitch({ value, onChange }: { value: CarMode; onChange: (m: CarMode) => void }) {
  return (
    <div role="radiogroup" aria-label="Car type" className="inline-flex border border-line p-0.5">
      {([["rent", "Rent a car"], ["ride", "Ride now"]] as const).map(([m, l]) => (
        <button key={m} role="radio" aria-checked={value === m} onClick={() => { haptic("selection"); onChange(m); }}
          className={`hud-label px-3 py-1.5 ${value === m ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>{l}</button>
      ))}
    </div>
  );
}



const uniq = (xs: (string | null | undefined)[]) => [...new Set(xs.filter(Boolean) as string[])];
const byKey = <T,>(key: (o: T) => number | string) => (a: T, b: T) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
const levels = ["Standard", "XL", "Premium"];

// Ride now: one comparison table across ride services for the same pickup, drop-off and time.
const rideSorts = ["Price", "Fastest pickup", "Provider"] as const;
export function RideResults({ res }: { res: SearchResponse }) {
  const [level, setLevel] = useState<string[]>([]);
  const [providers, setProviders] = useState<string[]>([]);
  const [sort, setSort] = useState<(typeof rideSorts)[number]>("Price");
  const shown = useMemo(() => res.offers
    .filter((o) => (!level.length || level.includes(o.service_level ?? "")) && (!providers.length || providers.includes(o.provider ?? "")))
    .sort(byKey<Offer>(sort === "Price" ? (o) => o.price ?? Infinity : sort === "Fastest pickup" ? (o) => o.eta_min ?? Infinity : (o) => `${o.provider} ${levels.indexOf(o.service_level ?? "")}`)),
  [res.offers, level, providers, sort]);
  const first = res.offers[0];

  return (
    <div className="space-y-4">
      <FilterBar>
        <SortGroup options={rideSorts} value={sort} onChange={setSort} />
        <ChipGroup label="Service level" values={levels.filter((l) => res.offers.some((o) => o.service_level === l))} picked={level} onChange={setLevel} />
        <ChipGroup label="Provider" values={uniq(res.offers.map((o) => o.provider))} picked={providers} onChange={setProviders} />
      </FilterBar>
      <div className="space-y-0.5">
        <p className="hud-label text-label-3">Same trip for every provider</p>
        <p className="text-sm"><MapPin size={12} className="inline text-live" aria-hidden /> {first?.origin} → {first?.destination}</p>
        <p className="num text-xs text-label-2">Pickup {when(first?.start)} · about {minutes(first?.duration_min)} · {first?.details?.Distance}</p>
      </div>

      <div className="overflow-x-auto border border-line">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="hud-label border-b border-line text-label-3">
            <tr>{["Provider", "Service", "Estimated price", "Pickup", "Trip", ""].map((h) => <th key={h} className="px-3 py-2 font-normal">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-separator">
            {shown.map((o) => <RideRow key={o.id} o={o} />)}
          </tbody>
        </table>
        {!shown.length && <p className="hud-label px-3 py-4 text-label-3">No ride matches these filters.</p>}
      </div>
      <p className="hud-label text-label-3">
        Estimates from each provider. You request and pay in the provider&apos;s app; Aether does not dispatch the car. Ride links fill pickup and drop-off; pick &ldquo;schedule&rdquo; there for a later time.
      </p>
    </div>
  );
}

function RideRow({ o }: { o: Offer }) {
  const { book, busy, error } = useBook(o);
  return (
    <tr className="align-middle">
      <td className="px-3 py-2.5">
        <span className="flex items-center gap-1.5 font-semibold">{o.provider}{o.partner.mock && <SandboxBadge />}</span>
      </td>
      <td className="px-3 py-2.5">{o.title}<span className="hud-label block text-label-3">{o.service_level} · {o.details?.Seats} seats</span></td>
      <td className="num px-3 py-2.5 text-lg">{money(o.price, o.currency)}{o.price_max ? `–${money(o.price_max, o.currency).replace(/^[^\d]+/, "")}` : ""}</td>
      <td className="num px-3 py-2.5"><Clock size={12} className="inline text-label-3" aria-hidden /> {o.eta_min != null ? `${o.eta_min} min` : "—"}</td>
      <td className="num px-3 py-2.5">{minutes(o.duration_min)}</td>
      <td className="px-3 py-2.5 text-right">
        <button onClick={book} disabled={busy} className="hud-label inline-flex items-center gap-1.5 whitespace-nowrap bg-live px-3 py-1.5 font-bold text-black disabled:opacity-60">
          {busy && <Loader2 size={12} className="animate-spin" aria-hidden />} Open {o.provider}
        </button>
        {error && <span className="hud-label block text-critical">{error}</span>}
      </td>
    </tr>
  );
}

// Rent a car: rental companies for the same pickup, dates and return.
const rentSorts = ["Price", "Provider"] as const;
export function RentResults({ res }: { res: SearchResponse }) {
  const [classes, setClasses] = useState<string[]>([]);
  const [providers, setProviders] = useState<string[]>([]);
  const [fullCover, setFullCover] = useState(false);
  const [unlimited, setUnlimited] = useState(false);
  const [sort, setSort] = useState<(typeof rentSorts)[number]>("Price");
  const shown = useMemo(() => res.offers
    .filter((o) => (!classes.length || classes.includes(o.service_level ?? "")) && (!providers.length || providers.includes(o.provider ?? "")) &&
      (!fullCover || /no excess/i.test(o.inclusions?.insurance ?? "")) && (!unlimited || o.inclusions?.mileage === "Unlimited"))
    .sort(byKey<Offer>(sort === "Price" ? (o) => o.price ?? Infinity : (o) => `${o.provider} ${String(o.price ?? 0).padStart(9, "0")}`)),
  [res.offers, classes, providers, fullCover, unlimited, sort]);

  return (
    <div className="space-y-4">
      <FilterBar>
        <SortGroup options={rentSorts} value={sort} onChange={setSort} />
        <ChipGroup label="Vehicle class" values={uniq(res.offers.map((o) => o.service_level))} picked={classes} onChange={setClasses} />
        <ChipGroup label="Provider" values={uniq(res.offers.map((o) => o.provider))} picked={providers} onChange={setProviders} />
        <Toggle label="Full protection only" on={fullCover} onChange={setFullCover} />
        <Toggle label="Unlimited mileage" on={unlimited} onChange={setUnlimited} />
      </FilterBar>
      <section aria-label="Rental offers" className="space-y-3">
        <SectionLabel>{shown.length} of {res.offers.length} rentals</SectionLabel>
        {shown.map((o) => <RentCard key={o.id} o={o} />)}
        {!shown.length && <p className="hud-label text-label-3">No rental matches these filters.</p>}
        <p className="hud-label text-label-3">Booking, payment and the deposit stay with the rental company. Aether earns a referral fee from it.</p>
      </section>
    </div>
  );
}

function RentCard({ o }: { o: Offer }) {
  const { book, busy, error } = useBook(o);
  const days = Number(o.details?.Days ?? 1);
  return (
    <article className="glass grid grid-cols-[1fr_auto] gap-3 p-4">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-display text-lg font-semibold uppercase tracking-[0.08em]">{o.provider}</p>
          <span className="hud-label border border-line px-1.5 py-0.5 text-label-2">{o.service_level}</span>
          {o.partner.mock && <SandboxBadge />}
        </div>
        <p className="font-semibold">{o.title}</p>
        <p className="num text-sm">{when(o.start)} → {when(o.end)} <span className="text-label-2">· {days} day{days > 1 ? "s" : ""}</span></p>
        <p className="text-sm text-label-2"><MapPin size={12} className="inline" aria-hidden /> {o.place}{o.destination && o.destination !== o.origin ? ` · return ${o.destination}` : ""}</p>
        <dl className="grid grid-cols-1 gap-px bg-separator text-sm sm:grid-cols-3">
          {[["Insurance", o.inclusions?.insurance], ["Mileage", o.inclusions?.mileage], ["Deposit", o.inclusions?.deposit]].map(([k, v]) => (
            <div key={k} className="bg-black px-2 py-1.5"><dt className="hud-label text-label-3">{k}</dt><dd>{v ?? "—"}</dd></div>
          ))}
        </dl>
        <p className="hud-label flex flex-wrap gap-x-3 text-label-3">
          <span className="text-label-2">{o.availability}</span>
          {o.refundable != null && <span className={o.refundable ? "text-on-time" : ""}>{o.refundable ? "Free cancellation" : "Non-refundable"}</span>}
          {Object.entries(o.details ?? {}).filter(([k]) => k !== "Days" && k !== "Return").map(([k, v]) => <span key={k}>{k} {v}</span>)}
        </p>
      </div>
      <div className="flex flex-col items-end justify-between gap-2">
        <div className="text-right">
          <p className="num text-2xl font-medium">{money(o.price, o.currency)}</p>
          {o.price != null && <p className="num text-xs text-label-3">{money(o.price / days, o.currency)} / day · total</p>}
        </div>
        <button onClick={book} disabled={busy} className="hud-label inline-flex items-center gap-1.5 whitespace-nowrap bg-live px-3 py-2 font-bold text-black disabled:opacity-60">
          {busy && <Loader2 size={12} className="animate-spin" aria-hidden />} Book at {o.provider}
        </button>
        {error && <p className="hud-label max-w-48 text-right text-critical">{error}</p>}
      </div>
    </article>
  );
}
