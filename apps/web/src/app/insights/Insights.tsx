"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronRight, Globe } from "lucide-react";
import { useNow } from "@/components/hud";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import { estimate } from "@/lib/data";
import { euro, percent } from "@/lib/format";
import { buffer, tripGaps } from "@/lib/gaps";
import { history, type ClaimStatus } from "@/lib/history";
import { compute, defaultScope, hm, inScope, liveRecord, TIGHT_MIN, VARIANCE_OK, type Scope, type TripRecord } from "@/lib/insights";
import { closeOut, rewards as liveRewards, type RewardStatus } from "@/lib/pack";
import { haptic } from "@/lib/haptics";
import { ledger, liveWait, useTrip } from "@/lib/store";
import { useLens } from "@/lib/lens";
import { isOpenIncident } from "@/lib/journey";
import type { Status } from "@/lib/data";

const bucketMeta = {
  fares: { label: "Fares", color: "var(--accent)" },
  hotels: { label: "Hotels", color: "var(--info)" },
  activities: { label: "Activities", color: "#d4a373" },
  cash: { label: "In-trip cash", color: "#30b0c7" },
  fees: { label: "Aether fees", color: "var(--label-3)" },
} as const;

const causeColor = { Carrier: "var(--delayed)", Connection: "var(--watch)", "Self-chosen": "var(--info)" } as const;
const modeMeta = {
  flight: { label: "Flights", color: "var(--accent)" },
  train: { label: "Trains", color: "var(--on-time)" },
  car: { label: "Cars", color: "#af52de" },
  hotel: { label: "Hotel nights", color: "var(--info)" },
} as const;
const claimStatus: Record<ClaimStatus, Status> = { Open: "watch", Approved: "info", Paid: "onTime", Declined: "critical" };
const rewardStatus: Record<RewardStatus, Status> = { Posted: "onTime", Pending: "watch", Missing: "critical" };

// Insights: money, time, recovery, efficiency, patterns and carbon, each with its inputs. Spec: product doc §5.8.
// The Personal / Business view sets the trip type (Leisure / Work); the scope resets when the view changes.
export default function Insights() {
  const { lens } = useLens();
  return <InsightsIn key={lens} type={lens === "business" ? "Work" : "Leisure"} />;
}

function InsightsIn({ type }: { type: Scope["type"] }) {
  const { nodes, pricing, archived, mountedAt } = useTrip();
  const now = useNow(1000);
  const [scope, setScope] = useState<Scope>({ ...defaultScope, type });

  const lines = ledger(nodes, pricing.rates, pricing.tripType, liveWait(mountedAt, now)).lines;
  const live = liveRecord({
    nodes, lines, estimate, fees: closeOut.aetherFees, rewards: liveRewards, rates: pricing.rates, type: pricing.tripType,
    gaps: tripGaps.filter((g) => g.kind !== "overnight").map((g) => buffer(g)), archived,
  });
  const all: TripRecord[] = [live, ...history.map((t) => ({ ...t, live: false }))];
  const trips = inScope(all, scope);
  const x = compute(trips);
  const set = (patch: Partial<Scope>) => { haptic("selection"); setScope((s) => ({ ...s, ...patch })); };

  return (
    <div className="space-y-8">
      <ScopeBar scope={scope} set={set} trips={all} count={trips.length} />

      {nodes.some(isOpenIncident) && (
        <Link href="/trips/incidents" role="status"
          className="flex flex-wrap items-center gap-3 border border-critical/40 bg-critical/5 px-4 py-2.5 text-sm hover:bg-critical/10">
          <span className="hud-label text-critical">Flag</span>
          {nodes.filter(isOpenIncident).length} unresolved incident{nodes.filter(isOpenIncident).length > 1 ? "s" : ""} on New York Summit · resolve with a disposition before a clean archive
          <span className="hud-label ml-auto text-live">Incident log →</span>
        </Link>
      )}

      {trips.length === 0 ? (
        <Card><p className="text-sm text-label-2">No trips match this scope.</p></Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile href="#money" label="Spend" value={euro(x.money.spent)}
              sub={x.money.committed ? `incl. ${euro(x.money.committed)} committed, not yet archived` : `${percent(x.money.variance)} vs estimate`} />
            <Tile href="#time" label="Delay cost" value={euro(x.time.cost)} color="var(--delayed)" sub={`${hm(x.time.waitMin)} of waits · non-cash`} />
            <Tile href="#recovery" label="Open claims" value={euro(x.recovery.refundableOpen + x.recovery.claimable)} color="var(--watch)"
              sub={`${euro(x.recovery.paid)} already paid out`} />
            <Tile href="#efficiency" label="Efficiency" value={x.efficiency.score === null ? "—" : `${x.efficiency.score}`} unit="/100" color="var(--on-time)"
              sub={`4 inputs · ${x.efficiency.closed} closed trips`} />
          </div>

          <Money x={x} />
          <Time x={x} />
          <Recovery x={x} />
          <Efficiency x={x} />
          <Patterns x={x} />
          <Carbon x={x} />
        </>
      )}

      <AtlasLink />
    </div>
  );
}

