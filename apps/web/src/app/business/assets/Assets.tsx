"use client";

import { useState } from "react";
import { SectionLabel, StatusPill } from "@/components/ui";
import { assetKinds, assetStatus, asOf, branchStatus, companyBranches, currentQuarter, daysUntil, quarterOf, shortDate, type Asset, type AssetKind } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import type { BizAgent } from "@/lib/agents";
import { euro } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { BranchSelect, cityOf, Field, inp, Kpi, Responsible, useHashParam, ViewToggle, type RegisterView } from "../parts";

// Asset register: every asset with its branch, book value and next service. Services land on the quarter calendar.
// By branch: one card per branch with its book value, its assets, services due or overdue, and who keeps the register
// there (OPS-11 facilities and assets, FIN-18 fixed assets, and their agents). Deep link #asset=<id>.
const KEEPERS = ["ops-facilities", "fin-fixed-assets"];

// Service due this quarter (still ahead) or already overdue: what needs doing.
const serviceFlag = (a: Asset) => !a.nextService || a.status === "Disposed" ? null : a.nextService < asOf ? "overdue" : quarterOf(a.nextService) === currentQuarter && a.nextService.startsWith(asOf.slice(0, 4)) ? "due" : null;

export default function Assets({ agents }: { agents: BizAgent[] }) {
  const { assets, addAsset, ops } = useBusiness();
  const [view, setView] = useState<RegisterView>("branch");
  const [kind, setKind] = useState<AssetKind | "All">("All");
  const [branch, setBranch] = useState("all");
  const [hash] = useHashParam("asset");
  const list = assets.filter((a) => (kind === "All" || a.kind === kind) && (branch === "all" || a.branchId === branch));
  const dueQ = assets.filter((a) => serviceFlag(a) === "due");
  const overdue = assets.filter((a) => serviceFlag(a) === "overdue");

  const [name, setName] = useState("");
  const [newKind, setNewKind] = useState<AssetKind>("Equipment");
  const [newBranch, setNewBranch] = useState("mil");
  const [value, setValue] = useState("");
  const [service, setService] = useState("");

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi label="Book value" value={euro(assets.reduce((s, a) => s + a.value, 0))} sub={`${assets.length} assets · ${new Set(assets.map((a) => a.branchId)).size} branches`} />
        {(["Property", "IT"] as const).map((k) => <Kpi key={k} label={k} value={euro(assets.filter((a) => a.kind === k).reduce((s, a) => s + a.value, 0))} sub={`${assets.filter((a) => a.kind === k).length} items`} />)}
        <Kpi label={`Services · ${currentQuarter}`} value={`${dueQ.length}`} sub="still to do" tone="var(--watch)" />
        <Kpi label="Services overdue" value={`${overdue.length}`} sub={overdue.length ? overdue.map((a) => cityOf(a.branchId)).join(" · ") : "none"} tone={overdue.length ? "var(--delayed)" : undefined} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ViewToggle value={view} onChange={setView} />
        <div role="radiogroup" aria-label="Kind" className="flex flex-wrap border border-line p-0.5">
          {(["All", ...assetKinds] as const).map((k) => (
            <button key={k} role="radio" aria-checked={kind === k} onClick={() => { haptic("selection"); setKind(k); }}
              className={`hud-label px-2.5 py-1.5 ${kind === k ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>{k}</button>
          ))}
        </div>
        <div className="w-40"><BranchSelect value={branch} onChange={setBranch} all /></div>
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_20rem]">
        {view === "branch" ? (
          <section className="space-y-2">
            <SectionLabel code="01">By branch · {list.length} · {euro(list.reduce((s, a) => s + a.value, 0))}</SectionLabel>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {companyBranches.filter((b) => branch === "all" || b.id === branch).map((b) => {
                const mine = list.filter((a) => a.branchId === b.id);
                const flags = mine.filter((a) => serviceFlag(a));
                return (
                  <section key={b.id} className="glass space-y-3 p-4" aria-label={`${b.city} assets`}>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-lg font-semibold uppercase tracking-[0.1em]">{b.city}</span>
                      <StatusPill status={branchStatus[b.status]} text={b.status} />
                      <span className="num ml-auto">{euro(mine.reduce((s, a) => s + a.value, 0))}</span>
                    </div>
                    <p className="hud-label text-label-3">
                      {mine.length} asset{mine.length === 1 ? "" : "s"}
                      {assetKinds.filter((k) => mine.some((a) => a.kind === k)).map((k) => ` · ${mine.filter((a) => a.kind === k).length} ${k}`)}
                      {flags.length > 0 && <span className="text-watch"> · {flags.length} service{flags.length === 1 ? "" : "s"} to do</span>}
                    </p>
                    {mine.length === 0 ? <p className="text-sm text-label-3">No {kind === "All" ? "" : `${kind} `}assets registered here.</p> : (
                      <ul className="divide-y divide-separator border-y border-line">
                        {mine.map((a) => <AssetRow key={a.id} a={a} lit={hash === a.id} compact />)}
                      </ul>
                    )}
                    <Responsible branchId={b.id} procIds={KEEPERS} agents={agents} ops={ops} />
                    <button onClick={() => { setNewBranch(b.id); document.getElementById("add-asset")?.scrollIntoView({ block: "center" }); }} className="hud-label text-live">+ Add asset in {b.city}</button>
                  </section>
                );
              })}
            </div>
          </section>
        ) : (
          <section className="space-y-2">
            <SectionLabel code="01">Register · {list.length} · {euro(list.reduce((s, a) => s + a.value, 0))}</SectionLabel>
            <ul className="glass divide-y divide-separator">
              {list.map((a) => <AssetRow key={a.id} a={a} lit={hash === a.id} />)}
            </ul>
          </section>
        )}
        <form id="add-asset" onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          haptic("success");
          addAsset({ kind: newKind, name: name.trim(), branchId: newBranch, value: Number(value) || 0, acquired: asOf, nextService: service || undefined, status: "In use" });
          setName(""); setValue(""); setService("");
        }} className="glass live grid grid-cols-2 gap-3 self-start p-4 xl:sticky xl:top-14">
          <p className="hud-label col-span-2 text-live">Add asset · {cityOf(newBranch)}</p>
          <div className="col-span-2"><Field label="Name"><input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Conference room display" className={inp} /></Field></div>
          <Field label="Kind">
            <select value={newKind} onChange={(e) => setNewKind(e.target.value as AssetKind)} className={inp}>{assetKinds.map((k) => <option key={k}>{k}</option>)}</select>
          </Field>
          <Field label="Branch"><BranchSelect value={newBranch} onChange={setNewBranch} /></Field>
          <Field label="Value · EUR"><input type="number" min={0} value={value} onChange={(e) => setValue(e.target.value)} className={inp} /></Field>
          <Field label="Next service"><input type="date" value={service} min={asOf} onChange={(e) => setService(e.target.value)} className={inp} /></Field>
          <button type="submit" className="hud-label col-span-2 bg-live py-2.5 font-bold text-black">Add · records on Business journey</button>
        </form>
      </div>
    </div>
  );
}

function AssetRow({ a, lit, compact }: { a: Asset; lit: boolean; compact?: boolean }) {
  const flag = serviceFlag(a);
  const service = a.nextService && <> · service <span className={flag === "overdue" ? "text-delayed" : flag === "due" ? "text-watch" : ""}>{shortDate(a.nextService)}{a.nextService >= asOf ? ` (in ${daysUntil(a.nextService)} d)` : " · overdue"}</span></>;
  if (compact) {
    return (
      <li id={`asset-${a.id}`} className={`scroll-mt-24 space-y-1 px-1 py-2.5 ${lit ? "bg-live/10" : ""}`}>
        <p className="flex items-baseline gap-3"><span className="min-w-0 flex-1 font-semibold">{a.name}</span><span className="num shrink-0">{euro(a.value)}</span></p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="hud-label min-w-0 flex-1 text-label-3">{a.kind} · since {a.acquired.slice(0, 4)}{service}</span>
          <StatusPill status={assetStatus[a.status]} text={a.status} />
        </p>
      </li>
    );
  }
  return (
    <li id={`asset-${a.id}`} className={`flex scroll-mt-24 flex-wrap items-center gap-3 px-3 py-2.5 ${lit ? "bg-live/10" : ""}`}>
      <span className="hud-label w-16 text-label-3">{a.kind}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{a.name}</span>
        <span className="hud-label block text-label-3">
          {cityOf(a.branchId)} · since {a.acquired.slice(0, 4)}{service}
        </span>
      </span>
      <span className="num">{euro(a.value)}</span>
      <StatusPill status={assetStatus[a.status]} text={a.status} />
    </li>
  );
}
