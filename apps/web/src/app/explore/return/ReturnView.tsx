"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ExternalLink, Loader2 } from "lucide-react";
import { BookingStatus, SandboxBadge } from "@/components/BookingStatus";
import { Card, SectionLabel } from "@/components/ui";
import { api, ApiError, feeText, money, when, type Booking, type CheckoutSession } from "@/lib/api";
import { useTrip } from "@/lib/store";
import TicketPanel from "@/components/TicketPanel";
import { haptic } from "@/lib/haptics";

const POLL_MS = 2000;
const GIVE_UP_MS = 60_000; // after this the webhook or the reconcile job still records the booking

export default function ReturnView() {
  const params = useSearchParams();
  const id = params.get("session");
  const outcome = params.get("outcome");
  const [session, setSession] = useState<CheckoutSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [waitedOut, setWaitedOut] = useState(false);

  // Ask the backend, which asks the partner's booking-status API, until the booking shows up.
  useEffect(() => {
    if (!id) return;
    let stop = false;
    const started = Date.now();
    const tick = async () => {
      try {
        const s = outcome === "cancelled" || outcome === "failed" ? await api.abandon(id, outcome) : await api.session(id);
        if (stop) return;
        setSession(s);
        // Hosted checkouts report back quickly; affiliate providers (rides, rentals) report by postback, so keep polling.
        const waiting = s.state === "redirected" || (s.state === "external" && s.offer.checkout === "affiliate");
        if (s.booking || !waiting) return;
        if (Date.now() - started > GIVE_UP_MS) return setWaitedOut(true);
        setTimeout(tick, POLL_MS);
      } catch (e) {
        if (!stop) setError(e instanceof ApiError ? e.message : String(e));
      }
    };
    const t = setTimeout(tick, 0);
    return () => { stop = true; clearTimeout(t); };
  }, [id, outcome]);

  if (!id) return <p className="hud-label text-critical">No checkout session in the link.</p>;
  if (error) return <p role="alert" className="hud-label border border-critical/50 px-3 py-2 text-critical">{error}</p>;
  if (!session) return <Waiting text="Reading checkout…" />;

  const o = session.offer;
  return (
    <div className="max-w-2xl space-y-6">
      <Card className="space-y-1">
        <p className="hud-label flex items-center gap-2 text-label-3">{o.partner.name} {o.partner.mock && <SandboxBadge />}</p>
        <p className="font-semibold">{o.title}{o.subtitle ? ` · ${o.subtitle}` : ""}</p>
        <p className="num text-sm text-label-2">{when(o.start)}{o.end ? ` → ${when(o.end)}` : ""} · {money(o.price, o.currency)}</p>
      </Card>

      {session.booking ? (
        <Booked booking={session.booking} />
      ) : session.state === "external" && o.checkout === "deep_link" ? (
        <ManualConfirm session={session} onDone={setSession} />
      ) : session.state === "external" && o.checkout === "affiliate" ? (
        <div className="space-y-2">
          {!waitedOut && <Waiting text={`Finish in ${o.provider ?? o.partner.name} (opened in a new tab). Waiting for its confirmation…`} />}
          <p className="text-sm text-label-2">
            {o.provider ?? o.partner.name} takes the payment{o.car_mode === "rent" ? " and the deposit" : ""}. When it confirms, the booking, the final price and Aether&apos;s referral fee come back here and to <Link href="/trips/bookings" className="text-live">Bookings</Link>. You can close this tab.
          </p>
        </div>
      ) : session.state === "cancelled" || session.state === "failed" ? (
        <p className="hud-label border border-watch/50 bg-watch/5 px-3 py-2 text-watch">
          Checkout {session.state} at {o.partner.name}. Nothing was booked or charged. <Link href="/explore" className="text-live">Back to Explore</Link>
        </p>
      ) : waitedOut ? (
        <p className="text-sm text-label-2">
          {o.partner.name} has not confirmed yet. You can close this tab: the booking appears in <Link href="/trips/bookings" className="text-live">Bookings</Link> as soon as the partner reports it.
        </p>
      ) : (
        <Waiting text={`Waiting for ${o.partner.name} to confirm…`} />
      )}
    </div>
  );
}

