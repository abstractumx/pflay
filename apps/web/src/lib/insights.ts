// Insights: every figure computed from trip records, with its inputs visible. Spec: product doc §5.8, §5.12, §5.13.
// The live trip joins the archived history from the Journey Timeline, marked "committed, not yet archived".

import { cardBenefits, homeAirports, spentOf, type Claim, type DelayCause, type PastTrip, type Rates, type Spend, type TripType } from "@/lib/history";
import type { JourneyNode } from "@/lib/journey";
import type { RewardLine, RewardStatus } from "@/lib/pack";
import { timeCost, type LedgerLine } from "@/lib/store";

export interface TripRecord extends PastTrip { live: boolean }

export interface Scope { year: "All" | "2026" | "2025"; type: "All" | TripType; trip: string; archivedOnly: boolean }
export const defaultScope: Scope = { year: "All", type: "All", trip: "all", archivedOnly: false };

export const VARIANCE_OK = 0.1; // a trip "lands on budget" within ±10% of its estimate
export const TIGHT_MIN = 45; // §5.15: a buffer under 45 min after the walk is tight

// The live trip as a record: spend and waits come from the timeline, the rest is what close-out will check.
export function liveRecord(args: {
  nodes: JourneyNode[]; lines: LedgerLine[]; estimate: number; fees: number; rewards: RewardLine[];
  rates: Rates; type: TripType; gaps: number[]; archived: boolean;
}): TripRecord {
  const nodes = args.nodes.filter((n) => !n.deleted);
  const sum = (f: (n: JourneyNode) => boolean) => nodes.filter(f).reduce((s, n) => s + (n.amount ?? 0), 0);
  const spend: Spend = {
    fares: sum((n) => n.category === "Flight" || n.category === "Trains"), // flights and rail tickets
    hotels: sum((n) => n.category === "Hotel"),
    activities: sum((n) => n.category === "Activities"),
    cash: sum((n) => !!n.category && !["Flight", "Hotel", "Activities"].includes(n.category)),
    fees: args.fees,
  };
  return {
    id: "ny", name: "New York Summit", route: "MXP → JFK → MXP", type: args.type, started: "2026-10-04", ended: "2026-10-06",
    estimate: args.estimate, spend,
    // Ledger lines are already priced at the trip's rates; the live airside wait is the connection buffer.
    waits: args.lines.map((l) => ({ cause: (l.id === null ? "Connection" : "Carrier") as DelayCause, minutes: l.minutes, label: l.label, cost: l.cost })),
    scheduledFlightMin: 525, buffer: { usedMin: 0, idleMin: 0 }, gaps: args.gaps, legs: { onTime: 0, total: 0 },
    pack: { bags: 0, medications: 0, pets: 0, declared: 0 },
    rewards: args.rewards.map((r) => parseReward(r)),
    claims: [],
    carbonKg: { flight: 1960, train: 0, car: 30, hotel: 30 }, daysAbroad: 2, departedFrom: "MXP",
    airlines: ["ITA Airways"], hotels: ["The Greenwich Hotel"], stations: [], routes: ["MXP–JFK", "JFK–MXP"],
    events: nodes.filter((n) => n.type === "event" && n.event).map((n) => ({ kind: n.event!.kind, label: n.title, people: n.event!.people.length })),
    incidents: nodes.filter((n) => n.type === "incident").length,
    rates: args.rates, live: !args.archived,
  };
}

function parseReward(r: RewardLine) {
  const amount = Number(r.expected.replace(/[^\d]/g, "")) || 0;
  const unit = r.expected.includes("miles") ? "miles" : r.expected.includes("night") ? "night credits" : "pts";
  return { program: r.program, amount, unit: unit as "miles" | "pts" | "night credits", status: r.status };
}