type X = ReturnType<typeof compute>;

function ScopeBar({ scope, set, trips, count }: { scope: Scope; set: (p: Partial<Scope>) => void; trips: TripRecord[]; count: number }) {
  return (
    <div className="flex flex-wrap items-center gap-3" aria-label="Scope">
      <Segmented label="Year" options={["All", "2026", "2025"] as const} value={scope.year} onChange={(year) => set({ year, trip: "all" })} />
      <Segmented label="Rate" options={["All", "Work", "Leisure"] as const} value={scope.type} onChange={(type) => set({ type, trip: "all" })} />
      <label className="hud-label flex items-center gap-2 border border-line px-2 py-1.5 text-label-2">
        Trip
        <select value={scope.trip} onChange={(e) => set({ trip: e.target.value })} className="bg-black font-mono text-xs uppercase text-label outline-none">
          <option value="all">All trips</option>
          {trips.map((t) => <option key={t.id} value={t.id}>{t.name}{t.live ? " · live" : ""}</option>)}
        </select>
      </label>
      <button onClick={() => set({ archivedOnly: !scope.archivedOnly })} aria-pressed={scope.archivedOnly}
        className={`hud-label border px-2 py-1.5 ${scope.archivedOnly ? "border-live/50 bg-live/15 text-live" : "border-line text-label-2 hover:text-label"}`}>
        Archived only
      </button>
      <span className="hud-label ml-auto text-label-3">{count} trip{count === 1 ? "" : "s"} in scope</span>
    </div>
  );
}

