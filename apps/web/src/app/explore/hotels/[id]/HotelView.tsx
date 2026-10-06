"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Clock, ExternalLink, Loader2, MapPin } from "lucide-react";
import { SandboxBadge } from "@/components/BookingStatus";
import { Card, SectionLabel } from "@/components/ui";
import { api, ApiError, hotelQueryFrom, money, when, type HotelPage, type RoomGroup, type RoomOffer } from "@/lib/api";
import { appleMaps } from "@/lib/schedule";
import { Review, Stars } from "../HotelSearch";
import { useBook } from "../../useBook";

const kindLabel = { hotel_chain: "Hotel chain", booking_site: "Booking site", bed_bank: "Bed bank" } as const;

// One hotel, scannable on a phone: photos, price and dates, rooms (partners side by side), then details.
export default function HotelView({ id }: { id: string }) {
  const params = useSearchParams();
  const key = params.toString();
  const [page, setPage] = useState<{ key: string; data: HotelPage } | null>(null);
  const [error, setError] = useState<{ key: string; text: string } | null>(null);

  useEffect(() => {
    const q = hotelQueryFrom(new URLSearchParams(key));
    if (!q) return;
    let live = true;
    api.hotel(id, q)
      .then((data) => live && setPage({ key, data }))
      .catch((e) => live && setError({ key, text: e instanceof ApiError ? e.message : String(e) }));
    return () => { live = false; };
  }, [id, key]);

  if (!hotelQueryFrom(params)) return <p className="hud-label text-critical">This link has no stay. <Link href="/explore?mode=hotels" className="text-live">Search hotels</Link></p>;
  if (error?.key === key) {
    return (
      <p role="alert" className="hud-label border border-critical/50 px-3 py-2 text-critical">
        {error.text} <Link href="/explore?mode=hotels" className="text-live">Back to hotels</Link>
      </p>
    );
  }
  const data = page?.key === key ? page.data : null;
  if (!data) return <p className="hud-label flex items-center gap-2 text-label-2"><Loader2 size={13} className="animate-spin" aria-hidden /> Asking every partner for rooms…</p>;

  const { hotel: h, query: q, nights, rooms } = data;
  return (
    <div className="max-w-5xl space-y-6">
      <Gallery photos={h.photos} name={h.name} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-2">
          <h2 className="font-display text-2xl font-semibold uppercase tracking-wide">{h.name}</h2>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1"><Stars n={h.stars} /><Review h={h} />
            {h.review_source && <span className="hud-label text-label-3">via {h.review_source}</span>}</p>
          <p className="text-sm text-label-2">{h.address} · <span className="num">{h.distance_km.toFixed(1)} km</span> from {q.place}</p>
        </div>
        <Card live className="space-y-2">
          <p className="hud-label text-label-3">Best price · {h.best.partner_name}</p>
          <p className="num text-3xl font-medium">{money(h.best.total, h.best.currency)}</p>
          <p className="hud-label text-label-2">
            <span className="num">{when(q.check_in)} → {when(q.check_out)}</span> · {nights} night{nights > 1 ? "s" : ""} · {q.guests} guest{(q.guests ?? 2) > 1 ? "s" : ""}, {q.rooms} room{(q.rooms ?? 1) > 1 ? "s" : ""}
          </p>
          <Link href="/explore?mode=hotels" className="hud-label inline-block text-live">Change dates or guests</Link>
        </Card>
      </div>

      <section className="space-y-3" aria-label="Rooms">
        <SectionLabel>Rooms for your dates · {rooms.reduce((n, g) => n + g.offers.length, 0)} offers from {h.partners.length} partner{h.partners.length > 1 ? "s" : ""}</SectionLabel>
        {rooms.map((g) => <Room key={g.room_type} group={g} nights={nights} />)}
        <p className="hud-label text-label-3">You book and pay at the partner you choose; its checkout opens with this hotel, room, dates and guests filled in. Aether never takes your card.</p>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2" aria-label="Details">
        <Card className="space-y-3">
          <SectionLabel>About</SectionLabel>
          {h.description ? <p className="text-sm text-label-2">{h.description}</p> : <p className="hud-label text-label-3">No description from the partners.</p>}
          {h.description_source && <p className="hud-label text-label-3">Description: {h.description_source}</p>}
          <dl className="grid grid-cols-2 gap-px bg-separator">
            {[["Check-in", h.check_in_time ? `From ${h.check_in_time}` : "—"], ["Check-out", h.check_out_time ? `By ${h.check_out_time}` : "—"]].map(([k, v]) => (
              <div key={k} className="bg-black px-3 py-2"><dt className="hud-label flex items-center gap-1 text-label-3"><Clock size={10} aria-hidden />{k}</dt><dd className="num text-sm">{v}</dd></div>
            ))}
          </dl>
          {h.cancellation_summary && <div><p className="hud-label text-label-3">Cancellation</p><p className="text-sm text-label-2">{h.cancellation_summary}</p></div>}
        </Card>
        <Location data={data} />
        {h.amenities.length > 0 && (
          <Card className="space-y-2">
            <SectionLabel>Amenities</SectionLabel>
            <ul className="flex flex-wrap gap-1.5">{h.amenities.map((a) => <li key={a} className="hud-label border border-line px-2 py-1 text-label-2">{a}</li>)}</ul>
          </Card>
        )}
        {h.house_rules.length > 0 && (
          <Card className="space-y-2">
            <SectionLabel>House rules</SectionLabel>
            <ul className="list-inside list-disc space-y-1 text-sm text-label-2">{h.house_rules.map((r) => <li key={r}>{r}</li>)}</ul>
          </Card>
        )}
        <Card className="space-y-2 lg:col-span-2">
          <SectionLabel>Sources</SectionLabel>
          <ul className="space-y-1 text-sm">
            {h.sources.map((s) => (
              <li key={s.partner_id} className="flex flex-wrap items-center gap-2">
                <span className="text-label">{s.partner_name}</span><span className="hud-label text-label-3">{kindLabel[s.kind]}</span>
                <span className="text-label-2">lists it as “{s.listed_as}”</span>
              </li>
            ))}
          </ul>
        </Card>
      </section>
    </div>
  );
}

