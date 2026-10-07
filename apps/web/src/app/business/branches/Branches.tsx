"use client";

import Link from "next/link";
import { Plane } from "lucide-react";
import { useNow } from "@/components/hud";
import { Card, SectionLabel, SegmentMeter, StatusPill } from "@/components/ui";
import {
  branchOf, branchStatus, budgetFor, budgetStatus, companyBranches, contractStatus, currentQuarter, exploreHref, isOpenItem, people, planStatus, shortDate,
} from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { coverage, coverageStatus, overdueAll, processes } from "@/lib/matrix";
import { euro } from "@/lib/format";
import { companySpendFor, useTrip } from "@/lib/store";
import type { CountryPath, MapPoint } from "@/lib/worldmap";
import { BranchMap, useHashParam } from "../parts";

// Branches worldwide: the map, the register, and one branch's dossier (deep link #branch=<id>). Spec: §5.17.
export default function Branches({ paths, points }: { paths: CountryPath[]; points: MapPoint[] }) {
  const [hash, setHash] = useHashParam("branch");
  const id = hash && companyBranches.some((b) => b.id === hash) ? hash : "nyc";
  const now = useNow(30_000);
  const time = (tz: string) => (now ? new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(now) : "--:--");

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card className="space-y-2 self-start">
          <SectionLabel code="01">Network</SectionLabel>
          <BranchMap paths={paths} points={points} selected={id} highlight={id} onPick={setHash} />
        </Card>
        <section className="space-y-2">
          <SectionLabel code="02">Register · {companyBranches.length}</SectionLabel>
          <ul className="glass divide-y divide-separator">
            {companyBranches.map((b) => (
              <li key={b.id} id={`branch-${b.id}`} className="scroll-mt-24">
                <button onClick={() => setHash(b.id)} aria-pressed={b.id === id}
                  className={`flex w-full items-center gap-3 px-3 py-2 text-left ${b.id === id ? "bg-live/10" : "hover:bg-white/[0.03]"}`}>
                  <span className="num w-9 text-[11px] text-label-3">{b.iata}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{b.city}{b.id === "mil" && <span className="hud-label ml-2 text-live">HQ</span>}</span>
                    <span className="hud-label block text-label-3">{b.country} · {b.headcount} people · {b.costCenter}</span>
                  </span>
                  <span className="num text-[11px] text-label-2">{time(b.tz)}</span>
                  <StatusPill status={branchStatus[b.status]} text={b.status} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <Dossier id={id} />
    </div>
  );
}

function Dossier({ id }: { id: string }) {
  const b = branchOf(id);
  const { plan, assets, contracts, log, ops: opsLog } = useBusiness();
  const ops = coverage(id, processes, opsLog);
  const { nodes, business } = useTrip();
  const trip = companySpendFor(nodes, business, b.costCenter);
  const budget = budgetFor(b.costCenter, currentQuarter, trip);
  const team = people.filter((p) => p.branchId === id);
  const items = plan.filter((i) => i.branchId === id && i.q === currentQuarter && isOpenItem(i));
  const visits = plan.filter((i) => i.branchId === id && i.kind === "Visit");
  const myAssets = assets.filter((a) => a.branchId === id);
  const myContracts = contracts.filter((c) => c.branchId === id);
  const latest = log.filter((o) => o.branchId === id).slice(-5).reverse();

  return (
    <section className="space-y-3" aria-label={`${b.city} dossier`}>
      <SectionLabel code="03">{b.city} · dossier</SectionLabel>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Card className="space-y-2">
          <p className="hud-label text-label-2">Branch</p>
          <p className="font-semibold">{b.head} <span className="text-label-2">· head</span></p>
          <p className="font-mono text-[11px] uppercase text-label-3">{b.address} · since {b.opened} · {b.tz}</p>
          <ul className="space-y-0.5 text-sm">{team.map((p) => <li key={p.id}>{p.name} <span className="text-label-3">· {p.role}</span></li>)}</ul>
          <p className="font-mono text-[11px] uppercase text-label-3">{b.headcount} people in total · <Link href="/business/team" className="text-live">Team →</Link></p>
        </Card>
        <Card className="space-y-2">
          <p className="hud-label flex items-center justify-between text-label-2">{b.costCenter} · {currentQuarter} <StatusPill status={budgetStatus(budget.used, false)} text={`${Math.round(budget.used * 100)}%`} /></p>
          <SegmentMeter value={Math.min(1, budget.used)} label={`${b.city} budget used`} />
          <p className="num text-sm">{euro(budget.actual)} <span className="text-label-3">of {euro(budget.plan)}</span></p>
          {trip > 0 && <p className="font-mono text-[11px] uppercase text-watch">incl. this trip {euro(trip)}</p>}
          <Link href={`/business/budget#cc=${b.costCenter}`} className="hud-label text-live">Budget →</Link>
        </Card>
        <Card className="space-y-2">
          <p className="hud-label text-label-2">Open in {currentQuarter} · {items.length}</p>
          <ul className="space-y-1">
            {items.map((i) => (
              <li key={i.id}><Link href={`/business/plan#item=${i.id}`} className="flex items-center gap-2 text-sm hover:text-live">
                <span className="min-w-0 flex-1 truncate">{i.title}</span><StatusPill status={planStatus[i.status]} text={i.status} />
              </Link></li>
            ))}
          </ul>
        </Card>
        <Card className="space-y-2">
          <p className="hud-label text-label-2">Travel to {b.city}</p>
          <ul className="space-y-1.5">
            {visits.length === 0 && <li className="text-sm text-label-3">No visits planned.</li>}
            {visits.map((v) => {
              const href = exploreHref(v);
              return (
                <li key={v.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <Plane size={12} className="text-watch" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{v.title} <span className="text-label-3">· {v.q} · {shortDate(v.date)}</span></span>
                  {business?.visitId === v.id ? <Link href="/trips" className="hud-label text-live">This trip</Link>
                    : v.status !== "Done" && href ? <Link href={href} className="hud-label text-live">Book</Link> : <span className="hud-label text-label-3">{v.status}</span>}
                </li>
              );
            })}
          </ul>
        </Card>
        <Card className="space-y-2">
          <p className="hud-label text-label-2">Assets · {myAssets.length} · contracts · {myContracts.length}</p>
          <ul className="space-y-0.5 text-sm">
            {myAssets.map((a) => <li key={a.id}><Link href={`/business/assets#asset=${a.id}`} className="hover:text-live">{a.name}</Link> <span className="num text-label-3">· {euro(a.value)}</span></li>)}
            {myContracts.map((c) => <li key={c.id} className="flex items-center gap-2"><Link href={`/business/contracts#contract=${c.id}`} className="min-w-0 flex-1 truncate hover:text-live">{c.vendor}</Link><StatusPill status={contractStatus[c.status]} text={c.status} /></li>)}
          </ul>
        </Card>
        <Card className="space-y-2">
          <p className="hud-label flex items-center justify-between text-label-2">Operating matrix <StatusPill status={coverageStatus(ops)} text={`${Math.round(ops.score * 100)}%`} /></p>
          <SegmentMeter value={ops.score} label={`${b.city} process coverage`} color="var(--live)" />
          <p className="num text-sm">{ops.running} local · {ops.hq} from HQ · {ops.partial} partial · <span className={ops.gap ? "text-critical" : ""}>{ops.gap} gaps</span></p>
          <p className="num text-sm"><span className={overdueAll(opsLog, id).length ? "text-delayed" : ""}>{overdueAll(opsLog, id).length} runs overdue</span> · {[...opsLog.open.values()].filter((o) => o.branchId === id).length} open · <Link href={`/business/operations#branch=${id}`} className="text-live">Journal →</Link></p>
          <Link href={`/business/matrix#branch=${id}`} className="hud-label text-live">Function × operation matrix →</Link>
        </Card>
        <Card className="space-y-2">
          <p className="hud-label text-label-2">Latest on the business journey</p>
          <ul className="space-y-1 text-sm">
            {latest.map((o) => <li key={o.id} className="truncate"><span className="num text-[11px] text-label-3">{o.time ?? shortDate(o.date)}</span> {o.title}</li>)}
          </ul>
          <Link href="/business/journey" className="hud-label text-live">Business journey →</Link>
        </Card>
      </div>
    </section>
  );
}
