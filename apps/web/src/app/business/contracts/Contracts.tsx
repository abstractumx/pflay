"use client";

import Link from "next/link";
import { useState } from "react";
import { SectionLabel, StatusPill } from "@/components/ui";
import { asOf, branchStatus, companyBranches, contractCategories, contractStatus, daysUntil, noticeBy, quarterOf, shortDate, type Contract, type ContractCategory, type ContractStatus } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import type { BizAgent } from "@/lib/agents";
import { euro } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { HQ } from "@/lib/matrix";
import { BranchSelect, cityOf, Kpi, Responsible, useHashParam, ViewToggle, type RegisterView } from "../parts";

// Vendor and service contracts: run-rate, renewals and the last day to give notice. Renew or cancel writes to the
// Business Journey. Travel is booked at partners through Aether (Trips → Bookings), never paid here.
// By branch: one card per branch with its run-rate, its next notice deadline, its premises, its own contracts, the
// group contracts HQ holds for it, and who manages them there (TAX-01, OPS-13 and their agents). Deep link #contract=<id>.
const KEEPERS = ["tax-contracts", "ops-supplier-review"];

const isOpen = (c: Contract) => c.status === "Active" || c.status === "Renewing";
// Contracts HQ signs for the whole group (everything at HQ except its own premises).
const groupWide = (c: Contract) => c.branchId === HQ && c.category !== "Facilities" && c.status !== "Cancelled";
// The next notice deadline still ahead on an open contract, or one already passed without a decision.
function nextDecision(list: Contract[]) {
  const open = list.filter((c) => isOpen(c) && c.noticeDays > 0).map((c) => ({ c, by: noticeBy(c), d: daysUntil(noticeBy(c)) }));
  const missed = open.filter((x) => x.d < 0 && x.c.renewal >= asOf).sort((a, b) => a.c.renewal.localeCompare(b.c.renewal))[0];
  return missed ?? open.filter((x) => x.d >= 0).sort((a, b) => a.d - b.d)[0] ?? null;
}

export default function Contracts({ agents }: { agents: BizAgent[] }) {
  const { contracts, assets, setContractStatus, ops } = useBusiness();
  const [view, setView] = useState<RegisterView>("branch");
  const [cat, setCat] = useState<ContractCategory | "All">("All");
  const [branch, setBranch] = useState("all");
  const [hash] = useHashParam("contract");
  const list = contracts.filter((c) => (cat === "All" || c.category === cat) && (branch === "all" || c.branchId === branch)).sort((a, b) => a.renewal.localeCompare(b.renewal));
  const live = contracts.filter((c) => c.status !== "Cancelled");
  const soon = live.filter((c) => c.status !== "Renewed" && c.noticeDays > 0 && daysUntil(noticeBy(c)) >= 0 && daysUntil(noticeBy(c)) <= 60);
  const missed = live.filter((c) => isOpen(c) && c.noticeDays > 0 && daysUntil(noticeBy(c)) < 0 && c.renewal >= asOf);

  const act = (id: string, s: ContractStatus) => { haptic(s === "Cancelled" ? "warning" : "success"); setContractStatus(id, s); };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi label="Run-rate / yr" value={euro(live.reduce((s, c) => s + c.annual, 0))} sub={`${live.length} contracts · ${new Set(live.map((c) => c.branchId)).size} branches`} />
        <Kpi label="Renewing 2026" value={`${live.filter((c) => c.renewal.startsWith("2026") && c.renewal >= asOf).length}`} sub="still ahead" />
        <Kpi label="Notice ≤ 60 d" value={`${soon.length}`} sub="decide now" tone={soon.length ? "var(--watch)" : undefined} />
        <Kpi label="Notice passed" value={`${missed.length}`} sub={missed.length ? missed.map((c) => cityOf(c.branchId)).join(" · ") : "none open"} tone={missed.length ? "var(--delayed)" : undefined} />
        <Kpi label="Facilities" value={euro(live.filter((c) => c.category === "Facilities").reduce((s, c) => s + c.annual, 0))} sub="leases and offices" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ViewToggle value={view} onChange={setView} />
        <div role="radiogroup" aria-label="Category" className="flex flex-wrap border border-line p-0.5">
          {(["All", ...contractCategories] as const).map((k) => (
            <button key={k} role="radio" aria-checked={cat === k} onClick={() => { haptic("selection"); setCat(k); }}
              className={`hud-label px-2.5 py-1.5 ${cat === k ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>{k}</button>
          ))}
        </div>
        <div className="w-40"><BranchSelect value={branch} onChange={setBranch} all /></div>
      </div>

      {view === "branch" ? (
        <section className="space-y-2">
          <SectionLabel code="01">By branch · next decision first</SectionLabel>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
            {companyBranches.filter((b) => branch === "all" || b.id === branch).map((b) => {
              const mine = list.filter((c) => c.branchId === b.id);
              const own = contracts.filter((c) => c.branchId === b.id && c.status !== "Cancelled");
              const group = b.id === HQ ? [] : contracts.filter(groupWide).filter((c) => cat === "All" || c.category === cat);
              const next = nextDecision(own);
              const premises = own.some((c) => c.category === "Facilities") || assets.some((a) => a.branchId === b.id && a.kind === "Property" && a.status !== "Disposed");
              return (
                <section key={b.id} className="glass space-y-3 p-4" aria-label={`${b.city} contracts`}>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-lg font-semibold uppercase tracking-[0.1em]">{b.city}</span>
                    <StatusPill status={branchStatus[b.status]} text={b.status} />
                    <span className="num ml-auto">{euro(own.reduce((s, c) => s + c.annual, 0))}/yr</span>
                  </div>
                  <p className="hud-label text-label-3">
                    {own.length} contract{own.length === 1 ? "" : "s"}{group.length > 0 && ` · ${group.length} via ${cityOf(HQ)}`}
                    {!premises && <span className="text-critical"> · no premises contract or owned property</span>}
                  </p>
                  {next && (
                    <Link href={`#contract=${next.c.id}`} className={`block border px-2.5 py-2 text-[13px] ${next.d < 0 ? "border-delayed/50 bg-delayed/5" : next.d <= 60 ? "border-watch/50 bg-watch/5" : "border-line"}`}>
                      <span className={`hud-label ${next.d < 0 ? "text-delayed" : next.d <= 60 ? "text-watch" : "text-label-3"}`}>
                        {next.d < 0 ? "Notice passed" : `Notice in ${next.d} d`} ·{" "}
                      </span>
                      {next.c.vendor} · by {shortDate(next.by)} · renews {shortDate(next.c.renewal)}{next.d < 0 && " · renew or negotiate now"}
                    </Link>
                  )}
                  {mine.length === 0 ? <p className="text-sm text-label-3">No {cat === "All" ? "" : `${cat} `}contracts signed here.</p> : (
                    <ul className="divide-y divide-separator border-y border-line">
                      {mine.map((c) => <ContractRow key={c.id} c={c} lit={hash === c.id} act={act} compact />)}
                    </ul>
                  )}
                  {group.length > 0 && (
                    <p className="text-[12px] text-label-3">
                      <span className="hud-label">Group contracts via {cityOf(HQ)} · </span>
                      {group.map((c, i) => <span key={c.id}>{i > 0 && " · "}<Link href={`#contract=${c.id}`} className="hover:text-live">{c.vendor}</Link></span>)}
                    </p>
                  )}
                  <Responsible branchId={b.id} procIds={KEEPERS} agents={agents} ops={ops} />
                </section>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="space-y-2">
          <SectionLabel code="01">By renewal date</SectionLabel>
          <ul className="glass divide-y divide-separator">
            {list.map((c) => <ContractRow key={c.id} c={c} lit={hash === c.id} act={act} />)}
          </ul>
        </section>
      )}
    </div>
  );
}

