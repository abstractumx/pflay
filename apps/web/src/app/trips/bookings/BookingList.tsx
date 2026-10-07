"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { BookingStatus, SandboxBadge } from "@/components/BookingStatus";
import { icons } from "@/components/icons";
import { SectionLabel } from "@/components/ui";
import { modeLabel, money, when, type Booking, type Mode } from "@/lib/api";
import { useBookings } from "@/lib/useBookings";

export const modeIcon: Record<Mode, keyof typeof icons> = { flights: "plane", hotels: "bed", trains: "train", cars: "car", events: "ticket", art: "palette" };

const active = (b: Booking) => b.status !== "cancelled" && b.status !== "refunded";

export default function BookingList() {
  const { data, error } = useBookings();
  if (error) return <p role="alert" className="hud-label border border-critical/50 px-3 py-2 text-critical">{error}</p>;
  if (!data) return <p className="hud-label text-label-3">Loading bookings…</p>;
  if (!data.length) {
    return (
      <p className="text-sm text-label-2">
        No bookings yet. Search and book in <Link href="/explore" className="text-live">Explore</Link>: payment happens at the partner, and the booking lands here.
      </p>
    );
  }
  const groups: [string, Booking[]][] = [["Active", data.filter(active)], ["Cancelled or refunded", data.filter((b) => !active(b))]];
  return (
    <div className="space-y-8">
      {groups.filter(([, list]) => list.length).map(([label, list]) => (
        <section key={label} className="space-y-2">
          <SectionLabel>{label} · {list.length}</SectionLabel>
          <ul className="divide-y divide-separator border border-line">
            {list.map((b) => <Row key={b.id} b={b} />)}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Row({ b }: { b: Booking }) {
  const Icon = icons[modeIcon[b.mode as Mode] ?? "plane"];
  return (
    <li>
      <Link href={`/trips/bookings/${b.id}`} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 px-4 py-3 hover:bg-white/[0.03]">
        <Icon size={16} className="text-label-2" aria-label={modeLabel[b.mode as Mode]} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{b.title}</p>
          <p className="hud-label flex flex-wrap items-center gap-x-3 text-label-3">
            <span className="num text-label-2">{when(b.start)}{b.end ? ` → ${when(b.end)}` : ""}</span>
            <span>{b.car_mode ? `${b.car_mode === "rent" ? "Rent" : "Ride"} · ${b.provider} · ` : ""}{b.partner_name} · {b.confirmation_code ?? b.partner_ref}</span>
            {b.partner_id.startsWith("sandbox_") && <SandboxBadge />}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="num hidden sm:inline">{money(b.price, b.currency)}</span>
          <BookingStatus status={b.status} />
          <ChevronRight size={14} className="text-label-3" aria-hidden />
        </div>
      </Link>
    </li>
  );
}
