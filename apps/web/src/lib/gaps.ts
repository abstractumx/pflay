// Connections and free time: gaps between committed points. Spec: product doc §5.15.
import { appleMaps, boardingInMinutes, gates, landingToPickupMin, places, sched } from "@/lib/schedule";

export type GapKind = "free" | "connection" | "overnight";
export type GapStatus = "safe" | "tight" | "missed" | "overnight" | "done";
export type AbsorbGroup = "Next phase needs" | "Walk and buffer" | "Connection care" | "Overnight";

export interface AbsorbItem {
  group: AbsorbGroup;
  label: string;
  state: "ok" | "todo" | "skip";
  action?: { label: string; href: string };
}

export interface Gap {
  id: string;
  from: string;
  to: string;
  place: string;
  window: string;
  kind: GapKind;
  minutesLeft: number; // live for the current gap
  minimum: number; // carrier minimum connection, gate cut-off or process time
  minimumLabel: string;
  walk: number;
  current?: boolean;
  done?: boolean;
  node?: string; // the Journey Timeline node this gap ends at
  absorb: AbsorbItem[];
  tightOnly?: string[]; // what to show when the buffer is short
  offer?: string; // partner offer, only shown once the buffer is safe
}

export function status(g: Gap, left = g.minutesLeft): GapStatus {
  if (g.done) return "done";
  if (g.kind === "overnight") return "overnight";
  const buffer = left - g.minimum - g.walk;
  if (buffer < 0) return "missed";
  if (buffer < 45) return "tight";
  return "safe";
}

export const buffer = (g: Gap, left = g.minutesLeft) => left - g.minimum - g.walk;

export const tripGaps: Gap[] = [
  { id: "g0", from: "Left home", to: "MXP security", place: "Milan → Malpensa", window: "08:15 → 09:48", kind: "free", node: "n8",
    minutesLeft: 0, minimum: 0, minimumLabel: "", walk: 0, done: true, absorb: [] },
  { id: "g1", from: "Lounge (now)", to: "Boarding AZ 610", place: "MXP T1 airside", window: "11:42 → 14:05", kind: "free", node: "n11",
    minutesLeft: boardingInMinutes, minimum: 15, minimumLabel: "Gate cut-off", walk: gates.B42.walkMin, current: true,
    absorb: [
      { group: "Next phase needs", label: "Boarding pass AZ 610 in Wallet", state: "ok", action: { label: "Wallet", href: "/wallet" } },
      { group: "Next phase needs", label: "Seat 4A paid", state: "ok" },
      { group: "Next phase needs", label: "Bag dropped · tag AZ 482913", state: "ok" },
      { group: "Next phase needs", label: "Passport valid through arrival", state: "ok" },
      { group: "Walk and buffer", label: `Gate B42 · ${gates.B42.distanceM} m · ${gates.B42.walkMin} min walk`, state: "ok", action: { label: "Apple Maps · walk", href: appleMaps(places.gate("B42"), "walk", places.lounge) } },
      { group: "Walk and buffer", label: "Stay airside: leaving means security re-entry (≈ 12 min fast track)", state: "skip" },
      { group: "Walk and buffer", label: "Lounge Pergolesi · pass valid until 13:50 · buffer stays safe", state: "ok" },
      { group: "Connection care", label: "Meal: served on AZ 610, skip", state: "skip" },
      { group: "Connection care", label: "Medication: your reminder is at 20:00, after landing", state: "ok", action: { label: "Pack · Medical", href: "/trips/pack" } },
      { group: "Connection care", label: "No pet or child declared", state: "skip" },
    ],
    offer: "Partner offer · 15 min chair massage at Pergolesi · ends well before gate cut-off" },
  { id: "g2", from: "Landing JFK", to: "Driver pickup", place: "JFK T1 arrivals", window: "17:20 → 18:00", kind: "free", node: "n14",
    minutesLeft: landingToPickupMin, minimum: sched.immigrationMin, minimumLabel: "Immigration estimate (ESTA)", walk: sched.arrivalWalkMin,
    absorb: [
      { group: "Next phase needs", label: "Driver tracks your flight · move pickup to 18:15", state: "todo", action: { label: "Stay channel", href: "/trips/stay" } },
      { group: "Next phase needs", label: "Checked bag to collect at belt", state: "todo" },
    ],
    tightOnly: ["Immigration line", "Water", "Airline desk"] },
  { id: "g3", from: "Hotel checkout", to: "Boarding AZ 611", place: "Tribeca → JFK T1", window: "6 Oct 11:00 → 18:05", kind: "free",
    minutesLeft: 425, minimum: 120, minimumLabel: "At airport 2 h before (international)", walk: 55,
    absorb: [
      { group: "Next phase needs", label: "Return boarding pass not in Wallet · check-in opens 5 Oct 18:35", state: "todo", action: { label: "Wallet", href: "/wallet" } },
      { group: "Next phase needs", label: "Bag re-check against the pack inventory", state: "todo", action: { label: "Pack inventory", href: "/trips/pack" } },
      { group: "Next phase needs", label: `Transfer to JFK not booked · ${sched.driveToHotelMin} min by car at 14:00`, state: "todo", action: { label: "Apple Maps · drive", href: appleMaps(places.jfk, "drive", places.hotel) } },
      { group: "Walk and buffer", label: "Bag storage at The Greenwich after checkout", state: "ok", action: { label: "Stay channel", href: "/trips/stay" } },
      { group: "Connection care", label: "Medication: your 20:00 reminder falls in flight · cabin bag", state: "ok" },
    ],
    offer: "Partner offer · late checkout to 14:00 for €40" },
];

