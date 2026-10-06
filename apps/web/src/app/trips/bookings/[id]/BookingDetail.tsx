"use client";

import { ExternalLink } from "lucide-react";
import { BookingStatus, SandboxBadge } from "@/components/BookingStatus";
import { Card, SectionLabel } from "@/components/ui";
import TicketPanel from "@/components/TicketPanel";
import { carModeLabel, feeText, modeLabel, money, when, type Mode } from "@/lib/api";
import { useBooking } from "@/lib/useBookings";

// One booking as the partner reported it. Changes and cancellations happen at the partner;
// Aether links there and follows the status it reports back.
export default function BookingDetail({ id }: { id: string }) {
  const { data: b, error } = useBooking(id);
  if (error) return <p role="alert" className="hud-label border border-critical/50 px-3 py-2 text-critical">{error}</p>;
  if (!b) return <p className="hud-label text-label-3">Loading booking…</p>;

  const facts: [string, string][] = [
    ["Partner", b.partner_name],
    ["Partner reference", b.partner_ref],
    ["Confirmation code", b.confirmation_code ?? "—"],
    ["Service", b.car_mode ? carModeLabel[b.car_mode] : modeLabel[b.mode as Mode] ?? b.mode],
    ...(b.provider ? [["Provider", b.provider] as [string, string]] : []),
    ...(b.service_level ? [[b.car_mode === "rent" ? "Vehicle class" : "Service level", b.service_level] as [string, string]] : []),
    ["Dates", `${when(b.start)}${b.end ? ` → ${when(b.end)}` : ""}`],
    [b.origin ? "Route" : "Place", b.origin ? `${b.origin} → ${b.destination ?? ""}` : b.place ?? "—"],
    // Hotels: the stay as booked. Guest names stay at the partner; only the counts are kept.
    ...(b.stay ? ([["Room", `${b.stay.room_name}${b.stay.bed_type ? ` · ${b.stay.bed_type}` : ""}`], ["Meal plan", b.stay.meal_plan],
      ["Stay", `${b.stay.nights} night${b.stay.nights > 1 ? "s" : ""} · ${b.stay.guests} guest${b.stay.guests > 1 ? "s" : ""}, ${b.stay.rooms} room${b.stay.rooms > 1 ? "s" : ""}`],
      ["Check-in / out", `From ${b.stay.check_in_time ?? "—"} · by ${b.stay.check_out_time ?? "—"}`],
      ...(b.stay.fees_at_property != null ? [["Due at property", money(b.stay.fees_at_property, b.currency)]] : [])] as [string, string][]) : []),
    ...(b.car_mode || b.stay ? [] : [["Travellers", b.travellers.map((t) => t.name).filter(Boolean).join(", ") || "—"] as [string, string]]),
    [b.car_mode ? "Final price" : "Price", money(b.price, b.currency)],
    ...(b.car_mode || b.stay || b.commission != null || b.fee_rate != null ? [["Aether referral fee", feeText(b)] as [string, string]] : []),
    ["Recorded via", { webhook: "Partner webhook", status_api: "Partner status API", manual: "Your confirmation" }[b.source] ?? b.source],
  ];
  const closed = b.status === "cancelled" || b.status === "refunded";

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-6">
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="flex-1 text-lg font-semibold">{b.title}</p>
            {b.partner_id.startsWith("sandbox_") && <SandboxBadge />}
            <BookingStatus status={b.status} />
          </div>
          <dl className="grid grid-cols-1 gap-px bg-separator sm:grid-cols-2">
            {facts.map(([k, v]) => (
              <div key={k} className="bg-black px-3 py-2">
                <dt className="hud-label text-label-3">{k}</dt>
                <dd className="num text-sm">{v}</dd>
              </div>
            ))}
          </dl>
          <TicketPanel b={b} />
          <div>
            <p className="hud-label text-label-3">Cancellation rules</p>
            <p className="text-sm text-label-2">{b.cancellation_rules ?? "Not provided by the partner"}</p>
          </div>
        </Card>

        <Card className="space-y-3">
          <SectionLabel>Manage</SectionLabel>
          <p className="text-sm text-label-2">
            Changes and cancellations are made at {b.provider ?? b.partner_name}. Quote reference <span className="num text-label">{b.partner_ref}</span>; the new status comes back here automatically.
          </p>
          <div className="flex flex-wrap gap-2">
            {b.manage_url && <PartnerLink href={b.manage_url} label={`Manage at ${b.provider ?? b.partner_name}`} />}
            {b.cancel_url && !closed && <PartnerLink href={b.cancel_url} label={`Cancel at ${b.provider ?? b.partner_name}`} critical />}
            {!b.manage_url && !b.cancel_url && <p className="hud-label text-label-3">{b.partner_name} publishes no manage link: use its app or the confirmation email.</p>}
          </div>
        </Card>
      </div>

      <Card className="space-y-3 self-start">
        <SectionLabel>Status history</SectionLabel>
        <ol className="space-y-3 border-l border-line pl-4">
          {b.events.map((e, i) => (
            <li key={i} className="relative">
              <span className="absolute -left-[21px] top-1.5 size-2 bg-live" aria-hidden />
              <div className="flex items-center gap-2"><BookingStatus status={e.status} /><span className="hud-label text-label-3">{e.source}</span></div>
              <p className="num mt-1 text-xs text-label-2">{e.created_at.slice(0, 16).replace("T", " ")} UTC</p>
              {e.note && <p className="text-sm text-label-2">{e.note}</p>}
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}

function PartnerLink({ href, label, critical }: { href: string; label: string; critical?: boolean }) {
  return (
    <a href={href} target="_blank" rel="noreferrer"
      className={`hud-label inline-flex items-center gap-1.5 border px-3 py-2 ${critical ? "border-critical/50 text-critical hover:bg-critical/10" : "border-line text-label hover:bg-white/[0.04]"}`}>
      {label} <ExternalLink size={12} aria-hidden />
    </a>
  );
}