export function inScope(trips: TripRecord[], s: Scope) {
  return trips.filter((t) =>
    (s.year === "All" || t.ended.startsWith(s.year)) &&
    (s.type === "All" || t.type === s.type) &&
    (s.trip === "all" || t.id === s.trip) &&
    (!s.archivedOnly || !t.live));
}

// Time cost of one wait: minutes × the trip's frozen rate (night rate 22:00–07:00). Never billed.
const waitCost = (t: TripRecord, w: PastTrip["waits"][number] & { cost?: number }) =>
  w.cost ?? timeCost(w.minutes, w.night ? t.rates.Night : t.rates[t.type]);

const ratio = (n: number, d: number) => (d === 0 ? null : n / d);

function top(values: string[], n = 3) {
  const counts = new Map<string, number>();
  values.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([name, count]) => ({ name, count }));
}

export function compute(trips: TripRecord[]) {
  const closed = trips.filter((t) => !t.live);

  // Money
  const buckets = (["fares", "hotels", "activities", "cash", "fees"] as const).map((k) => ({ key: k, value: trips.reduce((s, t) => s + t.spend[k], 0) }));
  const spent = buckets.reduce((s, b) => s + b.value, 0);
  const committed = trips.filter((t) => t.live).reduce((s, t) => s + spentOf(t.spend), 0);
  const rows = trips.map((t) => {
    const actual = spentOf(t.spend);
    return { id: t.id, name: t.name, live: t.live, estimate: t.estimate, actual, variance: (actual - t.estimate) / t.estimate };
  });
  const estimate = trips.reduce((s, t) => s + t.estimate, 0);

  // Time: waits and delays only, priced per trip; scheduled flight time stays out.
  const waits = trips.flatMap((t) => t.waits.map((w) => ({ ...w, trip: t.name, cost: waitCost(t, w) })));
  const causes = (["Carrier", "Connection", "Self-chosen"] as DelayCause[]).map((c) => {
    const ws = waits.filter((w) => w.cause === c);
    return { cause: c, minutes: ws.reduce((s, w) => s + w.minutes, 0), cost: ws.reduce((s, w) => s + w.cost, 0) };
  });
  const waitMin = causes.reduce((s, c) => s + c.minutes, 0);
  const timeCostTotal = causes.reduce((s, c) => s + c.cost, 0);
  const buffer = closed.reduce((a, t) => ({ used: a.used + t.buffer.usedMin, idle: a.idle + t.buffer.idleMin }), { used: 0, idle: 0 });
  const scheduledFlightMin = trips.reduce((s, t) => s + t.scheduledFlightMin, 0);

  // Recovery: claims and rewards
  const claims: (Claim & { trip: string })[] = trips.flatMap((t) => t.claims.map((c) => ({ ...c, trip: t.name })));
  const total = (f: (c: Claim) => boolean) => claims.filter(f).reduce((s, c) => s + c.amount, 0);
  const recovery = {
    refundableOpen: total((c) => c.kind === "Refund" && c.status === "Open"),
    claimable: total((c) => c.kind !== "Refund" && (c.status === "Open" || c.status === "Approved")),
    paid: total((c) => c.status === "Paid"),
    declined: total((c) => c.status === "Declined"),
    claims,
  };
  const rewards = trips.flatMap((t) => t.rewards.map((r) => ({ ...r, trip: t.name })));
  const rewardTotals = (["miles", "pts", "night credits"] as const).map((unit) => ({
    unit,
    byStatus: (["Posted", "Pending", "Missing"] as RewardStatus[]).map((status) => ({
      status, amount: rewards.filter((r) => r.unit === unit && r.status === status).reduce((s, r) => s + r.amount, 0),
    })),
  })).filter((u) => u.byStatus.some((b) => b.amount > 0));
  const benefitsUnused = cardBenefits.reduce((s, b) => s + b.value, 0);

  // Efficiency: four published inputs, 25 points each, over closed trips (the live trip joins at archive).
  const legs = trips.reduce((a, t) => ({ on: a.on + t.legs.onTime, all: a.all + t.legs.total }), { on: 0, all: 0 });
  const closedRewards = closed.flatMap((t) => t.rewards);
  const inputs = [
    { key: "On-time rate", detail: `${legs.on} of ${legs.all} flight and train legs arrived within 15 min`, value: ratio(legs.on, legs.all) },
    { key: `Variance within ±${VARIANCE_OK * 100}%`, detail: `${closed.filter((t) => Math.abs(spentOf(t.spend) - t.estimate) / t.estimate <= VARIANCE_OK).length} of ${closed.length} closed trips landed on budget`,
      value: ratio(closed.filter((t) => Math.abs(spentOf(t.spend) - t.estimate) / t.estimate <= VARIANCE_OK).length, closed.length) },
    { key: "Pack closed clean", detail: `${closed.filter(packClean).length} of ${closed.length} closed trips had no bag, medication, pet or declared-item exception`,
      value: ratio(closed.filter(packClean).length, closed.length) },
    { key: "Rewards reconciled", detail: `${closedRewards.filter((r) => r.status === "Posted").length} of ${closedRewards.length} expected rewards posted`,
      value: ratio(closedRewards.filter((r) => r.status === "Posted").length, closedRewards.length) },
  ];
  const known = inputs.filter((i) => i.value !== null);
  const score = known.length ? Math.round((known.reduce((s, i) => s + i.value!, 0) / known.length) * 100) : null;

  // Patterns
  const gaps = trips.flatMap((t) => t.gaps);
  const departures = top(trips.map((t) => t.departedFrom), 5).map((d) => ({ ...d, home: homeAirports.includes(d.name) }));
  const events = top(trips.flatMap((t) => t.events.map((e) => e.kind)), 6);
  const people = trips.reduce((s, t) => s + t.events.reduce((p, e) => p + e.people, 0), 0);
  const patterns = {
    routes: top(trips.flatMap((t) => t.routes.map(pair))),
    airlines: top(trips.flatMap((t) => t.airlines)),
    hotels: top(trips.flatMap((t) => t.hotels)),
    stations: top(trips.flatMap((t) => t.stations)),
    tight: { count: gaps.filter((b) => b < TIGHT_MIN).length, total: gaps.length },
    pack: (["bags", "medications", "pets", "declared"] as const).map((k) => ({ key: k, count: closed.reduce((s, t) => s + t.pack[k], 0) })),
    events, people, peoplePerTrip: trips.length ? people / trips.length : 0,
    departures, leftFromHome: departures.filter((d) => d.home).reduce((s, d) => s + d.count, 0),
  };

  // Carbon
  const modes = (["flight", "train", "car", "hotel"] as const).map((k) => ({ key: k, kg: trips.reduce((s, t) => s + t.carbonKg[k], 0) }));
  const carbonKg = modes.reduce((s, m) => s + m.kg, 0);
  const days = trips.reduce((s, t) => s + t.daysAbroad, 0);

  return {
    money: { buckets, spent, committed, rows, estimate, variance: estimate ? (spent - estimate) / estimate : 0, cash: buckets.find((b) => b.key === "cash")!.value },
    time: { causes, waitMin, cost: timeCostTotal, waits, buffer, scheduledFlightMin },
    recovery, rewards: { lines: rewards, totals: rewardTotals, benefits: cardBenefits, benefitsUnused },
    efficiency: { inputs, score, closed: closed.length },
    patterns,
    carbon: { modes, kg: carbonKg, perDay: days ? carbonKg / days : 0, days },
  };
}

// A route counts both ways: LIN–CDG and CDG–LIN are one city pair.
const pair = (r: string) => r.split("–").sort().join(" ⇄ ");

const packClean = (t: PastTrip) => t.pack.bags + t.pack.medications + t.pack.pets + t.pack.declared === 0;

export const hm = (min: number) => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m`;
