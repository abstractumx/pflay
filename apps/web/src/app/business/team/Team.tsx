"use client";

import Link from "next/link";
import { Bot } from "lucide-react";
import { SectionLabel, StatusPill } from "@/components/ui";
import { branchStatus, companyBranches, currentQuarter, isOpenItem, people } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { initials } from "@/lib/format";
import { functionOf, HQ, ownerAt, processes, stateAt, triageQueue, type OpsView, type TriageRow } from "@/lib/matrix";
import type { BizAgent } from "@/lib/agents";
import { Kpi } from "../parts";


// Team: key people per branch, what each owns in the live quarter, and the AI agents working the branch: each
// function agent with the processes it runs there, how many are late, and the local people it acts for.
export default function Team({ agents }: { agents: BizAgent[] }) {
  const { plan, ops } = useBusiness();
  const late = triageQueue(ops);
  const owns = (name: string) => plan.filter((i) => i.owner === name && i.q === currentQuarter && isOpenItem(i));
  const total = companyBranches.reduce((s, b) => s + b.headcount, 0);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi label="Headcount" value={`${total}`} sub={`${companyBranches.length} branches`} />
        <Kpi label="Largest" value={companyBranches[0].city} sub={`${companyBranches[0].headcount} people`} />
        <Kpi label="Key people" value={`${people.length}`} sub="listed here" />
        <Kpi label="AI agents" value={`${agents.length}`} sub={`on every branch · ${late.length} late runs`} />
        <Kpi label={`Owners · ${currentQuarter}`} value={`${new Set(plan.filter((i) => i.q === currentQuarter && isOpenItem(i)).map((i) => i.owner)).size}`} sub="with open items" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {companyBranches.map((b) => (
          <section key={b.id} className="glass space-y-3 p-4">
            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-semibold uppercase tracking-[0.1em]">{b.city}</span>
              <span className="num text-[11px] text-label-3">{b.headcount} people</span>
              <span className="ml-auto"><StatusPill status={branchStatus[b.status]} text={b.status} /></span>
            </div>
            <SectionLabel>Key people</SectionLabel>
            <ul className="space-y-2">
              {people.filter((p) => p.branchId === b.id).map((p) => {
                const items = owns(p.name);
                return (
                  <li key={p.id} className="flex items-start gap-3">
                    <span className="num flex size-8 shrink-0 items-center justify-center border border-line text-[11px] text-label-2">{p.owner ? "★" : initials(p.name)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{p.name}</span>
                      <span className="hud-label block text-label-3">{p.role}</span>
                      {items.map((i) => <Link key={i.id} href={`/business/plan#item=${i.id}`} className="block truncate text-[13px] text-label-2 hover:text-live">→ {i.title}</Link>)}
                    </span>
                  </li>
                );
              })}
            </ul>
            <BranchAgents branchId={b.id} agents={agents} ops={ops} late={late.filter((x) => x.branchId === b.id)} />
            <Link href={`/business/branches#branch=${b.id}`} className="hud-label text-live">Branch dossier →</Link>
          </section>
        ))}
      </div>
    </div>
  );
}

// The agents at one branch. A function agent's work here = its processes the branch runs itself (Running or Partial);
// processes HQ runs for the branch count at Milan. The coordinator keeps the branch's whole wheel.
function BranchAgents({ branchId, agents, ops, late }: { branchId: string; agents: BizAgent[]; ops: OpsView; late: TriageRow[] }) {
  if (!agents.length) return null;
  const runsHere = (fn: string) => processes.filter((p) => p.fn === fn && (branchId === HQ ? stateAt(branchId, p.id, ops) !== "N/A" && stateAt(branchId, p.id, ops) !== "Gap"
    : ["Running", "Partial"].includes(stateAt(branchId, p.id, ops))));
  const top = late.filter((x) => x.level === "You").length;
  return (
    <>
      <SectionLabel>AI agents</SectionLabel>
      <ul className="space-y-1.5">
        {agents.map((a) => {
          if (!a.fn) {
            return (
              <li key={a.id}>
                <Link href={`/business/triage#branch=${branchId}`} className="flex items-center gap-2 border border-live/40 bg-live/5 px-2 py-1.5 hover:border-live">
                  <Bot className="size-3.5 shrink-0 text-live" aria-hidden />
                  <span className="num whitespace-nowrap text-[12px] text-live">{a.id}</span>
                  <span className={`num ml-auto shrink-0 text-[11px] ${late.length ? "text-delayed" : "text-on-time"}`}>{late.length ? `${late.length} late${top ? ` · ${top} L4` : ""}` : "on time"}</span>
                </Link>
              </li>
            );
          }
          const procs = runsHere(a.fn), lateHere = late.filter((x) => x.p.fn === a.fn).length;
          const actsFor = [...new Set(procs.map((p) => ownerAt(branchId, p, stateAt(branchId, p.id, ops), ops)))].filter((n) => people.some((x) => x.name === n && x.branchId === branchId));
          return (
            <li key={a.id}>
              <Link href={lateHere ? `/business/triage#branch=${branchId}&fn=${a.fn}` : `/business/functions/${a.fn}`}
                title={`${a.title} · ${functionOf(a.fn).name}${actsFor.length ? ` · acts for ${actsFor.join(", ")}` : ""}`}
                className="block border border-line px-2 py-1 hover:border-live">
                <span className="flex items-center gap-2">
                  <Bot className="size-3.5 shrink-0 text-label-3" aria-hidden />
                  <span className="num whitespace-nowrap text-[12px]">{a.id}</span>
                  <span className="num ml-auto shrink-0 text-[11px] text-label-2">
                    {procs.length} proc{lateHere > 0 && <span className="text-delayed"> · {lateHere} late</span>}
                  </span>
                </span>
                <span className="hud-label block truncate pl-5.5 text-label-3">{actsFor.length ? `for ${actsFor.join(", ")}` : procs.length ? "for the HQ owner" : "run by HQ"}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
