"use client";

import { usePathname, useRouter } from "next/navigation";
import { haptic } from "@/lib/haptics";
import type { JourneyNode } from "@/lib/journey";
import { isCompanySpend, useTrip, type TripBusiness } from "@/lib/store";

// The Personal / Business lens: one switch, held in the trip store, that every sector reads. The record stays one
// (the Journey Timeline, the Business Journey); the lens only chooses which side of it a page shows.
// Spec: §5.17 (Business ↔ Trips).

export type Lens = "personal" | "business";
export const lensName: Record<Lens, string> = { personal: "Personal", business: "Business" };
export const otherLens = (l: Lens): Lens => (l === "personal" ? "business" : "personal");

// Pages that exist on one side only: the Business sector is business; Gaming and Connect are always personal.
export function forcedLens(pathname: string): Lens | null {
  if (pathname === "/business" || pathname.startsWith("/business/")) return "business";
  if (["/services/gaming", "/services/connect"].some((p) => pathname === p || pathname.startsWith(`${p}/`))) return "personal";
  return null;
}

// Which side a node's spend sits on: company spend is business, every other amount is personal; no spend = both.
export function spendSide(n: JourneyNode, business: TripBusiness | null): Lens | null {
  if (n.deleted || !((n.amount ?? 0) > 0)) return null;
  return isCompanySpend(n, business) ? "business" : "personal";
}
export const inLens = (n: JourneyNode, lens: Lens, business: TripBusiness | null) => {
  const side = spendSide(n, business);
  return side === null || side === lens;
};

// The lens in effect on this page. Switching away from a one-sided page leaves it for its sector's home.
export function useLens() {
  const { lens: chosen, setLens: set } = useTrip();
  const pathname = usePathname();
  const router = useRouter();
  const forced = forcedLens(pathname);
  const lens = forced ?? chosen;
  const setLens = (l: Lens) => {
    if (l === lens) return;
    haptic("selection");
    set(l);
    if (forced && forced !== l) router.push(l === "personal" ? "/trips" : "/services");
  };
  return { lens, setLens, forced };
}
