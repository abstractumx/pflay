import { useMemo } from "react";
import { estimate, liveCards, type LiveCard } from "@/lib/data";
import { euro, percent } from "@/lib/format";
import { gates } from "@/lib/schedule";
import { tripTotals, useTrip } from "@/lib/store";

// Live status cards with their store-derived values (gate move, trip cost).
// Shared by the HUD bar and the Command Center so both show the same figures.
export function useLiveCards(): LiveCard[] {
  const { nodes, gate } = useTrip();
  const moved = gate === "B42";
  const totals = tripTotals(nodes, estimate);
  return useMemo(() => liveCards.map((c) => {
    if (c.id === "flight" && moved) return { ...c, impact: `Gate moved to B42 · +${gates.B42.walkMin - gates.B38.walkMin} min walk · boarding unchanged`, source: "Cirium · just now" };
    if (c.id === "cost") return {
      ...c, primary: euro(totals.spent), impact: `${percent(totals.variance)} vs ${euro(estimate)} estimate`,
      status: Math.abs(totals.variance) < 0.05 ? "onTime" : "watch", source: "Journey timeline · live",
    };
    return c;
  }), [moved, totals.spent, totals.variance]);
}
