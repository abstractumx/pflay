"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink, FileText, Loader2, MapPin, Package } from "lucide-react";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import { BookingStatus, SandboxBadge } from "@/components/BookingStatus";
import { api, ApiError, money, type ArtVenue, type Booking, type Offer, type SearchResponse } from "@/lib/api";
import { carryOrShip, landedEstimate, rules, type Route } from "@/lib/art";
import { haptic } from "@/lib/haptics";
import { futureDate } from "@/lib/searchDates";
import { appleMaps, places } from "@/lib/schedule";
import { useBookings } from "@/lib/useBookings";
import { ChipGroup, FilterBar, RangeFilter, SortGroup, Toggle } from "@/app/explore/Filters";
import { useBook } from "@/app/explore/useBook";

// Art bought on the trip (Services). PFLAY finds galleries at the destination and hands off to the gallery,
// which takes the payment; PFLAY keeps the record and works out how the piece gets home.
const CITY = "New York";
const tabs = ["Discover", "Bought", "Sell"] as const;
const routeStatus: Record<Route, "onTime" | "watch" | "info"> = { cabin: "onTime", checked: "watch", ship: "info" };

export default function ArtSector() {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Discover");
  return (
    <div className="space-y-6">
      <div role="tablist" className="flex border border-line p-0.5">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => { haptic("selection"); setTab(t); }}
            className={`hud-label flex-1 px-2 py-2 ${tab === t ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>{t}</button>
        ))}
      </div>
      {tab === "Discover" && <Discover />}
      {tab === "Bought" && <Bought />}
      {tab === "Sell" && <Sell />}
    </div>
  );
}

function Discover() {
  const [venues, setVenues] = useState<ArtVenue[] | null>(null);
  const [res, setRes] = useState<SearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      Promise.all([api.artVenues(CITY), api.search({ mode: "art", city: CITY, start_date: futureDate("2026-10-22"), travellers: 1 })])
        .then(([v, r]) => { if (live) { setVenues(v); setRes(r); } })
        .catch((e) => { if (live) setError(e instanceof ApiError ? e.message : String(e)); });
    }, 0);
    return () => { live = false; clearTimeout(t); };
  }, []);

  if (error) return <p role="alert" className="hud-label border border-critical/50 px-3 py-2 text-critical">{error}</p>;
  if (!venues || !res) return <p className="hud-label text-label-3">Finding galleries near your hotel…</p>;
  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <SectionLabel>Near your hotel · {CITY}</SectionLabel>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {venues.map((v) => (
            <Card key={v.id} className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{v.name}</p>
                <span className="hud-label border border-line px-1.5 py-0.5 text-label-2">{v.kind}</span>
                {v.sandbox && <SandboxBadge />}
              </div>
              <p className="text-sm text-label-2">{v.note}</p>
              <p className="hud-label flex flex-wrap items-center gap-x-3 text-label-3">
                <span>{v.hours}</span>
                <a href={appleMaps(v.address, "transit", places.hotel)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-live">
                  <MapPin size={11} aria-hidden /> Apple Maps
                </a>
              </p>
            </Card>
          ))}
        </div>
      </section>
      <Works res={res} />
    </div>
  );
}

const sorts = ["Price", "Size", "Newest"] as const;

function Works({ res }: { res: SearchResponse }) {
  const ceiling = Math.ceil(Math.max(0, ...res.offers.map((o) => o.price ?? 0)));
  const [maxPrice, setMaxPrice] = useState(ceiling);
  const [media, setMedia] = useState<string[]>([]);
  const [galleries, setGalleries] = useState<string[]>([]);
  const [cabinOnly, setCabinOnly] = useState(false);
  const [uniqueOnly, setUniqueOnly] = useState(false);
  const [sort, setSort] = useState<(typeof sorts)[number]>("Price");
  const [open, setOpen] = useState<string | null>(null);

  const shown = useMemo(() => {
    const key = (o: Offer) => (sort === "Price" ? o.price ?? 0 : sort === "Size" ? (o.art?.width_cm ?? 0) * (o.art?.height_cm ?? 0) : -(o.art?.year ?? 0));
    return res.offers
      .filter((o) => o.art && (o.price ?? 0) <= maxPrice && (!media.length || media.includes(o.art.medium)) &&
        (!galleries.length || galleries.includes(o.art.gallery)) && (!uniqueOnly || !o.art.edition) &&
        (!cabinOnly || carryOrShip(o.art).route === "cabin"))
      .sort((a, b) => key(a) - key(b));
  }, [res.offers, maxPrice, media, galleries, cabinOnly, uniqueOnly, sort]);
  const uniq = (xs: string[]) => [...new Set(xs)];

  return (
    <section className="space-y-3">
      <SectionLabel>Works · {shown.length} of {res.offers.length}</SectionLabel>
      <FilterBar>
        <SortGroup options={sorts} value={sort} onChange={setSort} />
        <ChipGroup label="Medium" values={uniq(res.offers.map((o) => o.art?.medium ?? ""))} picked={media} onChange={setMedia} />
        <ChipGroup label="Gallery" values={uniq(res.offers.map((o) => o.art?.gallery ?? ""))} picked={galleries} onChange={setGalleries} />
        <Toggle label="Fits in the cabin" on={cabinOnly} onChange={setCabinOnly} />
        <Toggle label="Unique works" on={uniqueOnly} onChange={setUniqueOnly} />
        <RangeFilter label="Max price" value={maxPrice} max={ceiling} display={money(maxPrice, "USD")} onChange={setMaxPrice} />
      </FilterBar>
      {shown.map((o) => <WorkCard key={o.id} o={o} open={open === o.id} onToggle={() => setOpen(open === o.id ? null : o.id)} />)}
      {!shown.length && <p className="hud-label text-label-3">No work matches these filters.</p>}
      <p className="hud-label text-label-3">{rules.verify}.</p>
    </section>
  );
}

function WorkCard({ o, open, onToggle }: { o: Offer; open: boolean; onToggle: () => void }) {
  const a = o.art!;
  const route = carryOrShip(a);
  return (
    <article className={`glass ${open ? "live" : ""}`}>
      <button onClick={() => { haptic("selection"); onToggle(); }} aria-expanded={open}
        className="grid w-full grid-cols-[1fr_auto] gap-3 p-4 text-left hover:bg-white/[0.03]">
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{a.artist}</span> <span className="italic">{a.title}</span>
            <span className="num text-sm text-label-3">{a.year}</span>
            {o.partner.mock && <SandboxBadge />}
          </p>
          <p className="text-sm text-label-2">{a.medium} · {a.edition ? `edition ${a.edition}` : "unique work"} · {a.gallery}</p>
          <p className="hud-label flex flex-wrap items-center gap-x-3 gap-y-1 text-label-3">
            <span className="num">{a.width_cm}×{a.height_cm}×{a.depth_cm} cm · {a.weight_kg} kg packed</span>
            <StatusPill status={routeStatus[route.route]} text={route.label} />
            {a.certificate && <span>Certificate of authenticity</span>}
          </p>
        </div>
        <div className="text-right">
          <p className="num text-xl">{money(o.price, o.currency)}</p>
          <p className="hud-label text-label-3">{o.availability}</p>
        </div>
      </button>
      {open && <BeforeYouBuy o={o} />}
    </article>
  );
}

// Shown on PFLAY before the hand-off: price at the gallery, PFLAY's fee as its own line, and what getting it home costs.
function BeforeYouBuy({ o }: { o: Offer }) {
  const a = o.art!;
  const best = carryOrShip(a);
  const [route, setRoute] = useState<Route>(best.route);
  const est = landedEstimate(o.price ?? 0, o.currency ?? "USD", a, route);
  const { book, busy, error } = useBook(o);
  const eur = (n: number) => money(n, "EUR");
  const highValue = (o.price ?? 0) * (o.currency === "USD" ? rules.usdToEur : 1) >= 10000;
  return (
    <div className="space-y-4 border-t border-separator p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="hud-label text-label-3">Getting it home</span>
        {best.route !== "ship" && (
          <button aria-pressed={route !== "ship"} onClick={() => setRoute(best.route)}
            className={`hud-label border px-2 py-1 ${route !== "ship" ? "border-live text-live" : "border-line text-label-2"}`}>{best.label}</button>
        )}
        <button aria-pressed={route === "ship"} onClick={() => setRoute("ship")}
          className={`hud-label border px-2 py-1 ${route === "ship" ? "border-live text-live" : "border-line text-label-2"}`}>
          Ship insured{a.ship_days ? ` · ~${a.ship_days} days` : ""}
        </button>
        <span className="hud-label text-label-3">{route === "ship" ? `${a.gallery} ships it insured to your home` : best.why}</span>
      </div>
      <Card className="space-y-1.5">
        <SectionLabel>Before you leave PFLAY</SectionLabel>
        <Line k="Price at the gallery" v={money(o.price, o.currency)} />
        <Line k="PFLAY fee" v={o.fee?.amount != null ? `${money(o.fee.amount, o.fee.currency)}${o.fee.rate != null ? ` (${(o.fee.rate * 100).toFixed(0)} %)` : ""}` : `None quoted by ${a.gallery}`}
          note={o.fee?.note ?? undefined} />
        {est.salesTax > 0 && <Line k={`${rules.salesTax.where} sales tax (you carry it)`} v={money(est.salesTax, o.currency)} />}
        {est.shipping > 0 && <Line k="Insured shipping" v={money(est.shipping, o.currency)} />}
        <Line k="You pay the gallery" v={money(est.total, o.currency)} strong />
        <Line k={`At home: ${rules.home.country} import VAT${est.carried ? ` (over the €${rules.home.allowanceEur} allowance)` : ", collected by the courier"}`}
          v={est.importVatEur > 0 ? `≈ ${eur(est.importVatEur)}` : "None expected"} />
        <p className="hud-label text-label-3">{rules.vatRefund.note}. {rules.exportLicence}</p>
        {highValue && <p className="hud-label text-watch">{rules.aml}</p>}
        <p className="hud-label text-label-3">Payment and any deposit at {a.gallery}; PFLAY never sees card data. {rules.verify}.</p>
      </Card>
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={book} disabled={busy} className="hud-label inline-flex items-center gap-2 bg-live px-4 py-2 font-bold text-black disabled:opacity-60">
          {busy && <Loader2 size={13} className="animate-spin" aria-hidden />} Continue to {a.gallery}
        </button>
        <span className="hud-label text-label-3">You confirm carry or ship on the gallery&apos;s page.</span>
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

const shipLevel: Record<string, "onTime" | "watch" | "critical" | "info"> = { delivered: "onTime", carried: "onTime", shipped: "info", preparing: "info", damaged: "critical", lost: "critical" };

function Bought() {
  const { data, error } = useBookings();
  if (error) return <p role="alert" className="hud-label border border-critical/50 px-3 py-2 text-critical">{error}</p>;
  const art = (data ?? []).filter((b) => b.mode === "art" && b.art);
  if (!data) return <p className="hud-label text-label-3">Loading purchases…</p>;
  if (!art.length) return <p className="text-sm text-label-2">Nothing bought yet. Pieces you buy through Discover appear here with their invoice, certificate and shipping.</p>;
  return (
    <ul className="space-y-3">
      {art.map((b) => <Purchase key={b.id} b={b} />)}
    </ul>
  );
}

function Purchase({ b }: { b: Booking }) {
  const a = b.art!;
  const s = a.shipping;
  const status = s?.status ?? (s?.method === "carry" ? "carried" : "preparing");
  return (
    <li className="glass space-y-2 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1"><span className="font-semibold">{a.artist}</span> <span className="italic">{a.title}</span></p>
        <BookingStatus status={b.status} />
        <StatusPill status={shipLevel[status] ?? "info"} text={s?.method === "carry" ? "You carry it" : status} />
      </div>
      <p className="text-sm text-label-2">{a.medium} · {a.gallery} · {money(b.price, b.currency)}</p>
      {s?.method === "ship" && (
        <p className="hud-label flex flex-wrap items-center gap-x-3 text-label-3">
          <Package size={12} aria-hidden /> {s.carrier} · tracking <span className="num text-label-2">{s.tracking}</span>
          {s.eta && <span>ETA {s.eta}</span>}{s.insured_value != null && <span>insured {money(s.insured_value, b.currency)}</span>}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {a.invoice_url && <a href={a.invoice_url} target="_blank" rel="noreferrer" className="hud-label inline-flex items-center gap-1.5 border border-line px-3 py-1.5 hover:border-live"><FileText size={12} aria-hidden /> Invoice</a>}
        {a.certificate_url && <a href={a.certificate_url} target="_blank" rel="noreferrer" className="hud-label inline-flex items-center gap-1.5 border border-line px-3 py-1.5 hover:border-live"><FileText size={12} aria-hidden /> Certificate</a>}
        <Link href={`/trips/bookings/${b.id}`} className="hud-label inline-flex items-center px-3 py-1.5 text-live">Booking</Link>
      </div>
    </li>
  );
}

// Selling: PFLAY does not host listings or take payment. Travelling artists list with a partner.
function Sell() {
  return (
    <div className="space-y-4">
      <Card className="space-y-2">
        <SectionLabel>Selling your own work while travelling</SectionLabel>
        <p className="text-sm text-label-2">
          PFLAY doesn&apos;t list art or handle payments. Online galleries let artists sell worldwide and take care of payment and shipping; PFLAY keeps the trip record around it (shows, fairs, shipments).
        </p>
        <div className="flex flex-wrap gap-2">
          {[["Saatchi Art", "https://www.saatchiart.com/"], ["Singulart", "https://www.singulart.com/"], ["Artfinder", "https://www.artfinder.com/"]].map(([name, url]) => (
            <a key={name} href={url} target="_blank" rel="noreferrer" className="hud-label inline-flex items-center gap-1.5 border border-line px-3 py-1.5 hover:border-live">
              {name} <ExternalLink size={11} aria-hidden />
            </a>
          ))}
        </div>
        <p className="hud-label text-label-3">Examples, not partners yet. PFLAY earns nothing from these links today.</p>
      </Card>
      <Card className="space-y-1.5">
        <SectionLabel>Bringing work to a show abroad</SectionLabel>
        <p className="text-sm text-label-2">
          Works you take abroad to exhibit and bring back can travel under an ATA Carnet (temporary admission, issued by chambers of commerce), so no import tax is paid at the border. Works sold abroad need export and import paperwork from the buyer&apos;s side. Check with your chamber of commerce before you fly.
        </p>
      </Card>
    </div>
  );
}
