"use client";

import Link from "next/link";
import { ArrowRight, Briefcase, User } from "lucide-react";
import { SectionLabel, SegmentMeter } from "@/components/ui";
import { budgetFor, currentQuarter } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { euro } from "@/lib/format";
import { lensName, spendSide, useLens, type Lens } from "@/lib/lens";
import { overdueAll } from "@/lib/matrix";
import { sectorsFor } from "@/lib/sectors";
import { companySpendFor, useTrip } from "@/lib/store";
import { walletItems } from "@/lib/wallet";

// Oculus: the Command Center's view of every sector at once, through the Personal / Business lens. The two sides
// first (each a switch), then one panel per sector with every sub-sector's live figure — the same config and the
// same figures as the nav (lib/sectors.ts), so the hub and the sectors never disagree.
export default function Oculus() {
  const trip = useTrip();
  const biz = useBusiness();
  const { lens, setLens } = useLens();
  const { nodes, business, walletHome } = trip;

  const spend = (side: Lens) => nodes.filter((n) => spendSide(n, business) === side).reduce((s, n) => s + (n.amount ?? 0), 0);
  const items = walletItems(nodes, business, walletHome);
  const budget = business ? budgetFor(business.costCenter, currentQuarter, companySpendFor(nodes, business, business.costCenter)) : null;
  const sides: { id: Lens; Icon: typeof User; figure: string; lines: string[]; meter?: number }[] = [
    { id: "personal", Icon: User, figure: euro(spend("personal")), lines: [
      "paid personally on this trip",
      `${items.filter((i) => i.home === "personal").length} wallet items · Gaming, Connect`,
    ] },
    { id: "business", Icon: Briefcase, figure: euro(spend("business")), meter: budget ? Math.min(1, budget.used) : undefined, lines: business ? [
      `company spend · ${business.costCenter} ${budget ? `${Math.round(budget.used * 100)}% ${currentQuarter}` : ""}`,
      `${biz.ops.open.size} runs open · ${overdueAll(biz.ops).length} overdue`,
    ] : ["trip not tagged business", `${biz.ops.open.size} runs open · ${overdueAll(biz.ops).length} overdue`] },
  ];

  return (
    <section id="oculus" aria-label="Oculus · every sector" className="scroll-mt-24 space-y-3">
      <SectionLabel code="OC">Oculus · every sector · {lensName[lens]} view</SectionLabel>

      <div role="radiogroup" aria-label="View" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {sides.map(({ id, Icon, figure, lines, meter }) => {
          const on = lens === id;
          return (
            <button key={id} role="radio" aria-checked={on} onClick={() => setLens(id)}
              className={`glass space-y-1.5 p-3 text-left transition-colors ${on ? "live" : "opacity-70 hover:bg-white/[0.03] hover:opacity-100"}`}>
              <span className="flex items-center justify-between gap-2">
                <span className={`hud-label flex items-center gap-1.5 ${on ? "text-live" : "text-label-2"}`}><Icon size={12} aria-hidden /> {lensName[id]}</span>
                <span className="hud-label text-label-3">{on ? "In view" : "Switch →"}</span>
              </span>
              <span className="num block text-2xl">{figure}</span>
              {meter !== undefined ? <SegmentMeter value={meter} segments={20} label="Cost center budget used" color={meter > 0.9 ? "var(--watch)" : "var(--live)"} /> : <span className="block h-2.5" aria-hidden />}
              {lines.map((l) => <span key={l} className="block font-mono text-[11px] uppercase text-label-3">{l}</span>)}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 items-start gap-2 md:grid-cols-2 xl:grid-cols-3">
        {sectorsFor(lens).map(([href, s]) => (
          <div key={href} className="glass flex flex-col">
            <Link href={href} className="group hud-label flex items-center gap-2 border-b border-separator px-3 py-2 text-label-2 hover:text-label">
              <span className="text-label-3">{s.code}</span> {s.title}
              <ArrowRight size={12} className="ml-auto text-label-3 group-hover:text-live" aria-hidden />
            </Link>
            <ul className="divide-y divide-separator">
              {s.groups.flatMap((g) => g.items).filter((it) => it.href !== "/trips").map((it) => (
                <li key={it.href}>
                  <Link href={it.href} className="flex items-baseline gap-3 px-3 py-1.5 hover:bg-white/[0.03]">
                    <span className="num w-5 shrink-0 text-[10px] text-label-3">{it.code}</span>
                    <span className="shrink-0 text-sm">{it.label}</span>
                    <span className="ml-auto min-w-0 truncate text-right font-mono text-[10px] uppercase text-label-3">{it.detail(trip, biz, lens)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