export const connectionPreview: Gap[] = [
  { id: "c1", from: "LH 401 lands FRA", to: "LH 248 boards", place: "Frankfurt T1 · Z → A gates", window: "07:05 → 08:00", kind: "connection",
    minutesLeft: 55, minimum: 45, minimumLabel: "Lufthansa minimum connection, FRA", walk: 14, current: true,
    absorb: [
      { group: "Next phase needs", label: "LH 248 boarding pass in Wallet", state: "ok", action: { label: "Wallet", href: "/wallet" } },
      { group: "Next phase needs", label: "Passport control Z → A (Schengen entry)", state: "todo" },
    ],
    tightOnly: ["Gate A26", "Water", "Lufthansa transfer desk"] },
];

export const overnightPreview: Gap[] = [
  { id: "o1", from: "LH 248 cancelled", to: "LH 252 boards", place: "Frankfurt Airport", window: "22:40 → 07:15 next day", kind: "overnight",
    minutesLeft: 575, minimum: 0, minimumLabel: "Rebooked by airline", walk: 0, current: true,
    absorb: [
      { group: "Overnight", label: "Hotel window: 23:20 → 05:30 (6 h 10 min)", state: "ok" },
      { group: "Overnight", label: "Bag storage: checked bag stays through-checked to MXP", state: "ok" },
      { group: "Overnight", label: "First transport: Skyline train from 04:30", state: "ok", action: { label: "Apple Maps · transit", href: appleMaps("Frankfurt Airport Terminal 1", "transit") } },
      { group: "Overnight", label: "Next check-in opens 04:15 online · bag drop 05:15", state: "todo", action: { label: "Wallet", href: "/wallet" } },
      { group: "Connection care", label: "Medication: 20:00 reminder · cabin bag is with you", state: "ok", action: { label: "Pack · Medical", href: "/trips/pack" } },
      { group: "Connection care", label: "Rebooking or care questions: airline line", state: "todo", action: { label: "Emergency line", href: "/trips/emergency" } },
    ] },
];

// Tight and missed-risk gaps surface on the Flight phase of the rail.
export const flightGapAlert = (() => {
  const g = tripGaps.find((x) => ["tight", "missed"].includes(status(x)));
  return g ? `${g.to}: ${status(g) === "missed" ? "missed risk" : "tight"} (${buffer(g)} min)` : null;
})();
