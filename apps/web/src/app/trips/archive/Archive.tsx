"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import { Archive as ArchiveIcon, Check, ChevronDown, ExternalLink, FileJson, Flag, Printer } from "lucide-react";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import {
  archived as initialArchived, bags, closeOut, items, returnDefaults, rewards as initialRewards,
  type ArchivedTrip, type ReturnStatus, type RewardLine, type RewardStatus,
} from "@/lib/pack";
import { euro, percent } from "@/lib/format";
import { medications } from "@/lib/declarations";
import { estimate } from "@/lib/data";
import { useNow } from "@/components/hud";
import { incidentTotals, isCash, ledger, liveWait, tripTotals, useTrip } from "@/lib/store";
import { incidentOf, isOpenIncident } from "@/lib/journey";
import { haptic } from "@/lib/haptics";
import TrainCheck from "./TrainCheck";
import ArtCheck from "./ArtCheck";

const returnOptions: ReturnStatus[] = ["Present", "Missing", "Damaged", "Left behind"];
const returnLevel = { Present: "onTime", Missing: "critical", Damaged: "delayed", "Left behind": "watch" } as const;
const rewardLevel = { Posted: "onTime", Pending: "watch", Missing: "critical" } as const;
const steps = ["Bag check", "Rewards check", "Close-out report"] as const;
type MedStatus = "Present" | "Used up" | "Missing" | "Damaged";
const medOptions: MedStatus[] = ["Present", "Used up", "Missing", "Damaged"];