function Gallery({ photos, name }: { photos: HotelPage["hotel"]["photos"]; name: string }) {
  if (!photos.length) return <div className="hud-label grid h-40 place-items-center border border-line text-label-3">No photos from the partners</div>;
  return (
    <ul className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" aria-label={`${name} photos`}>
      {photos.map((p, i) => (
        <li key={p.url} className="relative aspect-[4/3] w-[78%] shrink-0 snap-start overflow-hidden bg-inset sm:w-72">
          {/* eslint-disable-next-line @next/next/no-img-element -- partner photos: hotlinked where allowed, our hosted copy otherwise */}
          <img src={p.url} alt={p.caption ?? `${name} photo ${i + 1}`} loading={i < 2 ? "eager" : "lazy"} className="size-full object-cover" />
          <p className="absolute inset-x-0 bottom-0 flex justify-between gap-2 bg-black/70 px-2 py-1 text-[10px] text-label-2">
            <span>{p.caption}</span><span className="truncate">{p.credit}</span>
          </p>
        </li>
      ))}
    </ul>
  );
}

function Room({ group: g, nights }: { group: RoomGroup; nights: number }) {
  const partners = new Set(g.offers.map((o) => o.partner_id)).size;
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="font-semibold">{g.name}</p>
          <p className="hud-label text-label-3">{g.bed_type} · sleeps {g.max_occupancy}{partners > 1 ? ` · ${partners} partners, compare side by side` : ""}</p>
        </div>
        <p className="hud-label text-label-2">From <span className="num text-base text-label">{money(g.from_total, g.offers[0]?.currency)}</span></p>
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2">
        {g.offers.map((o) => <OfferCard key={o.offer_id} o={o} nights={nights} cheapest={o === g.offers[0]} />)}
      </ul>
    </Card>
  );
}