function Waiting({ text }: { text: string }) {
  return <p className="hud-label flex items-center gap-2 text-label-2"><Loader2 size={13} className="animate-spin" aria-hidden /> {text}</p>;
}

function Booked({ booking: b }: { booking: Booking }) {
  const { addNode } = useTrip();
  const written = useRef(false);

  // The booking also lands on the Journey Timeline (in memory, like every node today).
  useEffect(() => {
    if (written.current) return;
    written.current = true;
    haptic("success");
    if (b.mode === "trains") return; // RailWatch writes the train's trunk node with its ticket
    addNode({ type: "milestone", title: `Booked · ${b.title}`, detail: `${b.partner_name} ${b.confirmation_code ?? b.partner_ref} · ${b.status}`,
      place: b.place ?? b.destination ?? "", coords: "", source: b.partner_name, origin: "/explore" });
  }, [addNode, b]);

  return (
    <Card live className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <SectionLabel>Booking confirmed by {b.partner_name}</SectionLabel>
        <BookingStatus status={b.status} />
      </div>
      <dl className="grid grid-cols-2 gap-px bg-separator font-mono text-sm">
        {[["Confirmation", b.confirmation_code ?? "—"], ["Partner ref", b.partner_ref],
          b.car_mode ? ["Service", `${b.provider ?? ""} · ${b.service_level ?? ""}`]
            : b.stay ? ["Stay", `${b.stay.room_name} · ${b.stay.nights} night${b.stay.nights > 1 ? "s" : ""} · ${b.stay.guests} guest${b.stay.guests > 1 ? "s" : ""}`]
            : ["Travellers", b.travellers.map((t) => t.name).join(", ") || "—"],
          ["Final price", money(b.price, b.currency)], ...(b.car_mode || b.stay ? [["Aether fee", feeText(b)]] : [])].map(([k, v]) => (
          <div key={k} className="bg-black px-3 py-2"><dt className="hud-label text-label-3">{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <TicketPanel b={b} />
      <div className="flex flex-wrap gap-2">
        <Link href={`/trips/bookings/${b.id}`} className="hud-label bg-live px-3 py-2 font-bold text-black">Open in Bookings</Link>
        {b.manage_url && (
          <a href={b.manage_url} target="_blank" rel="noreferrer" className="hud-label inline-flex items-center gap-1.5 border border-line px-3 py-2 text-label-2 hover:text-label">
            Manage at {b.partner_name} <ExternalLink size={12} aria-hidden />
          </a>
        )}
      </div>
    </Card>
  );
}

// Deep-link partners (e.g. Ticketmaster) send no callback: the traveller reports the booking.
function ManualConfirm({ session, onDone }: { session: CheckoutSession; onDone: (s: CheckoutSession) => void }) {
  const [code, setCode] = useState("");
  const [names, setNames] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      onDone(await api.confirm(session.id, code.trim(), names.split(",").map((n) => n.trim()).filter(Boolean)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : String(err));
    }
  };
  return (
    <Card className="space-y-3">
      <SectionLabel>Booked at {session.offer.partner.name}?</SectionLabel>
      <p className="text-sm text-label-2">
        Checkout opened in a new tab. {session.offer.partner.name} does not report bookings back to Aether, so enter the confirmation from its email to track it here.
      </p>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <label className="flex flex-1 flex-col gap-1"><span className="hud-label text-label-3">Confirmation code</span>
          <input required minLength={3} value={code} onChange={(e) => setCode(e.target.value)} className="num border border-line bg-black px-2 py-1.5 outline-none focus:border-live" /></label>
        <label className="flex flex-1 flex-col gap-1"><span className="hud-label text-label-3">Names (comma separated)</span>
          <input value={names} onChange={(e) => setNames(e.target.value)} className="border border-line bg-black px-2 py-1.5 outline-none focus:border-live" /></label>
        <button className="hud-label h-[34px] bg-live px-4 font-bold text-black">Track booking</button>
      </form>
      {error && <p className="hud-label text-critical">{error}</p>}
    </Card>
  );
}
