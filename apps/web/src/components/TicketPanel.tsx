import { FileText, Wallet } from "lucide-react";
import { StatusPill } from "@/components/ui";
import { when, type Booking } from "@/lib/api";

// A train ticket as the seller returned it: reference, coach and seat, Wallet / PDF, cancellation deadline,
// and what the operator feed reports live (delay, platform).
export default function TicketPanel({ b }: { b: Booking }) {
  const t = b.ticket;
  if (!b.rail || !t) return null;
  const facts: [string, string][] = [
    ["Ticket reference", t.reference ?? b.confirmation_code ?? "—"],
    ["Coach · seat", t.coach ? `${t.coach} · ${t.seat ?? "—"}` : "Free seating"],
    ["Cancel by", t.cancel_by ? when(t.cancel_by) : "Non-refundable"],
    ["Paid by", `${t.payer} · at ${b.rail.seller}`],
  ];
  return (
    <div className="space-y-3">
      <ol className="space-y-1 text-sm">
        {b.rail.legs.map((l, i) => (
          <li key={i} className="num">
            {when(l.depart)} {l.origin}{l.platform_from && <span className="hud-label text-label-3"> pl. {l.platform_from}</span>} → {l.arrive.slice(11, 16)} {l.destination}
            <span className="hud-label ml-2 text-label-3">{l.operator} {l.number}</span>
          </li>
        ))}
      </ol>
      {(t.delay_min || (t.platform && t.platform !== b.rail.legs[0].platform_from)) && (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <StatusPill status="watch" text="Operator feed" />
          {t.delay_min ? `${t.delay_min} min late` : ""}{t.delay_min && t.platform ? " · " : ""}
          {t.platform && t.platform !== b.rail.legs[0].platform_from ? `now platform ${t.platform}` : ""}
        </p>
      )}
      <dl className="grid grid-cols-2 gap-px bg-separator font-mono text-sm">
        {facts.map(([k, v]) => <div key={k} className="bg-black px-3 py-2"><dt className="hud-label text-label-3">{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <div className="flex flex-wrap gap-2">
        {t.wallet_url && <a href={t.wallet_url} target="_blank" rel="noreferrer" className="hud-label inline-flex items-center gap-1.5 border border-line px-3 py-2 hover:border-live"><Wallet size={13} aria-hidden /> Add to Wallet</a>}
        {t.pdf_url && <a href={t.pdf_url} target="_blank" rel="noreferrer" className="hud-label inline-flex items-center gap-1.5 border border-line px-3 py-2 hover:border-live"><FileText size={13} aria-hidden /> PDF ticket</a>}
      </div>
    </div>
  );
}
