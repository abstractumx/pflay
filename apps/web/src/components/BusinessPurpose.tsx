"use client";

import Link from "next/link";
import { Briefcase } from "lucide-react";
import { useNow } from "@/components/hud";
import { SectionLabel, SegmentMeter, StatusPill } from "@/components/ui";
import { branchOf, budgetFor, budgetStatus, currentQuarter, isOpenItem, planStatus, shortDate } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { euro } from "@/lib/format";
import { businessSpend, companySpendFor, useTrip } from "@/lib/store";

// Command Center: why this trip exists, when it is a business trip. Spec: §5.17 (Business ↔ Trips).
export default function BusinessPurpose() {
  const { nodes, business } = useTrip();
  const { plan } = useBusiness();
  const now = useNow(30_000);
  if (!business) return null;

  const branch = branchOf(business.branchId);
  const visit = plan.find((i) => i.id === business.visitId);
  const meetings = plan.filter((i) => i.parentId === visit?.id);
  const open = plan.filter((i) => i.q === currentQuarter && i.branchId === branch.id && isOpenItem(i) && i.kind !== "Meeting" && i.id !== visit?.id);
  const spend = businessSpend(nodes, business);
  const budget = budgetFor(business.costCenter, currentQuarter, companySpendFor(nodes, business, business.costCenter));
  const local = now ? new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: branch.tz }).format(now) : "--:--";

  return (
    <section id="business" aria-label="Business purpose" className="scroll-mt-24 space-y-3">
      <SectionLabel code="04">Business · {business.purpose}</SectionLabel>
      <div className="glass grid grid-cols-1 divide-y divide-separator md:grid-cols-3 md:divide-x md:divide-y-0">
        <div className="space-y-1.5 p-4">
          <p className="hud-label flex items-center gap-1.5 text-live"><Briefcase size={12} aria-hidden /> Branch · {branch.city}</p>
          <p className="font-semibold">{branch.head} <span className="text-label-2">· {branch.headcount} people</span></p>
          <p className="font-mono text-[11px] uppercase text-label-3">{branch.address} · local <span className="num text-label-2">{local}</span></p>
          <Link href={`/business/branches#branch=${branch.id}`} className="hud-label inline-block text-live">Branch →</Link>
        </div>
        <div className="space-y-1.5 p-4">
          <p className="hud-label text-label-2">On this trip · {meetings.length} meetings</p>
          <ul className="space-y-1">
            {meetings.map((m) => (
              <li key={m.id} className="flex items-center gap-2 text-sm">
                <span className="num w-12 shrink-0 text-[11px] text-label-3">{shortDate(m.date)}</span>
                <span className="min-w-0 flex-1 truncate">{m.title}</span>
                <StatusPill status={planStatus[m.status]} text={m.status} />
              </li>
            ))}
          </ul>
          {open.length > 0 && <p className="font-mono text-[11px] uppercase text-label-3">{open.length} open {currentQuarter} item{open.length === 1 ? "" : "s"} for {branch.city}</p>}
          <Link href="/business/plan" className="hud-label inline-block text-live">Quarter planner →</Link>
        </div>
        <div className="space-y-2 p-4">
          <p className="hud-label flex items-center justify-between text-label-2">
            {business.costCenter} · {currentQuarter} budget <StatusPill status={budgetStatus(budget.used, false)} text={`${Math.round(budget.used * 100)}%`} />
          </p>
          <SegmentMeter value={Math.min(1, budget.used)} label={`${business.costCenter} budget used`} />
          <p className="num text-sm">{euro(budget.left)} <span className="text-label-3">left of {euro(budget.plan)}</span></p>
          <p className="font-mono text-[11px] uppercase text-label-3">This trip {euro(spend.total)} company · {euro(spend.personal)} personal</p>
          <Link href="/business/budget" className="hud-label inline-block text-live">Budget →</Link>
        </div>
      </div>
    </section>
  );
}
