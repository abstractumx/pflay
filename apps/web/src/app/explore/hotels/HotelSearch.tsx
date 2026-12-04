"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Loader2, MapPin, Radar, Star } from "lucide-react";
import Combobox from "@/components/Combobox";
import { SandboxBadge } from "@/components/BookingStatus";
import { SectionLabel } from "@/components/ui";
import { api, ApiError, hotelParams, money, type HotelCard, type HotelQuery, type HotelSearch } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { futureDate } from "@/lib/searchDates";
import { ChipGroup, FilterBar, SortGroup, Toggle } from "../Filters";
import type { Place } from "@/lib/places";

// Hotels in Explore: one search over every connected hotel partner (booking sites, chains, bed banks).
// The backend merges the same property sold by several partners into one card. Spec: product doc §5.2–5.3.

const DEFAULT: HotelQuery = { place: "New York City", lat: 40.7143, lon: -74.006, check_in: "2026-10-21", check_out: "2026-10-23", guests: 2, rooms: 1 };

// Kept across client navigation, so coming back from a hotel page shows the same results.
let last: { query: HotelQuery; res: HotelSearch | null } = { query: DEFAULT, res: null };

export function useHotelSearch() {
  const [query, setQuery] = useState<HotelQuery>(last.query);
  const [res, setRes] = useState<HotelSearch | null>(last.res);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (given: HotelQuery = query) => {
    // Past dates (the sample trip's, once it is over) slide forward; the form shows what was searched.
    const q = { ...given, check_in: futureDate(given.check_in), check_out: futureDate(given.check_out) };
    setQuery(q);
    haptic("light");
    setLoading(true);
    setError(null);
    try {
      const out = await api.hotels(q);
      last = { query: q, res: out };
      setRes(out);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };
  const update = (patch: Partial<HotelQuery>) => setQuery((q) => {
    const next = { ...q, ...patch };
    last = { ...last, query: next };
    return next;
  });
  return { query, res, loading, error, run, update };
}
export type HotelSearchState = ReturnType<typeof useHotelSearch>;

const searchPlaces = (q: string) => fetch(`/api/places?q=${encodeURIComponent(q)}`).then((r) => (r.ok ? (r.json() as Promise<Place[]>) : []));
const clamp = (v: string, lo: number, hi: number) => Math.max(lo, Math.min(hi, Number(v) || lo));

export function HotelForm({ h }: { h: HotelSearchState }) {
  const { query: q, update, run, loading } = h;
  // First scan when the tab opens with nothing to show.
  useEffect(() => {
    if (h.res || loading) return;
    const t = setTimeout(() => run(), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const field = "num border border-line bg-black px-2 py-1.5 text-sm outline-none [color-scheme:dark] focus:border-live";
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(); }} className="flex flex-wrap items-end gap-2">
      <Combobox<Place>
        label="City or area"
        display={q.place}
        placeholder="Milan, Brera, Shibuya…"
        search={searchPlaces}
        optionKey={(p) => `${p.label}-${p.at.join(",")}`}
        onPick={(p) => update({ place: p.label, lon: p.at[0], lat: p.at[1] })}
        renderOption={(p) => (
          <>
            <MapPin size={12} className="shrink-0 self-center text-live" aria-hidden />
            <span className="min-w-0 flex-1 truncate">{p.name}{p.city && <span className="text-label-2">, {p.city}</span>}</span>
            <span className="hud-label shrink-0 text-label-3">{p.city ? "Area" : "City"} · {p.country}</span>
          </>
        )}
      />
      <label className="flex w-36 flex-col gap-1"><span className="hud-label text-label-3">Check-in</span>
        <input type="date" required value={q.check_in} onChange={(e) => update({ check_in: e.target.value })} className={field} /></label>
      <label className="flex w-36 flex-col gap-1"><span className="hud-label text-label-3">Check-out</span>
        <input type="date" required min={q.check_in} value={q.check_out} onChange={(e) => update({ check_out: e.target.value })} className={field} /></label>
      <label className="flex w-16 flex-col gap-1"><span className="hud-label text-label-3">Guests</span>
        <input type="number" min={1} max={16} value={q.guests ?? 2} onChange={(e) => update({ guests: clamp(e.target.value, 1, 16) })} className={field} /></label>
      <label className="flex w-16 flex-col gap-1"><span className="hud-label text-label-3">Rooms</span>
        <input type="number" min={1} max={Math.min(8, q.guests ?? 2)} value={q.rooms ?? 1} onChange={(e) => update({ rooms: clamp(e.target.value, 1, Math.min(8, q.guests ?? 2)) })} className={field} /></label>
      <button type="submit" disabled={loading || q.check_out <= q.check_in}
        className="hud-label inline-flex h-[34px] items-center gap-2 bg-live px-4 font-bold text-black disabled:opacity-60">
        {loading ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Radar size={14} aria-hidden />} Scan
      </button>
    </form>
  );
}

export function HotelPartnerStrip({ res }: { res: HotelSearch }) {
  return (
    <p className="hud-label flex flex-wrap items-center gap-x-4 gap-y-1 text-label-3">
      {res.partners.map((p) => (
        <span key={p.id} className="inline-flex items-center gap-1.5" title={p.error ?? undefined}>
          <span className={`size-1.5 ${p.status === "ok" ? "bg-on-time" : "bg-critical"}`} aria-hidden />
          <span className="text-label-2">{p.name}</span> {p.status === "ok" ? `${p.count} rooms · ${(p.latency_ms / 1000).toFixed(1)} s` : p.status}
          {p.mock && <SandboxBadge />}
        </span>
      ))}
      {res.cached && <span>cached</span>}
    </p>
  );
}

const sorts = ["Best price", "Rating", "Distance", "Partner"] as const;
type Sort = (typeof sorts)[number];

export function HotelResults({ h }: { h: HotelSearchState }) {
  const { res, error, loading } = h;
  const [sort, setSort] = useState<Sort>("Best price");
  const [partner, setPartner] = useState<string | null>(null);
  const [refundable, setRefundable] = useState(false);

  const shown = useMemo(() => {
    if (!res) return [];
    const list = res.hotels.filter((x) => (!partner || x.partners.some((p) => p.id === partner)) && (!refundable || x.free_cancellation_from != null));
    const price = (x: HotelCard) => (partner ? x.partners.find((p) => p.id === partner)!.from_total : x.best.total);
    const by: Record<Sort, (a: HotelCard, b: HotelCard) => number> = {
      "Best price": (a, b) => price(a) - price(b),
      Rating: (a, b) => (b.review_score ?? -1) - (a.review_score ?? -1) || (b.stars ?? 0) - (a.stars ?? 0),
      Distance: (a, b) => a.distance_km - b.distance_km,
      Partner: (a, b) => a.best.partner_name.localeCompare(b.best.partner_name) || a.best.total - b.best.total,
    };
    return [...list].sort(by[sort]);
  }, [res, sort, partner, refundable]);

  if (error) return <p role="alert" className="hud-label border border-critical/50 bg-critical/5 px-3 py-2 text-critical">{error}</p>;
  if (!res) return <p className="hud-label text-label-3">{loading ? "Scanning hotel partners…" : ""}</p>;
  const partners = res.partners.filter((p) => p.status === "ok" && p.count);
  const place = res.query.place;

  return (
    <div className="space-y-4">
      <FilterBar>
        <SortGroup options={sorts} value={sort} onChange={setSort} />
        <ChipGroup label="Partner" single values={partners.map((p) => p.name)} picked={partners.filter((p) => p.id === partner).map((p) => p.name)}
          onChange={(names) => setPartner(partners.find((p) => names.includes(p.name))?.id ?? null)} />
        <Toggle label="Free cancellation" on={refundable} onChange={setRefundable} />
      </FilterBar>
      <SectionLabel>{shown.length} hotels · {res.nights} night{res.nights > 1 ? "s" : ""} · {res.query.guests} guest{(res.query.guests ?? 2) > 1 ? "s" : ""}, {res.query.rooms} room{(res.query.rooms ?? 1) > 1 ? "s" : ""}</SectionLabel>
      <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {shown.map((x) => <HotelRow key={x.id} hotel={x} query={res.query} place={place} nights={res.nights} partner={partner} />)}
      </ul>
      {!shown.length && <p className="hud-label text-label-3">No hotels match. Clear a filter or change the search.</p>}
      <p className="hud-label text-label-3">
        Places from <a href="https://www.geonames.org/" target="_blank" rel="noreferrer" className="underline">GeoNames</a> (CC BY 4.0). You book and pay at the partner you choose.
      </p>
    </div>
  );
}

export function Stars({ n }: { n: number | null | undefined }) {
  if (!n) return null;
  return (
    <span className="inline-flex items-center gap-px text-watch" aria-label={`${n} stars`}>
      {Array.from({ length: Math.round(n) }, (_, i) => <Star key={i} size={10} fill="currentColor" aria-hidden />)}
    </span>
  );
}

export function Review({ h }: { h: Pick<HotelCard, "review_score" | "review_count" | "review_source"> }) {
  if (h.review_score == null) return <span className="hud-label text-label-3">No reviews</span>;
  return (
    <span className="hud-label inline-flex items-center gap-1.5 text-label-2" title={`Guest reviews from ${h.review_source}`}>
      <span className="num border border-live/50 px-1 py-px text-live">{h.review_score.toFixed(1)}</span>
      {h.review_count?.toLocaleString("en")} reviews
    </span>
  );
}

function HotelRow({ hotel: x, query, place, nights, partner }: { hotel: HotelCard; query: HotelQuery; place: string; nights: number; partner: string | null }) {
  const href = `/explore/hotels/${encodeURIComponent(x.id)}?${hotelParams(query)}`;
  const shownPartner = partner ? x.partners.find((p) => p.id === partner)! : null;
  const total = shownPartner?.from_total ?? x.best.total;
  const currency = shownPartner?.currency ?? x.best.currency;
  return (
    <li>
      <Link href={href} className="glass grid grid-cols-[96px_1fr] gap-3 p-3 hover:bg-white/[0.03] sm:grid-cols-[132px_1fr]">
        <div className="relative aspect-[4/3] overflow-hidden bg-inset">
          {x.photo && (
            // eslint-disable-next-line @next/next/no-img-element -- partner photo URLs, sized by the partner
            <img src={x.photo.url} alt={x.photo.caption ?? x.name} loading="lazy" className="size-full object-cover" />
          )}
          {x.photo && <span className="absolute inset-x-0 bottom-0 truncate bg-black/70 px-1 text-[9px] text-label-2">{x.photo.credit}</span>}
        </div>
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1 font-semibold leading-tight">{x.name}</p>
            <ChevronRight size={14} className="mt-0.5 shrink-0 text-label-3" aria-hidden />
          </div>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1"><Stars n={x.stars} /><Review h={x} /></p>
          <p className="hud-label text-label-3"><span className="num text-label-2">{x.distance_km.toFixed(1)} km</span> from {place}</p>
          <div className="flex flex-wrap items-end justify-between gap-2 pt-1">
            <p className="flex flex-wrap gap-1">
              {x.partners.map((p) => (
                <span key={p.id} className={`hud-label border px-1.5 py-0.5 ${p.id === x.best.partner_id ? "border-live/60 text-live" : "border-line text-label-2"}`}>
                  {p.name} <span className="num">{money(p.from_total, p.currency)}</span>
                </span>
              ))}
            </p>
            <p className="text-right">
              <span className="num block text-xl font-medium">{money(total, currency)}</span>
              <span className="hud-label text-label-3">{nights} night{nights > 1 ? "s" : ""} · {money(total / nights, currency)}/night</span>
              {x.free_cancellation_from != null && <span className="hud-label block text-on-time">Free cancellation from {money(x.free_cancellation_from, currency)}</span>}
            </p>
          </div>
        </div>
      </Link>
    </li>
  );
}
