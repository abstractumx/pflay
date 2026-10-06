"use client";

import Link from "next/link";
import { ScanLine } from "lucide-react";
import { icons } from "@/components/icons";
import { Card, CostMeter, SectionLabel } from "@/components/ui";
import { categories, estimate } from "@/lib/data";
import { euro } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useNow } from "@/components/hud";
import { incidentTotals, ledger, liveWait, useTrip } from "@/lib/store";

// Cost dashboard: every amount on the Journey Timeline. Spec: product doc §5.6.
export default function CostDashboard() {
  const { nodes, addNode, rates, tripType, mountedAt } = useTrip();
  const now = useNow(1000);
  const time = ledger(nodes, rates, tripType, liveWait(mountedAt, now)).time;
  const spend = nodes.filter((n) => (n.amount ?? 0) > 0 && !n.deleted);
  const total = (name: string) => spend.filter((e) => e.category === name).reduce((s, e) => s + (e.amount ?? 0), 0);

  const scan = () => {
    haptic("light");
    addNode({
      type: "expense", title: "Scanned receipt · Café", detail: "Parsed from receipt photo · VAT 10%", place: "Lounge Pergolesi",
      coords: "45.6309N 008.7290E", source: "Receipt scan", amount: 14.5, cost: 14.5, category: "Food", links: ["Photos"], origin: "/trips/cost",
    });
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.2fr]">
      <div className="space-y-6">
        <Card>
          <CostMeter estimate={estimate} segments={categories.map((c) => ({ name: c.name, value: total(c.name), color: c.color }))} />
        </Card>
        <p className="flex flex-wrap items-center gap-2 border border-watch/30 px-3 py-2 text-sm">
          <span className="hud-label text-watch">Time cost · non-cash</span>
          <span className="num text-watch">{euro(time)}</span>
          <span className="text-label-3">Not included in these totals.</span>
          <Link href="/trips/journey" className="hud-label ml-auto text-live">Ledger on timeline →</Link>
        </p>
        <IncidentLine />
        <section className="space-y-3">
          <SectionLabel>By category</SectionLabel>
          <div className="glass divide-y divide-separator">
            {categories.map((c) => {
              const Icon = icons[c.icon];
              return (
                <div key={c.name} className="flex items-center gap-3 px-4 py-3">
                  <Icon size={18} style={{ color: c.color }} aria-hidden />
                  <span className="flex-1">{c.name}</span>
                  <span className="num">{euro(total(c.name), true)}</span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <SectionLabel>Spend nodes · newest first</SectionLabel>
          <button onClick={scan} className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:opacity-80">
            <ScanLine size={16} aria-hidden /> Scan receipt
          </button>
        </div>
        <ul className="glass divide-y divide-separator">
          {[...spend].reverse().map((e) => {
            const c = categories.find((cat) => cat.name === e.category) ?? categories[4];
            const Icon = icons[c.icon];
            return (
              <li key={e.id} id={`spend-${e.id}`} className="scroll-mt-24 flex items-center gap-3 px-4 py-3 target:bg-live/10 animate-[rise_0.3s_ease-out]">
                <Icon size={18} style={{ color: c.color }} aria-hidden />
                <div className="flex-1">
                  <p>{e.title}</p>
                  <p className="text-sm text-label-2">
                    {e.time} · {e.state === "upcoming" ? "booked, not yet used" : e.source}
                    {" · "}<Link href={`/trips/journey#node=${e.id}`} className="text-live">timeline</Link>
                  </p>
                </div>
                <span className="num">{euro(e.amount ?? 0, true)}</span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

// Incidents on the dashboard: cash is already in the totals above; time stays non-cash.
function IncidentLine() {
  const { nodes, pricing: { rates, tripType } } = useTrip();
  const t = incidentTotals(nodes, rates, tripType);
  return (
    <p className="flex flex-wrap items-center gap-2 border border-line px-3 py-2 text-sm">
      <span className="hud-label text-label-2">Incidents</span>
      <span className="num">cash {euro(t.cash)}</span>
      <span className="num text-watch">· time {euro(t.time)} ({t.timeMin} min, non-cash)</span>
      <span className="text-label-3">· {t.open} open</span>
      <Link href="/trips/incidents" className="hud-label ml-auto text-live">Incident log →</Link>
    </p>
  );
}