function ContractRow({ c, lit, act, compact }: { c: Contract; lit: boolean; act: (id: string, s: ContractStatus) => void; compact?: boolean }) {
  const notice = noticeBy(c);
  const nd = daysUntil(notice);
  const open = isOpen(c);
  const dates = <>renews {shortDate(c.renewal)} {c.renewal.slice(0, 4)} ({quarterOf(c.renewal)})
    {open && c.noticeDays > 0 && <> · notice by <span className={nd < 0 && c.renewal >= asOf ? "text-delayed" : nd >= 0 && nd <= 60 ? "text-watch" : ""}>{shortDate(notice)}{nd >= 0 ? ` (${nd} d)` : " · passed"}</span></>}
    {c.category === "Travel" && <> · <Link href="/trips/bookings" className="text-live">Bookings →</Link></>}</>;
  const buttons = open && (
    <span className="flex gap-1">
      <button onClick={() => act(c.id, "Renewed")} className="hud-label border border-line px-2 py-0.5 text-label-2 hover:border-live hover:text-live">Renew</button>
      <button onClick={() => act(c.id, "Cancelled")} className="hud-label border border-line px-2 py-0.5 text-label-2 hover:border-critical hover:text-critical">Cancel</button>
    </span>
  );
  if (compact) {
    return (
      <li id={`contract-${c.id}`} className={`scroll-mt-24 space-y-1 px-1 py-2.5 ${lit ? "bg-live/10" : ""}`}>
        <p className="flex items-baseline gap-3"><span className="min-w-0 flex-1 font-semibold">{c.vendor} <span className="font-normal text-label-2">· {c.what}</span></span><span className="num shrink-0">{c.annual ? `${euro(c.annual)}/yr` : "—"}</span></p>
        <p className="hud-label text-label-3">{c.category} · {dates}</p>
        <p className="flex flex-wrap items-center gap-2"><StatusPill status={contractStatus[c.status]} text={c.status} />{buttons}</p>
      </li>
    );
  }
  return (
    <li id={`contract-${c.id}`} className={`flex scroll-mt-24 flex-wrap items-center gap-3 px-3 py-2.5 ${lit ? "bg-live/10" : ""}`}>
      <span className="hud-label w-20 text-label-3">{c.category}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{c.vendor} <span className="font-normal text-label-2">· {c.what}</span></span>
        <span className="hud-label block text-label-3">
          {cityOf(c.branchId)} · {dates}
        </span>
      </span>
      <span className="num">{c.annual ? `${euro(c.annual)}/yr` : "—"}</span>
      <StatusPill status={contractStatus[c.status]} text={c.status} />
      {buttons}
    </li>
  );
}
