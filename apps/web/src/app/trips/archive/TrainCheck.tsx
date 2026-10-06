"use client";

import Link from "next/link";
import { BookingStatus } from "@/components/BookingStatus";
import { SectionLabel } from "@/components/ui";
import { when } from "@/lib/api";
import { useTrip } from "@/lib/store";
import { useBookings } from "@/lib/useBookings";

// Archive recheck for trains: every train on the timeline against its booking at the seller.
// A cancelled booking without a refund is an open refund to chase before closing clean.
export default function TrainCheck() {
  const { nodes } = useTrip();
  const { data: bookings } = useBookings();
  const trains = nodes.filter((n) => n.train && !n.deleted);
  if (!trains.length) return null;
  return (
    <section className="space-y-2">
      <SectionLabel>Train tickets · {trains.length}</SectionLabel>
      <ul className="glass divide-y divide-separator">
        {trains.map((n) => {
          const t = n.train!;
          const b = bookings?.find((x) => x.id === t.bookingId);
          const refundOpen = b?.status === "cancelled";
          return (
            <li key={n.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p>{t.from} → {t.to}</p>
                <p className="hud-label text-label-3">{when(t.depart)} · {t.trains} · ref {t.reference ?? "—"}{t.seat ? ` · seat ${t.seat}` : ""}</p>
              </div>
              {b ? <BookingStatus status={b.status} /> : <span className="hud-label text-label-3">Checking…</span>}
              <span className={`hud-label ${refundOpen ? "text-watch" : "text-label-3"}`}>
                {refundOpen ? "Refund open" : b?.status === "refunded" ? "Refunded" : "Ticket valid"}
              </span>
              <Link href={`/trips/bookings/${t.bookingId}`} className="hud-label text-live">Booking</Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
