"use client";

import Link from "next/link";
import { Briefcase } from "lucide-react";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import { budgetFor, budgetStatus, companyBranches, currentQuarter, nycVisitTag, quarterState, quarters } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { euro, percent } from "@/lib/format";
import { businessSpend, companySpendFor, useTrip } from "@/lib/store";
import CompanyPaid from "@/components/CompanyPaid";
import { cityOf, useHashParam } from "../parts";

// Budget: one line per cost center (one per branch), four quarters. The live quarter adds the business trip's
// company spend from the Journey Timeline (every amount unless marked personal). Spec: §5.17.
export default function Budget() {
  const { nodes, business } = useTrip();
  const { tagTrip } = useBusiness();
  const [cc] = useHashParam("cc");
  const trip = businessSpend(nodes, business);
  const tripFor = (costCenter: string) => companySpendFor(nodes, business, costCenter);
  const totals = quarters.map((q) => companyBranches.reduce((s, b) => {
    const x = budgetFor(b.costCenter, q, tripFor(b.costCenter));
    return { plan: s.plan + x.plan, actual: s.actual + x.actual };
  }, { plan: 0, actual: 0 }));

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <SectionLabel code="01">Plan vs actual · 2026</SectionLabel>
        <div className="glass overflow-x-auto">
          <table className="w-full min-w-[44rem] text-sm">
            <thead>
              <tr className="hud-label text-left text-label-3">
                <th className="px-3 py-2 font-normal">Cost center</th>
                {quarters.map((q) => <th key={q} className={`px-3 py-2 text-right font-normal ${q === currentQuarter ? "text-live" : ""}`}>{q}{q === currentQuarter ? " · live" : ""}</th>)}
                <th className="px-3 py-2 text-right font-normal">Year</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-separator">
              {companyBranches.map((b) => {
                const year = quarters.map((q) => budgetFor(b.costCenter, q, tripFor(b.costCenter)));
                const yp = year.reduce((s, x) => s + x.plan, 0), ya = year.reduce((s, x) => s + x.actual, 0);
                return (
                  <tr key={b.id} id={`cc-${b.costCenter}`} className={`scroll-mt-24 ${cc === b.costCenter || business?.costCenter === b.costCenter ? "bg-live/[0.06]" : ""}`}>
                    <td className="px-3 py-2">
                      <span className="num">{b.costCenter}</span> <span className="text-label-2">· {b.city}</span>
                      {tripFor(b.costCenter) > 0 && <span className="hud-label ml-2 text-watch">+ trip</span>}
                    </td>
                    {year.map((x, i) => <Cell key={quarters[i]} plan={x.plan} actual={x.actual} closed={quarterState(quarters[i]) === "closed"} />)}
                    <td className="num px-3 py-2 text-right">{euro(ya)}<span className="block text-[10px] text-label-3">/ {euro(yp)}</span></td>
                  </tr>
                );
              })}
              <tr className="font-semibold">
                <td className="hud-label px-3 py-2 text-label-2">Group</td>
                {totals.map((t, i) => <Cell key={quarters[i]} plan={t.plan} actual={t.actual} closed={quarterState(quarters[i]) === "closed"} />)}
                <td className="num px-3 py-2 text-right">{euro(totals.reduce((s, t) => s + t.actual, 0))}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="font-mono text-[11px] uppercase text-label-3">{currentQuarter} actual is to date · ahead quarters show plan only · sample figures</p>
      </section>

      <section className="space-y-2">
        <SectionLabel code="02">Business travel · this trip</SectionLabel>
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <Briefcase size={16} className={business ? "text-live" : "text-label-3"} aria-hidden />
            {business ? (
              <>
                <span className="font-semibold">{business.purpose}</span>
                <span className="hud-label text-label-3">{business.costCenter} · {cityOf(business.branchId)}</span>
                <span className="num ml-auto">company {euro(trip.total)} <span className="text-label-3">· personal {euro(trip.personal)}</span></span>
                <button onClick={() => tagTrip(null)} className="hud-label border border-line px-2 py-1 text-label-2 hover:text-label">Untag trip</button>
              </>
            ) : (
              <>
                <span className="text-label-2">The current trip is personal: it spends no budget.</span>
                <button onClick={() => tagTrip(nycVisitTag)} className="hud-label ml-auto bg-live px-3 py-1.5 font-bold text-black">Tag as business · {nycVisitTag.costCenter}</button>
              </>
            )}
          </div>
          {business && (
            <ul className="divide-y divide-separator border-t border-separator">
              {nodes.filter((n) => (n.amount ?? 0) > 0 && !n.deleted).map((n) => (
                <li key={n.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="num w-12 text-[11px] text-label-3">{n.time}</span>
                  <span className="min-w-0 flex-1 truncate">{n.title} <span className="text-label-3">· {n.category}</span></span>
                  <CompanyPaid node={n} />
                  <span className={`num w-20 text-right ${trip.list.includes(n) ? "" : "text-label-3 line-through"}`}>{euro(n.amount ?? 0)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="font-mono text-[11px] uppercase text-label-3">
            Fares and hotel count from booking · Gaming and Connect are always personal · <Link href="/trips/cost" className="text-live">Trip cost →</Link>
          </p>
        </Card>
      </section>
    </div>
  );
}

function Cell({ plan, actual, closed }: { plan: number; actual: number; closed: boolean }) {
  if (!plan) return <td className="num px-3 py-2 text-right text-label-3">—</td>;
  const used = actual / plan;
  return (
    <td className="px-3 py-2 text-right">
      <span className="num block">{euro(actual)}</span>
      <span className="flex items-center justify-end gap-1.5 whitespace-nowrap">
        <span className="num text-[10px] text-label-3">/ {euro(plan)}</span>
        {(closed || actual > 0) && <StatusPill status={budgetStatus(used, closed)} text={closed ? percent(used - 1) : `${Math.round(used * 100)}%`} />}
      </span>
    </td>
  );
}
