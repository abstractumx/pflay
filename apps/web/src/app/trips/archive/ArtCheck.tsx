"use client";

import Link from "next/link";
import { SectionLabel, StatusPill } from "@/components/ui";
import { rules } from "@/lib/art";
import { useBookings } from "@/lib/useBookings";

// Archive recheck for art bought on the trip: did it arrive, and what is left to pay or claim at home.
export default function ArtCheck() {
  const { data } = useBookings();
  const art = (data ?? []).filter((b) => b.mode === "art" && b.art);
  if (!art.length) return null;
  return (
    <section className="space-y-2">
      <SectionLabel>Art bought · {art.length}</SectionLabel>
      <ul className="glass divide-y divide-separator">
        {art.map((b) => {
          const s = b.art!.shipping;
          const arrived = s?.method === "carry" || s?.status === "delivered";
          const problem = s?.status === "damaged" || s?.status === "lost";
          return (
            <li key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p>{b.art!.artist}, <span className="italic">{b.art!.title}</span></p>
                <p className="hud-label text-label-3">
                  {s?.method === "carry" ? `Carried · declare at ${rules.home.country} customs if over €${rules.home.allowanceEur}` : `Shipped · import VAT paid to the courier on delivery`} · {rules.vatRefund.note}
                </p>
              </div>
              <StatusPill status={problem ? "critical" : arrived ? "onTime" : "watch"} text={problem ? `${s?.status} · claim open` : s?.method === "carry" ? "With you" : arrived ? "Delivered" : "In transit"} />
              <Link href={`/trips/bookings/${b.id}`} className="hud-label text-live">Booking</Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