function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: readonly T[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex border border-line p-0.5">
      <span className="hud-label self-center px-2 text-label-3">{label}</span>
      {options.map((o) => (
        <button key={o} role="radio" aria-checked={value === o} onClick={() => onChange(o)}
          className={`hud-label px-2.5 py-1 ${value === o ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>
          {o}
        </button>
      ))}
    </div>
  );
}

function Tile({ href, label, value, unit, sub, color = "var(--label)" }: { href: string; label: string; value: string; unit?: string; sub: string; color?: string }) {
  return (
    <a href={href} className="glass block p-4 hover:brightness-110">
      <p className="hud-label text-label-2">{label}</p>
      <p className="flex items-baseline gap-1">
        <span className="num text-3xl font-medium" style={{ color }}>{value}</span>
        {unit && <span className="text-sm text-label-2">{unit}</span>}
      </p>
      <p className="mt-1 font-mono text-[11px] leading-snug text-label-3">{sub}</p>
    </a>
  );
}

// One horizontal stacked bar with a legend; parts never mixed into a single charge.
function Stack({ parts, total, unit = (v: number) => euro(v) }: { parts: { label: string; value: number; color: string }[]; total: number; unit?: (v: number) => string }) {
  return (
    <div className="space-y-3">
      <div className="flex h-3 w-full overflow-hidden bg-inset" role="img" aria-label={parts.map((p) => `${p.label} ${unit(p.value)}`).join(", ")}>
        {parts.filter((p) => p.value > 0).map((p) => (
          <span key={p.label} style={{ width: `${(p.value / Math.max(total, 1)) * 100}%`, background: p.color }} />
        ))}
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-1.5">
        {parts.map((p) => (
          <div key={p.label} className="flex items-center gap-2">
            <span className="size-2 shrink-0" style={{ background: p.color }} aria-hidden />
            <dt className="hud-label text-label-2">{p.label}</dt>
            <dd className="num text-sm">{unit(p.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Money({ x }: { x: X }) {
  const m = x.money;
  return (
    <section id="money" className="scroll-mt-16 space-y-3">
      <SectionLabel code="IN-01">Money</SectionLabel>
      <Card className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="hud-label text-label-2">Where it went</p>
          <p className="num text-sm">{euro(m.spent)} <span className="text-label-3">vs {euro(m.estimate)} estimate · {percent(m.variance)}</span></p>
        </div>
        <Stack total={m.spent} parts={m.buckets.map((b) => ({ label: bucketMeta[b.key].label, value: b.value, color: bucketMeta[b.key].color }))} />
      </Card>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Card>
          <p className="hud-label text-label-2">Cash</p>
          <p className="num text-2xl">{euro(m.cash)}</p>
          <p className="font-mono text-[11px] text-label-3">Food, water, transport, fees and incident spend during trips</p>
        </Card>
        <Card>
          <p className="hud-label text-label-2">Time cost · non-cash</p>
          <p className="num text-2xl text-delayed">{euro(x.time.cost)}</p>
          <p className="font-mono text-[11px] text-label-3">Waits and delays × profile rate, frozen per trip at archive</p>
        </Card>
        <Card>
          <p className="hud-label text-label-2">Together · awareness only</p>
          <p className="num text-2xl text-label-2">{euro(m.cash + x.time.cost)}</p>
          <p className="font-mono text-[11px] text-label-3">Aether never bills the time cost</p>
        </Card>
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[520px] text-sm">
          <caption className="hud-label px-4 pt-3 text-left text-label-2">Estimate vs actual, per trip · on budget within ±{VARIANCE_OK * 100}%</caption>
          <thead>
            <tr className="hud-label text-label-3">
              <th className="px-4 py-2 text-left font-normal">Trip</th>
              <th className="px-4 py-2 text-right font-normal">Estimate</th>
              <th className="px-4 py-2 text-right font-normal">Actual</th>
              <th className="px-4 py-2 text-right font-normal">Variance</th>
            </tr>
          </thead>
          <tbody>
            {m.rows.map((r) => {
              const v = Math.abs(r.variance);
              const status: Status = v <= 0.05 ? "onTime" : v <= 0.15 ? "watch" : "delayed";
              return (
                <tr key={r.id} className="border-t border-separator">
                  <td className="px-4 py-2">
                    {r.name}
                    {r.live && <span className="hud-label ml-2 border border-live/40 px-1 text-live">Committed · not yet archived</span>}
                  </td>
                  <td className="num px-4 py-2 text-right text-label-2">{euro(r.estimate)}</td>
                  <td className="num px-4 py-2 text-right">{euro(r.actual)}</td>
                  <td className="px-4 py-2 text-right"><StatusPill status={status} text={percent(r.variance)} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </section>
  );
}

function Time({ x }: { x: X }) {
  const t = x.time;
  const maxCost = Math.max(...t.causes.map((c) => c.cost), 1);
  const bufferTotal = t.buffer.used + t.buffer.idle;
  return (
    <section id="time" className="scroll-mt-16 space-y-3">
      <SectionLabel code="IN-02">Time</SectionLabel>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1.3fr_1fr]">
        <Card className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="hud-label text-label-2">Delay cost by cause</p>
            <p className="num text-sm">{hm(t.waitMin)} <span className="text-label-3">→</span> <span className="text-delayed">{euro(t.cost)}</span></p>
          </div>
          <ul className="space-y-3">
            {t.causes.map((c) => (
              <li key={c.cause} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="hud-label text-label">{c.cause}</span>
                  <span className="num text-xs text-label-2">{hm(c.minutes)} · <span className="text-label">{euro(c.cost)}</span></span>
                </div>
                <div className="h-1.5 bg-inset"><div className="h-full" style={{ width: `${(c.cost / maxCost) * 100}%`, background: causeColor[c.cause] }} /></div>
              </li>
            ))}
          </ul>
          <p className="font-mono text-[11px] leading-snug text-label-3">
            Minutes × each trip&apos;s rate (work, leisure, or night 22:00–07:00), frozen at archive. Scheduled flight time ({hm(t.scheduledFlightMin)}) is never counted as delay.
          </p>
        </Card>

        <Card className="space-y-4">
          <p className="hud-label text-label-2">Free-time buffer, closed trips</p>
          {bufferTotal === 0 ? (
            <p className="text-sm text-label-2">Buffers count at close-out.</p>
          ) : (
            <Stack total={bufferTotal} unit={hm} parts={[
              { label: "Used", value: t.buffer.used, color: "var(--on-time)" },
              { label: "Idle", value: t.buffer.idle, color: "var(--label-3)" },
            ]} />
          )}
          <p className="hud-label text-label-2">Largest waits</p>
          <ul className="space-y-1.5">
            {[...t.waits].sort((a, b) => b.cost - a.cost).slice(0, 4).map((w, i) => (
              <li key={i} className="flex items-baseline gap-2 text-sm">
                <span className="size-1.5 shrink-0" style={{ background: causeColor[w.cause] }} aria-hidden />
                <span className="min-w-0 flex-1 truncate">{w.label} <span className="text-label-3">· {w.trip}</span></span>
                <span className="num text-xs text-label-2">{w.minutes}m · {euro(w.cost)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </section>
  );
}

function Recovery({ x }: { x: X }) {
  const r = x.recovery;
  return (
    <section id="recovery" className="scroll-mt-16 space-y-3">
      <SectionLabel code="IN-03">Claims and rewards</SectionLabel>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Figure label="Refundable, still open" value={euro(r.refundableOpen)} color="var(--watch)" />
        <Figure label="Claimable (EU261, insurance, card)" value={euro(r.claimable)} color="var(--watch)" />
        <Figure label="Already paid out" value={euro(r.paid)} color="var(--on-time)" />
        <Figure label="Declined" value={euro(r.declined)} color="var(--label-2)" />
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Card className="space-y-2">
          <p className="hud-label text-label-2">Claims</p>
          {r.claims.length === 0 && <p className="text-sm text-label-2">No claims in scope.</p>}
          <ul className="divide-y divide-separator">
            {r.claims.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{c.label}</p>
                  <p className="font-mono text-[11px] text-label-3">{c.kind} · {c.payer} · {c.trip}</p>
                </div>
                <span className="num text-sm">{euro(c.amount)}</span>
                <StatusPill status={claimStatus[c.status]} text={c.status} />
              </li>
            ))}
          </ul>
          <p className="font-mono text-[11px] text-label-3">Aether prepares the claim pack; the airline, insurer or card portal decides and pays.</p>
        </Card>

        <Card className="space-y-3">
          <p className="hud-label text-label-2">Miles and points</p>
          {x.rewards.totals.map((u) => (
            <div key={u.unit} className="flex flex-wrap items-center gap-2">
              <span className="hud-label w-24 text-label">{u.unit}</span>
              {u.byStatus.filter((b) => b.amount > 0).map((b) => (
                <StatusPill key={b.status} status={rewardStatus[b.status]} text={`${b.status} ${b.amount.toLocaleString("en-IE")}`} />
              ))}
            </div>
          ))}
          <p className="hud-label pt-2 text-label-2">Card benefits unused · ≈ {euro(x.rewards.benefitsUnused)}</p>
          <ul className="space-y-1.5">
            {x.rewards.benefits.map((b) => (
              <li key={b.benefit} className="flex items-baseline gap-2 text-sm">
                <span className="min-w-0 flex-1">{b.benefit} <span className="text-label-3">· {b.card}</span></span>
                <span className="font-mono text-[11px] text-label-2">{b.left}</span>
              </li>
            ))}
          </ul>
          <Link href="/trips/archive#close-out-2" className="hud-label inline-block text-live">Rewards check →</Link>
        </Card>
      </div>
    </section>
  );
}

function Figure({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <Card>
      <p className="hud-label text-label-2">{label}</p>
      <p className="num text-2xl" style={{ color }}>{value}</p>
    </Card>
  );
}

function Efficiency({ x }: { x: X }) {
  const e = x.efficiency;
  return (
    <section id="efficiency" className="scroll-mt-16 space-y-3">
      <SectionLabel code="IN-04">Efficiency</SectionLabel>
      <Card className="space-y-4">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <p className="num text-4xl text-on-time">{e.score ?? "—"}<span className="text-base text-label-2">/100</span></p>
          <p className="font-mono text-xs text-label-2">= 100 × average of the four inputs below, over closed trips. A live trip joins at archive.</p>
        </div>
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {e.inputs.map((i) => (
            <li key={i.key} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="hud-label text-label">{i.key}</span>
                <span className="num text-sm">{i.value === null ? "—" : `${Math.round(i.value * 100)}%`}</span>
              </div>
              <div className="h-1.5 bg-inset"><div className="h-full bg-on-time" style={{ width: `${(i.value ?? 0) * 100}%` }} /></div>
              <p className="font-mono text-[11px] text-label-3">{i.detail}</p>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

function Patterns({ x }: { x: X }) {
  const p = x.patterns;
  const lists = [
    { title: "Routes", items: p.routes },
    { title: "Airlines", items: p.airlines },
    { title: "Hotels", items: p.hotels },
    { title: "Stations", items: p.stations },
  ];
  return (
    <section id="patterns" className="scroll-mt-16 space-y-3">
      <SectionLabel code="IN-05">Patterns that repeat</SectionLabel>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {lists.map((l) => (
          <Card key={l.title} className="space-y-2">
            <p className="hud-label text-label-2">Top {l.title.toLowerCase()}</p>
            {l.items.length === 0 ? <p className="text-sm text-label-3">None</p> : (
              <ol className="space-y-1">
                {l.items.map((i) => (
                  <li key={i.name} className="flex items-baseline gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate">{i.name}</span>
                    <span className="num text-xs text-label-2">×{i.count}</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
        <Card className="space-y-1">
          <p className="hud-label text-label-2">Tight connections</p>
          <p className="num text-2xl text-watch">{p.tight.count}<span className="text-base text-label-2"> of {p.tight.total}</span></p>
          <p className="font-mono text-[11px] text-label-3">Gaps with buffer under {TIGHT_MIN} min after the walk</p>
        </Card>
        <Card className="space-y-2">
          <p className="hud-label text-label-2">Pack exceptions at close-out</p>
          <ul className="grid grid-cols-2 gap-1">
            {p.pack.map((k) => (
              <li key={k.key} className="flex items-baseline justify-between gap-2 text-sm">
                <span className="capitalize text-label-2">{k.key}</span>
                <span className={`num ${k.count ? "text-delayed" : "text-label-3"}`}>{k.count}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="space-y-2">
          <p className="hud-label text-label-2">Events · {p.peoplePerTrip.toFixed(1)} people met per trip</p>
          <ul className="flex flex-wrap gap-1.5">
            {p.events.map((e) => <li key={e.name} className="hud-label border border-line px-1.5 py-0.5 text-label-2">{e.name} ×{e.count}</li>)}
          </ul>
        </Card>
        <Card className="space-y-2">
          <p className="hud-label text-label-2">Left from · home MXP / LIN</p>
          <ul className="space-y-1">
            {p.departures.map((d) => (
              <li key={d.name} className="flex items-baseline gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{d.name}</span>
                {!d.home && <span className="hud-label text-watch">not home</span>}
                <span className="num text-xs text-label-2">×{d.count}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </section>
  );
}

function Carbon({ x }: { x: X }) {
  const c = x.carbon;
  return (
    <section id="carbon" className="scroll-mt-16 space-y-3">
      <SectionLabel code="IN-06">Carbon</SectionLabel>
      <Card className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="num text-2xl text-carbon">{(c.kg / 1000).toFixed(2)} t <span className="text-sm text-label-2">CO₂e</span></p>
          <p className="num text-sm text-label-2">{Math.round(c.perDay)} kg per day abroad · {c.days} days</p>
        </div>
        <Stack total={c.kg} unit={(v) => `${Math.round(v).toLocaleString("en-IE")} kg`}
          parts={c.modes.map((m) => ({ label: modeMeta[m.key].label, value: m.kg, color: modeMeta[m.key].color }))} />
      </Card>
    </section>
  );
}

function AtlasLink() {
  return (
    <Link href="/insights/atlas" className="glass flex items-center gap-4 p-5 hover:brightness-110">
      <Globe size={32} className="text-live" aria-hidden />
      <div className="flex-1">
        <p className="font-display text-lg font-semibold uppercase tracking-wider">Travel Atlas</p>
        <p className="text-sm text-label-2">Countries, days abroad and heatmaps</p>
      </div>
      <ChevronRight className="text-label-3" aria-hidden />
    </Link>
  );
}