function OfferCard({ o, nights, cheapest }: { o: RoomOffer; nights: number; cheapest: boolean }) {
  const { book, busy, error } = useBook({ id: o.offer_id, checkout: "hosted" });
  return (
    <li className={`flex flex-col gap-2 border p-3 ${cheapest ? "border-live/50" : "border-line"}`}>
      <p className="flex flex-wrap items-center gap-1.5">
        <span className="text-sm font-semibold">{o.partner_name}</span>
        {o.mock && <SandboxBadge />}
      </p>
      <p className="hud-label text-label-3" title="Room name as this partner lists it">{o.room_name}</p>
      <p className="hud-label flex flex-wrap gap-x-2 text-label-2">
        <span>{o.meal_plan}</span>
        <span className={o.refundable ? "text-on-time" : ""}>{o.refundable ? "Refundable" : "Non-refundable"}</span>
      </p>
      <p className="text-xs text-label-2">{o.cancellation}</p>
      <div className="mt-auto">
        <p className="num text-xl font-medium">{money(o.total, o.currency)}</p>
        <p className="hud-label text-label-3">
          {money(o.price_per_night, o.currency)}/night · {nights} night{nights > 1 ? "s" : ""}{o.rooms > 1 ? ` · ${o.rooms} rooms` : ""}
        </p>
        <p className="hud-label text-label-3">
          {o.taxes_included != null ? `Incl. ${money(o.taxes_included, o.currency)} taxes` : "Taxes: not itemized by partner"}
          {o.fees_at_property != null && <span className="block text-watch">+ {money(o.fees_at_property, o.currency)} due at property</span>}
        </p>
        {o.available != null && o.available <= 3 && <p className="hud-label text-watch">{o.available} left at {o.partner_name}</p>}
      </div>
      <button onClick={book} disabled={busy}
        className="hud-label inline-flex items-center justify-center gap-1.5 bg-live px-3 py-2 font-bold text-black disabled:opacity-60">
        {busy && <Loader2 size={12} className="animate-spin" aria-hidden />} Book at {o.partner_name}
      </button>
      {error && <p className="hud-label text-critical">{error}</p>}
    </li>
  );
}

// Map pin: the hotel relative to the searched point, to scale, plus walking directions in Apple Maps.
function Location({ data }: { data: HotelPage }) {
  const { hotel: h, query: q } = data;
  const S = 160, c = S / 2;
  const span = Math.max(1, h.distance_km * 1.4); // km from centre to edge
  const dx = (h.lon - q.lon) * 111.32 * Math.cos((q.lat * Math.PI) / 180);
  const dy = (h.lat - q.lat) * 110.57;
  const px = Math.round(c + (dx / span) * (c - 12)), py = Math.round(c - (dy / span) * (c - 12));
  return (
    <Card className="space-y-3">
      <SectionLabel>Location</SectionLabel>
      <div className="flex items-center gap-4">
        <svg viewBox={`0 0 ${S} ${S}`} className="w-32 shrink-0" role="img" aria-label={`${h.name}, ${h.distance_km.toFixed(1)} km from ${q.place}`}>
          <circle cx={c} cy={c} r={c - 2} fill="var(--inset)" stroke="var(--line)" />
          <circle cx={c} cy={c} r={Math.round((c - 12) / span)} fill="none" stroke="var(--separator)" strokeDasharray="2 3" />
          <line x1={c} y1={4} x2={c} y2={S - 4} stroke="var(--separator)" /><line x1={4} y1={c} x2={S - 4} y2={c} stroke="var(--separator)" />
          <text x={c} y={14} textAnchor="middle" fill="var(--label-2)" fontSize="8" fontFamily="var(--font-mono)">N</text>
          <rect x={c - 3} y={c - 3} width={6} height={6} fill="none" stroke="var(--label-2)" />
          <line x1={c} y1={c} x2={px} y2={py} stroke="var(--live)" strokeDasharray="3 2" />
          <circle cx={px} cy={py} r={4} fill="var(--live)" />
        </svg>
        <div className="min-w-0 space-y-1 text-sm">
          <p className="flex items-start gap-1.5"><MapPin size={14} className="mt-0.5 shrink-0 text-live" aria-hidden />{h.address}</p>
          <p className="hud-label text-label-3"><span className="num text-label-2">{h.distance_km.toFixed(1)} km</span> from {q.place} (square) · dashed ring = 1 km</p>
          <p className="num text-xs text-label-3">{h.lat.toFixed(5)}, {h.lon.toFixed(5)}</p>
          {h.phone && <p className="num text-xs text-label-2">{h.phone}</p>}
          <a href={appleMaps(`${h.lat},${h.lon}`, "walk", `${q.lat},${q.lon}`)} target="_blank" rel="noreferrer"
            className="hud-label inline-flex items-center gap-1.5 border border-line px-2 py-1 text-label hover:bg-white/[0.04]">
            Open in Maps <ExternalLink size={11} aria-hidden />
          </a>
        </div>
      </div>
    </Card>
  );
}