function download(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

// Archive close-out and archived trips. Spec: product doc §5.13.
export default function Archive() {
  const { nodes, addNode, setArchived, rates, tripType, mountedAt, frozen, freeze, archived: tripArchived, pricing: pricingRates } = useTrip();
  const now = useNow(1000);
  const liveLedger = ledger(nodes, rates, tripType, liveWait(mountedAt, now));
  const timeLedger = tripArchived && frozen ? frozen : liveLedger;
  const totals = tripTotals(nodes, estimate);
  const peopleMet = nodes.filter((n) => n.type === "encounter" && n.state === "done").length;
  const [step, setStep] = useState<number | null>(null);
  const [returned, setReturned] = useState<Record<string, ReturnStatus>>(() => {
    const all: Record<string, ReturnStatus> = {};
    [...bags.map((b) => b.id), ...items.map((i) => i.id)].forEach((id) => (all[id] = returnDefaults[id] ?? "Present"));
    return all;
  });
  const [rewards, setRewards] = useState<RewardLine[]>(initialRewards);
  // Declared medications start unmarked: the archive cannot close clean until essential ones are marked.
  const [meds, setMeds] = useState<Record<string, { status: MedStatus | null; left: number }>>(
    () => Object.fromEntries(medications.map((m) => [m.id, { status: m.essential ? null : "Present", left: m.essential ? m.qty : 2 }])),
  );
  const [careUsed, setCareUsed] = useState("None");
  const [list, setList] = useState<ArchivedTrip[]>(initialArchived);
  const [open, setOpen] = useState<string | null>(null);
  const isArchived = list.some((t) => t.id === "ny");

  // Deep link: /trips/archive#close-out-1 … #close-out-3 opens that step.
  useEffect(() => {
    const t = setTimeout(() => {
      const m = window.location.hash.match(/^#close-out-([1-3])$/);
      if (m) setStep(Number(m[1]) - 1);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const exceptions = Object.entries(returned).filter(([, s]) => s !== "Present");
  const missing = exceptions.filter(([, s]) => s === "Missing");
  const unmarkedEssential = medications.filter((m) => m.essential && meds[m.id].status === null);
  // Unresolved incidents keep the trip out of a clean archive. Gate renames are status, not incidents.
  const openIncidents = nodes.filter(isOpenIncident);
  const inc = incidentTotals(nodes, pricingRates.rates, pricingRates.tripType);
  const missingMeds = medications.filter((m) => meds[m.id].status === "Missing");
  const rewardCounts = useMemo(
    () => rewards.reduce((c, r) => ({ ...c, [r.status]: (c[r.status] ?? 0) + 1 }), {} as Record<RewardStatus, number>),
    [rewards],
  );
  const nameOf = (id: string) => bags.find((b) => b.id === id)?.name ?? items.find((i) => i.id === id)?.name ?? id;
  const bagOf = (id: string) => bags.find((b) => b.id === (items.find((i) => i.id === id)?.bag ?? id));

  const report = {
    trip: "New York Summit", ...closeOut,
    bags: { checked: Object.keys(returned).length, exceptions: exceptions.map(([id, s]) => ({ item: nameOf(id), status: s })) },
    events: nodes.filter((n) => n.type === "event" && !n.deleted).map((n) => ({ title: n.title, kind: n.event?.kind, start: n.event?.start, end: n.event?.end, amount: n.event?.recorded ?? 0, payer: n.event?.payer, people: n.event?.people, receipt: n.event?.receipt })),
    timeCost: { nonCash: timeLedger.time, minutes: timeLedger.waitMin, cash: timeLedger.cash, note: "Time is awareness, never billed" },
    medical: { medications: medications.map((m) => ({ name: m.name, status: meds[m.id].status ?? "Unmarked", left: meds[m.id].left })), careUsed },
    rewards: rewards.map(({ segment, card, program, expected, status }) => ({ segment, card, program, expected, status })),
  };

  const archive = () => {
    haptic("success");
    // Archive writes its findings to the Journey Timeline, then freezes it.
    missing.forEach(([id]) => addNode({
      type: "incident", title: `Missing: ${nameOf(id)}`, detail: `${bagOf(id)?.kind ?? ""} bag · insurance hand-off exported`,
      place: "JFK T1 security", coords: "40.6413N 073.7781W", source: "Archive · bag check", origin: "/trips/archive", phase: "close",
      incident: incidentOf("Bag", { payer: "Insurer", state: "Claim drafted", packDiff: true }),
    }));
    missingMeds.forEach((m) => addNode({
      type: "incident", title: `Medication missing: ${m.name}`, detail: `${m.bag}`, place: "Archive", coords: "—",
      source: "Archive · bag check", origin: "/trips/archive", phase: "close",
      incident: incidentOf("Medical", { payer: "Insurer", state: "Claim drafted", packDiff: true }),
    }));
    addNode({
      type: "milestone", title: "Trip archived", detail: `${exceptions.length} bag exceptions · ${(rewardCounts.Pending ?? 0) + (rewardCounts.Missing ?? 0)} rewards open`,
      place: "Archive", coords: "—", source: "Archive", origin: "/trips/archive", phase: "close",
    });
    // Both totals freeze here; later Profile rate changes do not rewrite this trip.
    freeze({ time: liveLedger.time, cash: liveLedger.cash, waitMin: liveLedger.waitMin, rates, tripType });
    setArchived(true);
    const trip: ArchivedTrip = {
      id: "ny", name: "New York Summit", route: closeOut.route, ended: "2026-10-06", spent: totals.spent,
      incidents: totals.incidents.length + missing.length + missingMeds.length, rewardsPending: (rewardCounts.Pending ?? 0) + (rewardCounts.Missing ?? 0),
      bagExceptions: exceptions.length, insuranceOpen: missing.length > 0,
    };
    setList((l) => [trip, ...l]);
    setStep(null);
    setOpen("ny");
  };

  const sorted = [...list].sort((a, b) => b.ended.localeCompare(a.ended));

  return (
    <div className="space-y-8">
      {!isArchived && step === null && (
        <Card live className="flex flex-wrap items-center gap-4">
          <ArchiveIcon className="text-live" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="hud-label text-live">Ready to archive · last segment complete</p>
            <p className="font-display text-2xl font-semibold uppercase tracking-wide">New York Summit</p>
            <p className="font-mono text-xs uppercase text-label-2">{closeOut.route} · {closeOut.dates}</p>
          </div>
          <button onClick={() => { haptic("selection"); setStep(0); }} className="hud-label bg-live px-4 py-2.5 font-bold text-black">
            Start close-out
          </button>
        </Card>
      )}

      {step !== null && (
        <section className="space-y-4" aria-label="Close-out">
          <ol className="grid grid-cols-3 gap-px border border-line bg-separator">
            {steps.map((s, i) => (
              <li key={s}>
                <button onClick={() => setStep(i)} aria-current={step === i ? "step" : undefined}
                  className={`hud-label flex w-full items-center gap-2 bg-black px-4 py-3 text-left ${step === i ? "text-live" : i < step ? "text-on-time" : "text-label-3"}`}>
                  <span className="num">{String(i + 1).padStart(2, "0")}</span> {s}
                  {i < step && <Check size={12} aria-hidden />}
                </button>
              </li>
            ))}
          </ol>

          {step === 0 && (
            <div className="space-y-4">
              <p className="text-sm text-label-2">Packed list against what is with you now. Missing items open an incident node, which is the insurance hand-off.</p>
              <div className="glass overflow-x-auto">
                <table className="w-full min-w-[42rem] text-left">
                  <thead>
                    <tr className="hud-label border-b border-separator text-label-3">
                      <th className="px-4 py-3 font-normal">Packed</th>
                      <th className="px-4 py-3 font-normal">Bag</th>
                      <th className="px-4 py-3 font-normal">Now</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-separator">
                    {bags.map((bag) => (
                      <Fragment key={bag.id}>
                        <ReturnRow id={bag.id} name={`${bag.kind}: ${bag.name}`} bag={bag.tag ?? bag.color} strong
                          value={returned[bag.id]} onChange={(s) => setReturned((r) => ({ ...r, [bag.id]: s }))} />
                        {items.filter((i) => i.bag === bag.id).map((i) => (
                          <ReturnRow key={i.id} id={i.id} name={`${i.qty}× ${i.name}`} bag={bag.kind} highValue={!!i.highValue}
                            value={returned[i.id]} onChange={(s) => setReturned((r) => ({ ...r, [i.id]: s }))} />
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="glass">
                <div className="flex flex-wrap items-center gap-3 border-b border-separator px-4 py-3">
                  <p className="hud-label text-label-2">Declared items · Medical</p>
                  <span className="hud-label text-label-3">Pets, kids gear and declared items are checked here too when present</span>
                </div>
                <ul className="divide-y divide-separator">
                  {medications.map((m) => {
                    const v = meds[m.id];
                    return (
                      <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">{m.qty}× {m.name}{m.essential && <StatusPill status="critical" text="Essential" />}</span>
                          {v.status === null && <span className="hud-label text-critical">Unmarked</span>}
                        </span>
                        <label className="hud-label flex items-center gap-1.5 text-label-3">
                          Left
                          <input type="number" min={0} max={m.qty} value={v.left} aria-label={`Quantity left of ${m.name}`}
                            onChange={(e) => setMeds((s) => ({ ...s, [m.id]: { ...s[m.id], left: Number(e.target.value) } }))}
                            className="num w-14 border border-line bg-black px-2 py-1 text-xs text-label outline-none focus:border-live" />
                        </label>
                        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={`Status of ${m.name}`}>
                          {medOptions.map((o) => (
                            <button key={o} role="radio" aria-checked={v.status === o}
                              onClick={() => { haptic(o === "Missing" ? "warning" : "selection"); setMeds((s) => ({ ...s, [m.id]: { ...s[m.id], status: o } })); }}
                              className={`hud-label border px-2 py-1 ${v.status === o ? (o === "Missing" || o === "Damaged" ? "border-critical bg-critical/10 text-critical" : "border-on-time bg-on-time/10 text-on-time") : "border-line text-label-3"}`}>
                              {o}
                            </button>
                          ))}
                        </div>
                      </li>
                    );
                  })}
                  <li className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <span>Care used during the trip</span>
                    <select value={careUsed} onChange={(e) => setCareUsed(e.target.value)} aria-label="Care used"
                      className="border border-line bg-black px-2 py-1 font-mono text-xs uppercase outline-none focus:border-live">
                      {["None", "Pharmacy", "Doctor visit", "Hospital"].map((o) => <option key={o}>{o}</option>)}
                    </select>
                  </li>
                </ul>
              </div>

              {missing.length + missingMeds.length > 0 && (
                <Card className="space-y-3 border-critical/40!" >
                  <p className="hud-label text-critical">Incident nodes opened · {missing.length + missingMeds.length}</p>
                  {missing.map(([id]) => (
                    <p key={id} className="font-mono text-xs uppercase">
                      06 Oct 17:05 · JFK T1 security · {bagOf(id)?.kind} bag · {nameOf(id)}
                    </p>
                  ))}
                  {missingMeds.map((m) => (
                    <p key={m.id} className="font-mono text-xs uppercase">Medication missing · {m.bag} · {m.name}</p>
                  ))}
                  <p className="text-sm text-label-2">The export carries the inventory, photos, serials, segment and partner references. Aether does not file the claim; your insurer or card benefit portal does.</p>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => window.print()} className="hud-label inline-flex items-center gap-1.5 border border-live/50 px-3 py-2 text-live">
                      <Printer size={12} aria-hidden /> Insurance PDF
                    </button>
                    <button onClick={() => download("insurance-handoff.json", { incidents: missing.map(([id]) => ({ item: nameOf(id), bag: bagOf(id)?.name, segment: "AZ 611 JFK → MXP", place: "JFK T1 security", time: "2026-10-06T17:05-04:00" })) })}
                      className="hud-label inline-flex items-center gap-1.5 border border-line px-3 py-2 text-label-2">
                      <FileJson size={12} aria-hidden /> JSON
                    </button>
                  </div>
                </Card>
              )}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <p className="text-sm text-label-2">Card used is what you tell Aether; no card data is stored. Aether reconciles your marks against partner confirmations. No points wallet, no redemption.</p>
              <div className="glass overflow-x-auto">
                <table className="w-full min-w-[52rem] text-left">
                  <thead>
                    <tr className="hud-label border-b border-separator text-label-3">
                      {["Segment", "Card used", "Program", "Expected", "Status", ""].map((h) => (
                        <th key={h} className="px-4 py-3 font-normal">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-separator">
                    {rewards.map((r, i) => (
                      <tr key={r.id}>
                        <td className="px-4 py-3">
                          <p>{r.segment}</p>
                          {r.paid > 0 && <p className="num text-xs text-label-3">{euro(r.paid)}</p>}
                        </td>
                        <td className="px-4 py-3">
                          <input aria-label={`Card used for ${r.segment}`} value={r.card}
                            onChange={(e) => setRewards((l) => l.map((x, j) => (j === i ? { ...x, card: e.target.value } : x)))}
                            className="w-36 border border-line bg-black px-2 py-1 font-mono text-xs outline-none focus:border-live" />
                        </td>
                        <td className="px-4 py-3 text-sm text-label-2">{r.program}</td>
                        <td className="num px-4 py-3 text-sm">{r.expected}</td>
                        <td className="px-4 py-3">
                          <select aria-label={`Status for ${r.segment}`} value={r.status}
                            onChange={(e) => setRewards((l) => l.map((x, j) => (j === i ? { ...x, status: e.target.value as RewardStatus } : x)))}
                            className="border bg-black px-2 py-1 font-mono text-xs uppercase outline-none"
                            style={{ color: `var(--${rewardLevel[r.status] === "onTime" ? "on-time" : rewardLevel[r.status]})`, borderColor: "var(--line)" }}>
                            {(["Posted", "Pending", "Missing"] as const).map((s) => <option key={s}>{s}</option>)}
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {r.status === "Missing" && (
                            <span className="hud-label inline-flex items-center gap-1 text-live" title="Opens the partner's own claim page">
                              Partner claim page <ExternalLink size={11} aria-hidden />
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <TrainCheck />
              <ArtCheck />
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-px border border-line bg-separator lg:grid-cols-4">
                <Fig label="Route" value={closeOut.route} small />
                <Fig label="Spent vs estimate" value={euro(totals.spent)} sub={`${percent(totals.variance)} vs ${euro(estimate)} · from timeline`} color="var(--watch)" />
                <Fig label="Aether fees" value={euro(closeOut.aetherFees)} />
                <Fig label="Delay cost" value={euro(closeOut.delayCost)} sub="value of time" color="var(--watch)" />
                <Fig label="Incidents" value={String(totals.incidents.length + missing.length + missingMeds.length)}
                  sub={`cash ${euro(inc.cash)} · time ${euro(inc.time)} (${inc.timeMin} min) · ${openIncidents.length} open`} />
                <Fig label="Bags" value={exceptions.length ? `${exceptions.length} exceptions` : "All present"}
                  sub={exceptions.map(([id, s]) => `${nameOf(id)}: ${s}`).join(" · ")} color={exceptions.length ? "var(--critical)" : "var(--on-time)"} />
                <Fig label="Rewards" value={`${rewardCounts.Posted ?? 0} posted`} sub={`${rewardCounts.Pending ?? 0} pending · ${rewardCounts.Missing ?? 0} missing`} />
                <Fig label="People met" value={String(peopleMet)} sub="encounter nodes" />
                <Fig label="Events" value={`${nodes.filter((n) => n.type === "event" && !n.deleted).length} events`}
                  sub={`Activities ${euro(nodes.filter((n) => n.category === "Activities" && isCash(n)).reduce((s, n) => s + (n.amount ?? 0), 0))} · ${nodes.filter((n) => n.parentEvent && !n.deleted).length} people · ${nodes.filter((n) => n.type === "event" && !n.deleted && n.event?.payer === "You" && (n.amount ?? 0) > 0 && !n.event.receipt).length} open receipts`} />
                <Fig label="Time cost · non-cash" value={euro(timeLedger.time)} sub={`${timeLedger.waitMin} min · frozen at archive`} color="var(--watch)" />
                <Fig label="Cash · in-trip" value={euro(timeLedger.cash)} sub="food, transport, fees, incidents" />
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => window.print()} className="hud-label inline-flex items-center gap-1.5 border border-live/50 px-3 py-2 text-live">
                  <Printer size={12} aria-hidden /> Export PDF
                </button>
                <button onClick={() => download("new-york-summit-closeout.json", report)} className="hud-label inline-flex items-center gap-1.5 border border-line px-3 py-2 text-label-2">
                  <FileJson size={12} aria-hidden /> Export JSON
                </button>
                <button onClick={archive} disabled={unmarkedEssential.length > 0 || openIncidents.length > 0}
                  className="hud-label ml-auto inline-flex items-center gap-1.5 bg-live px-4 py-2 font-bold text-black disabled:bg-inset disabled:text-label-3">
                  <ArchiveIcon size={12} aria-hidden /> Archive trip
                </button>
              </div>
              {openIncidents.length > 0 && (
                <p className="flex flex-wrap items-center gap-2 border border-critical/40 bg-critical/5 px-3 py-2 text-sm text-critical">
                  Cannot close clean: {openIncidents.length} unresolved incident{openIncidents.length > 1 ? "s" : ""} ({openIncidents.map((n) => n.title).join(", ")}).
                  <Link href={`/trips/incidents#incident-${openIncidents[0].id}`} className="hud-label text-live">Resolve in the incident log</Link>
                </p>
              )}
              {unmarkedEssential.length > 0 && (
                <p className="flex flex-wrap items-center gap-2 border border-critical/40 bg-critical/5 px-3 py-2 text-sm text-critical">
                  Cannot close clean: {unmarkedEssential.map((m) => m.name).join(", ")} (essential medication) is unmarked.
                  <button onClick={() => setStep(0)} className="hud-label text-live">Mark it in Bag check</button>
                </p>
              )}
              <p className="font-mono text-[11px] uppercase text-label-3">After archiving the trip is read-only, except notes and late reward updates.</p>
            </div>
          )}

          {step < 2 && (
            <div className="flex justify-between">
              <button onClick={() => setStep(step === 0 ? null : step - 1)} className="hud-label border border-line px-3 py-2 text-label-2">
                {step === 0 ? "Cancel" : "Back"}
              </button>
              <button onClick={() => { haptic("selection"); setStep(step + 1); }} className="hud-label bg-live px-4 py-2 font-bold text-black">
                Next: {steps[step + 1]}
              </button>
            </div>
          )}
        </section>
      )}

      <section className="space-y-3">
        <SectionLabel code="AR">Archived trips</SectionLabel>
        <div className="glass overflow-x-auto">
          <table className="w-full min-w-[46rem] text-left">
            <thead>
              <tr className="hud-label border-b border-separator text-label-3">
                {["Trip", "Ended", "Spent", "Incidents", "Rewards pending", "Bag exceptions", ""].map((h) => (
                  <th key={h} className="px-4 py-3 font-normal">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-separator">
              {sorted.map((t) => {
                const flagged = t.rewardsPending > 0 || t.insuranceOpen;
                return (
                  <Fragment key={t.id}>
                    <tr className="cursor-pointer hover:bg-white/[0.03]" onClick={() => setOpen(open === t.id ? null : t.id)}>
                      <td className="px-4 py-3">
                        <p className="flex items-center gap-2 font-semibold">
                          {flagged && <Flag size={12} className="text-watch" aria-label="Needs attention" />}
                          {t.name}
                        </p>
                        <p className="font-mono text-[11px] uppercase text-label-3">{t.route}</p>
                      </td>
                      <td className="num px-4 py-3 text-sm">{t.ended}</td>
                      <td className="num px-4 py-3 text-sm">{euro(t.spent)}</td>
                      <td className="num px-4 py-3 text-sm">{t.incidents}</td>
                      <td className={`num px-4 py-3 text-sm ${t.rewardsPending ? "text-watch" : "text-label-3"}`}>{t.rewardsPending}</td>
                      <td className={`num px-4 py-3 text-sm ${t.bagExceptions ? "text-critical" : "text-label-3"}`}>{t.bagExceptions}</td>
                      <td className="px-4 py-3 text-right">
                        <button aria-expanded={open === t.id} aria-label={`Open ${t.name}`}><ChevronDown size={16}
                          className={`text-label-3 transition-transform ${open === t.id ? "rotate-180" : ""}`} /></button>
                      </td>
                    </tr>
                    {open === t.id && (
                      <tr>
                        <td colSpan={7} className="bg-white/[0.015] px-4 py-4">
                          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                            <Card className="space-y-1">
                              <p className="hud-label text-label-3">Frozen timeline</p>
                              <p className="text-sm">Read-only Journey Timeline with branches and nodes.</p>
                              <Link href={t.id === "ny" ? "/trips/journey" : "/trips/journey#view=completed"} className="hud-label text-live">Open timeline →</Link>
                            </Card>
                            <Card className="space-y-1">
                              <p className="hud-label text-label-3">Pack vs return</p>
                              <p className="text-sm">{t.bagExceptions ? `${t.bagExceptions} exception${t.bagExceptions > 1 ? "s" : ""}` : "Everything returned"}</p>
                              {t.insuranceOpen && <StatusPill status="watch" text="Insurance export open" />}
                            </Card>
                            <Card className="space-y-1">
                              <p className="hud-label text-label-3">Report</p>
                              <p className="text-sm">{euro(t.spent)} · {t.incidents} incidents · {t.rewardsPending} rewards pending</p>
                              {flagged && (
                                <button onClick={() => setList((l) => l.map((x) => (x.id === t.id ? { ...x, rewardsPending: 0, insuranceOpen: false } : x)))}
                                  className="hud-label text-live">Clear flag</button>
                              )}
                            </Card>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="font-mono text-[11px] uppercase text-label-3">Completed trips only · sorted by end date · a flag stays until pending rewards or an open insurance export are cleared</p>
      </section>
    </div>
  );
}

function ReturnRow({ id, name, bag, value, onChange, strong, highValue }: {
  id: string; name: string; bag: string; value: ReturnStatus; onChange: (s: ReturnStatus) => void; strong?: boolean; highValue?: boolean;
}) {
  return (
    <tr className={strong ? "bg-white/[0.02]" : ""}>
      <td className={`px-4 py-2.5 ${strong ? "font-semibold" : "pl-8"}`}>
        {name}
        {highValue && <span className="hud-label ml-2 text-live">High value</span>}
      </td>
      <td className="px-4 py-2.5 font-mono text-[11px] uppercase text-label-3">{bag}</td>
      <td className="px-4 py-2.5">
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={`Return status for ${name}`}>
          {returnOptions.map((s) => {
            const on = value === s;
            const color = `var(--${returnLevel[s] === "onTime" ? "on-time" : returnLevel[s]})`;
            return (
              <button key={`${id}-${s}`} role="radio" aria-checked={on} onClick={() => { haptic(s === "Missing" ? "warning" : "selection"); onChange(s); }}
                className="hud-label border px-2 py-1"
                style={on ? { color, borderColor: color, background: `color-mix(in srgb, ${color} 12%, transparent)` } : { color: "var(--label-3)", borderColor: "var(--line)" }}>
                {s}
              </button>
            );
          })}
        </div>
      </td>
    </tr>
  );
}

function Fig({ label, value, sub, color, small }: { label: string; value: string; sub?: string; color?: string; small?: boolean }) {
  return (
    <div className="bg-black p-4">
      <p className="hud-label text-label-3">{label}</p>
      <p className={`num ${small ? "text-sm" : "text-xl"}`} style={{ color }}>{value}</p>
      {sub && <p className="font-mono text-[10px] uppercase text-label-2">{sub}</p>}
    </div>
  );
}
