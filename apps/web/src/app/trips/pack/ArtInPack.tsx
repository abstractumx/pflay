"use client";

import Link from "next/link";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import { carryOrShip } from "@/lib/art";
import { useBookings } from "@/lib/useBookings";

// Art bought on the trip that travels with you: a high-value, fragile item for the return flight.
export default function ArtInPack() {
  const { data } = useBookings();
  const carried = (data ?? []).filter((b) => b.mode === "art" && b.art?.shipping?.method === "carry" && b.status !== "cancelled");
  if (!carried.length) return null;
  return (
    <Card className="mt-6 space-y-2">
      <SectionLabel>Bought on the trip · goes home with you</SectionLabel>
      <ul className="divide-y divide-separator">
        {carried.map((b) => {
          const a = b.art!;
          const route = carryOrShip(a);
          return (
            <li key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
              <span className="min-w-0 flex-1">{a.artist}, <span className="italic">{a.title}</span>
                <span className="hud-label block text-label-3">{a.width_cm}×{a.height_cm}×{a.depth_cm} cm · {a.weight_kg} kg · high value · fragile · keep invoice and certificate with it</span>
              </span>
              <StatusPill status={route.route === "cabin" ? "onTime" : "watch"} text={route.route === "cabin" ? "Cabin bag" : "Checked, fragile"} />
              <Link href="/services/art" className="hud-label text-live">Art</Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
