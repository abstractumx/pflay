"use client";

import Link from "next/link";
import { ArrowRight, Briefcase, Plane } from "lucide-react";
import { Card, SectionLabel, SegmentMeter, StatusPill } from "@/components/ui";
import {
  asOf, budgetFor, budgetStatus, calendarEntries, companyBranches, currentQuarter, daysUntil, exploreHref, quarterRange, quarterState,
  quarters, shortDate, type Quarter,
} from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { euro } from "@/lib/format";
import { companySpendFor, useTrip } from "@/lib/store";
import type { CountryPath, MapPoint } from "@/lib/worldmap";
import Wheel from "@/components/ops/Wheel";
import { BranchMap, cityOf, Kpi } from "./parts";

// Business overview: where the year stands, the live quarter, and what is due. Spec: §5.17.
export default function Overview({ paths, points }: { paths: CountryPath[]; points: MapPoint[] }) {
  const { plan, contracts, assets, log } = useBusiness();
  const { nodes, business } = useTrip();
  const qBudget = (q: Quarter) => companyBranches.reduce((s, b) => {
    const x = budgetFor(b.costCenter, q, companySpendFor(nodes, business, b.costCenter));
    return { plan: s.plan + x.plan, actual: s.actual + x.actual };
  }, { plan: 0, actual: 0 });
  const now = qBudget(currentQuarter);
  const due = calendarEntries(currentQuarter, plan, contracts, assets).filter((e) => e.date >= asOf).slice(0, 7);
  const atRisk = plan.filter((i) => i.q === currentQuarter && (i.status === "At risk" || i.status === "Blocked"));
  const visits = plan.filter((i) => i.kind === "Visit" && i.q === currentQuarter);
  const runRate = contracts.filter((c) => c.status !== "Cancelled").reduce((s, c) => s + c.annual, 0);

  return (
    <div className="space-y-8">
      {/* The year in quarters */}
      <ol className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {quarters.map((q) => {
          const st = quarterState(q);
          const b = qBudget(q);
          const items = plan.filter((i) => i.q === q && i.kind !== "Key result");
          const done = items.filter((i) => i.status === "Done").length;
          return (
            <li key={q}>
              <Link href={`/business/plan#q=${q}`} className={`glass flex flex-col gap-2 p-3 transition-colors hover:bg-white/[0.035] ${st === "current" ? "live" : ""}`}>
                <span className="flex items-center justify-between">
                  <span className={`font-display text-2xl font-bold ${st === "current" ? "text-live" : st === "closed" ? "text-label-2" : "text-label-3"}`}>{q}</span>
                  <StatusPill status={st === "current" ? "onTime" : st === "closed" ? "info" : "info"} text={st === "current" ? "Live" : st === "closed" ? "Closed" : "Ahead"} />
                </span>
                <span className="hud-label text-label-3">{quarterRange(q)}</span>
                <SegmentMeter value={b.plan ? Math.min(1, b.actual / b.plan) : 0} segments={16} label={`${q} budget used`}
                  color={b.actual > b.plan * 1.02 ? "var(--delayed)" : "var(--live)"} />
                <span className="num text-[11px] text-label-2">{euro(b.actual)} / {euro(b.plan)} · {done}/{items.length} done</span>
              </Link>
            </li>
          );
        })}
      </ol>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Branches" value={`${companyBranches.length}`} sub={`${new Set(companyBranches.map((b) => b.country)).size} countries`} />
        <Kpi label="People" value={`${companyBranches.reduce((s, b) => s + b.headcount, 0)}`} sub="across branches" />
        <Kpi label="Asset value" value={euro(assets.filter((a) => a.status !== "Disposed").reduce((s, a) => s + a.value, 0))} sub={`${assets.length} assets`} />
        <Kpi label="Contracts / yr" value={euro(runRate)} sub={`${contracts.filter((c) => c.status !== "Cancelled").length} active`} />
        <Kpi label={`${currentQuarter} budget`} value={`${Math.round((now.actual / now.plan) * 100)}%`} sub={`${euro(now.plan - now.actual)} left`}
          tone={`var(--${budgetStatus(now.actual / now.plan, false) === "onTime" ? "on-time" : "watch"})`} />
      </div>

      <Wheel />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card className="space-y-3 self-start">
          <SectionLabel code="01">Branches worldwide</SectionLabel>
          <BranchMap paths={paths} points={points} highlight={business?.branchId} />
          <p className="font-mono text-[11px] uppercase text-label-3">
            Dashed: HQ links · {business ? <span className="text-live">lit: this trip → {cityOf(business.branchId)}</span> : "no business trip"} ·{" "}
            <Link href="/business/branches" className="text-live">All branches →</Link>
          </p>
        </Card>

        <div className="space-y-6">
          <section className="space-y-2">
            <SectionLabel code="02">Due in {currentQuarter}</SectionLabel>
            <ul className="glass divide-y divide-separator">
              {due.map((e) => (
                <li key={e.id}>
                  <Link href={e.href} className="flex items-center gap-3 px-3 py-2 hover:bg-white/[0.03]">
                    <span className="num w-12 shrink-0 text-[11px] text-label-2">{shortDate(e.date)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{e.title}</span>
                      <span className="hud-label block text-label-3">{e.kind} · {cityOf(e.branchId)} · in {daysUntil(e.date)} d</span>
                    </span>
                    <StatusPill status={e.status} text={e.kind} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          {atRisk.length > 0 && (
            <section className="space-y-2">
              <SectionLabel code="03">Needs attention</SectionLabel>
              <ul className="space-y-1.5">
                {atRisk.map((i) => (
                  <li key={i.id}>
                    <Link href={`/business/plan#item=${i.id}`} className="glass flex items-center gap-2 px-3 py-2 text-sm hover:bg-white/[0.03]">
                      <StatusPill status={i.status === "Blocked" ? "critical" : "watch"} text={i.status} />
                      <span className="min-w-0 flex-1 truncate">{i.title}</span>
                      <span className="hud-label text-label-3">{cityOf(i.branchId)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="space-y-2">
          <SectionLabel code="04">Business travel · {currentQuarter}</SectionLabel>
          <ul className="space-y-2">
            {visits.map((v) => {
              const live = business?.visitId === v.id;
              const href = exploreHref(v);
              return (
                <li key={v.id} className={`glass flex flex-wrap items-center gap-3 p-3 ${live ? "live" : ""}`}>
                  <Plane size={14} className={live ? "text-live" : "text-label-3"} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{v.title}</span>
                    <span className="hud-label block text-label-3">{v.travel?.origin} → {v.travel?.destination} · {shortDate(v.date)}–{shortDate(v.end ?? v.date)}</span>
                  </span>
                  {live ? <Link href="/trips" className="hud-label border border-live/50 px-2 py-1 text-live hover:bg-live/10">This trip · Command center</Link>
                    : href && <Link href={href} className="hud-label border border-line px-2 py-1 text-label-2 hover:border-live hover:text-live">Book travel</Link>}
                </li>
              );
            })}
          </ul>
        </section>
        <section className="space-y-2">
          <SectionLabel code="05">Latest operations</SectionLabel>
          <ul className="glass divide-y divide-separator">
            {[...log].sort((a, b) => (b.date + (b.time ?? "")).localeCompare(a.date + (a.time ?? ""))).slice(0, 6).map((o) => (
              <li key={o.id} className="flex items-center gap-3 px-3 py-2">
                <span className="num w-12 shrink-0 text-[11px] text-label-2">{o.time ?? shortDate(o.date)}</span>
                <span className="min-w-0 flex-1 truncate text-sm">{o.title}</span>
                <span className="hud-label text-label-3">{o.kind}</span>
              </li>
            ))}
          </ul>
          <Link href="/business/journey" className="hud-label inline-flex items-center gap-1 text-live">Business journey <ArrowRight size={12} aria-hidden /></Link>
        </section>
      </div>
      <p className="hud-label flex items-center gap-2 text-label-3"><Briefcase size={12} aria-hidden /> Sample company and figures · nothing here is real data</p>
    </div>
  );
}
