import type { Metadata } from "next";
import Link from "next/link";
import { BedDouble, Car, Plane, ShieldCheck, Star, Stethoscope, BookUser, type LucideIcon } from "lucide-react";
import { PageHeader, SectionLabel } from "@/components/ui";

export const metadata: Metadata = { title: "Wallet" };

const sections: { title: string; rows: [LucideIcon, string, string, string?][] }[] = [
  { title: "Bookings", rows: [
    [Plane, "AZ 610 · MXP → JFK", "Boarding pass ready", "n12"],
    [BedDouble, "The Greenwich · 2 nights", "Digital key from 15:00", "n15"],
    [Car, "Blacklane · JFK pickup", "Confirmed", "n14"],
  ] },
  { title: "Documents · end-to-end encrypted", rows: [
    [BookUser, "Passport", "Valid until Mar 2031"],
    [ShieldCheck, "ESTA", "Approved · valid until Jun 2027"],
    [Stethoscope, "Travel insurance", "Allianz · policy 88-2201"],
  ] },
  { title: "Loyalty", rows: [
    [Star, "ITA Volare", "Executive · 42,180 pts"],
    [Star, "Marriott Bonvoy", "Gold · 18,400 pts"],
  ] },
];

export default function WalletPage() {
  return (
    <>
      <PageHeader code="SEC-05 // Secure vault" title="Wallet" subtitle="Bookings, documents and loyalty" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {sections.map((s) => (
          <section key={s.title} className="space-y-3">
            <SectionLabel>{s.title}</SectionLabel>
            <ul className="glass divide-y divide-separator">
              {s.rows.map(([Icon, title, detail, node]) => (
                <li key={title} className="flex items-center gap-3 px-4 py-3">
                  <Icon size={20} className="text-accent" aria-hidden />
                  <div className="flex-1">
                    <p>{title}</p>
                    <p className="text-sm text-label-2">{detail}</p>
                  </div>
                  {node && <Link href={`/trips/journey#node=${node}`} className="hud-label text-live">On timeline →</Link>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
