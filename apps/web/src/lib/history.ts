// Archived trips: the history Insights and the archive list are computed from. Spec: product doc §5.8, §5.13.
// Each record is what close-out froze: spend by bucket, waits by cause, rewards, claims, pack exceptions and the
// value-of-time rates in force at archive. Changing a Profile rate later never rewrites these.

import type { EventKind } from "@/lib/journey";
import type { RewardStatus } from "@/lib/pack";

export type TripType = "Work" | "Leisure";
export type DelayCause = "Carrier" | "Connection" | "Self-chosen";
export type ClaimKind = "EU261" | "Insurance" | "Refund" | "Card benefit";
export type ClaimStatus = "Open" | "Approved" | "Declined" | "Paid";
export interface Rates { Work: number; Leisure: number; Night: number }

export interface Spend {
  fares: number; // flights and rail tickets
  hotels: number;
  activities: number; // tickets, tours, events
  cash: number; // in-trip spend: food, water, transport, fees, incident spend
  fees: number; // Aether fees
}

export interface Wait { cause: DelayCause; minutes: number; label: string; night?: boolean; cost?: number } // cost: already priced (live ledger)
export interface Reward { program: string; amount: number; unit: "miles" | "pts" | "night credits"; status: RewardStatus }
export interface Claim { id: string; label: string; kind: ClaimKind; amount: number; status: ClaimStatus; payer: string }

export interface PastTrip {
  id: string;
  name: string;
  route: string;
  type: TripType;
  started: string; // ISO date
  ended: string;
  estimate: number;
  spend: Spend;
  waits: Wait[]; // wait and delay only; scheduled flight time is never a wait
  scheduledFlightMin: number; // shown for context, never priced
  buffer: { usedMin: number; idleMin: number }; // free time between committed points: used for something vs spent idle
  gaps: number[]; // buffer in minutes at each connection (tight below 45)
  legs: { onTime: number; total: number }; // flights and trains, arrival within 15 min
  pack: { bags: number; medications: number; pets: number; declared: number }; // exceptions at close-out
  rewards: Reward[];
  claims: Claim[];
  carbonKg: { flight: number; train: number; car: number; hotel: number };
  daysAbroad: number;
  departedFrom: string; // airport or station the trip actually left from
  airlines: string[];
  hotels: string[];
  stations: string[];
  routes: string[];
  events: { kind: EventKind; label: string; people: number }[];
  incidents: number;
  rates: Rates; // frozen at archive
}

const rates2026: Rates = { Work: 60, Leisure: 25, Night: 80 };

export const history: PastTrip[] = [
  {
    id: "a1", name: "Tokyo · Kyoto", route: "MXP → HND → KIX → MXP", type: "Leisure", started: "2026-09-02", ended: "2026-09-14",
    estimate: 4600, spend: { fares: 1980, hotels: 1620, activities: 540, cash: 718, fees: 12 },
    waits: [
      { cause: "Carrier", minutes: 95, label: "AZ 792 late departure", night: true },
      { cause: "Connection", minutes: 70, label: "HND → KIX transfer wait" },
      { cause: "Self-chosen", minutes: 45, label: "Stayed for the sumo final" },
    ],
    scheduledFlightMin: 1500, buffer: { usedMin: 110, idleMin: 70 }, gaps: [120, 38, 210], legs: { onTime: 3, total: 4 },
    pack: { bags: 0, medications: 0, pets: 0, declared: 0 },
    rewards: [
      { program: "ITA Volare", amount: 11200, unit: "miles", status: "Posted" },
      { program: "Marriott Bonvoy", amount: 6000, unit: "pts", status: "Pending" },
    ],
    claims: [{ id: "c1", label: "JR Pass unused leg", kind: "Refund", amount: 48, status: "Open", payer: "JR Central" }],
    carbonKg: { flight: 2140, train: 38, car: 22, hotel: 180 }, daysAbroad: 12, departedFrom: "MXP",
    airlines: ["ITA Airways", "ANA"], hotels: ["Park Hyatt Tokyo", "Hoshinoya Kyoto"], stations: ["Tokyo", "Kyoto"],
    routes: ["MXP–HND", "HND–KIX", "KIX–MXP"],
    events: [
      { kind: "Restaurant", label: "Sushi Saito", people: 2 },
      { kind: "Sport", label: "Sumo, Ryōgoku", people: 0 },
      { kind: "Tour", label: "Tea ceremony", people: 3 },
    ],
    incidents: 2, rates: rates2026,
  },
  {
    id: "a2", name: "Zurich day trip", route: "MIL → ZRH → MIL (rail)", type: "Work", started: "2026-08-21", ended: "2026-08-21",
    estimate: 290, spend: { fares: 184, hotels: 0, activities: 0, cash: 114, fees: 12 },
    waits: [{ cause: "Carrier", minutes: 25, label: "EC 15 late into Zürich HB" }],
    scheduledFlightMin: 0, buffer: { usedMin: 20, idleMin: 15 }, gaps: [55], legs: { onTime: 1, total: 2 },
    pack: { bags: 0, medications: 0, pets: 0, declared: 0 },
    rewards: [{ program: "Card bonus 3×", amount: 552, unit: "pts", status: "Posted" }],
    claims: [],
    carbonKg: { flight: 0, train: 9, car: 4, hotel: 0 }, daysAbroad: 1, departedFrom: "Milano Centrale",
    airlines: [], hotels: [], stations: ["Milano Centrale", "Zürich HB"], routes: ["MIL–ZRH"],
    events: [{ kind: "Restaurant", label: "Kronenhalle", people: 3 }],
    incidents: 0, rates: rates2026,
  },
  {
    id: "a4", name: "Paris client week", route: "LIN → CDG → LIN", type: "Work", started: "2026-06-08", ended: "2026-06-12",
    estimate: 1700, spend: { fares: 290, hotels: 980, activities: 0, cash: 318, fees: 12 },
    waits: [{ cause: "Carrier", minutes: 50, label: "AF 1631 ATC hold" }],
    scheduledFlightMin: 190, buffer: { usedMin: 30, idleMin: 60 }, gaps: [40, 95], legs: { onTime: 1, total: 2 },
    pack: { bags: 0, medications: 0, pets: 0, declared: 0 },
    rewards: [
      { program: "Flying Blue", amount: 1120, unit: "miles", status: "Posted" },
      { program: "Accor ALL", amount: 2450, unit: "pts", status: "Posted" },
    ],
    claims: [{ id: "c2", label: "Delay cover · meal at CDG", kind: "Card benefit", amount: 35, status: "Paid", payer: "Amex insurance" }],
    carbonKg: { flight: 180, train: 6, car: 25, hotel: 60 }, daysAbroad: 5, departedFrom: "LIN",
    airlines: ["Air France"], hotels: ["Hôtel Grands Boulevards"], stations: [], routes: ["LIN–CDG", "CDG–LIN"],
    events: [
      { kind: "Restaurant", label: "Le Comptoir", people: 4 },
      { kind: "Social meeting", label: "Client workshop", people: 8 },
    ],
    incidents: 1, rates: rates2026,
  },
  {
    id: "a5", name: "Barcelona weekend", route: "BGY → BCN → BGY", type: "Leisure", started: "2026-04-17", ended: "2026-04-19",
    estimate: 900, spend: { fares: 210, hotels: 420, activities: 160, cash: 196, fees: 12 },
    waits: [
      { cause: "Connection", minutes: 25, label: "Bag drop queue at BGY" },
      { cause: "Self-chosen", minutes: 60, label: "Extra hour at the stadium" },
    ],
    scheduledFlightMin: 200, buffer: { usedMin: 50, idleMin: 25 }, gaps: [70, 150], legs: { onTime: 2, total: 2 },
    pack: { bags: 0, medications: 1, pets: 0, declared: 0 },
    rewards: [{ program: "Card bonus 3×", amount: 630, unit: "pts", status: "Missing" }],
    claims: [{ id: "c3", label: "Priority boarding fee, not honored", kind: "Refund", amount: 18, status: "Declined", payer: "Ryanair" }],
    carbonKg: { flight: 210, train: 0, car: 12, hotel: 30 }, daysAbroad: 3, departedFrom: "BGY",
    airlines: ["Ryanair"], hotels: ["Hotel Casa Bonay"], stations: [], routes: ["BGY–BCN", "BCN–BGY"],
    events: [
      { kind: "Sport", label: "FC Barcelona match", people: 1 },
      { kind: "Restaurant", label: "Bar Cañete", people: 2 },
    ],
    incidents: 0, rates: rates2026,
  },
  {
    id: "a3", name: "Lisbon Web Summit", route: "LIN → LIS → LIN", type: "Work", started: "2025-11-11", ended: "2025-11-15",
    estimate: 1150, spend: { fares: 380, hotels: 520, activities: 95, cash: 233, fees: 12 },
    waits: [
      { cause: "Carrier", minutes: 210, label: "TP 827 delayed 3h 30m" },
      { cause: "Self-chosen", minutes: 30, label: "Stayed for the closing keynote" },
    ],
    scheduledFlightMin: 330, buffer: { usedMin: 40, idleMin: 95 }, gaps: [32, 80], legs: { onTime: 1, total: 2 },
    pack: { bags: 1, medications: 0, pets: 0, declared: 0 },
    rewards: [
      { program: "TAP Miles&Go", amount: 1840, unit: "miles", status: "Posted" },
      { program: "Amex Membership Rewards", amount: 2280, unit: "pts", status: "Posted" },
    ],
    claims: [
      { id: "c4", label: "EU261 · TP 827 arrival +3h 30m", kind: "EU261", amount: 400, status: "Approved", payer: "TAP Air Portugal" },
      { id: "c5", label: "Damaged suitcase", kind: "Insurance", amount: 180, status: "Open", payer: "Allianz Travel" },
    ],
    carbonKg: { flight: 410, train: 0, car: 18, hotel: 60 }, daysAbroad: 5, departedFrom: "LIN",
    airlines: ["TAP Air Portugal"], hotels: ["Memmo Alfama"], stations: [], routes: ["LIN–LIS", "LIS–LIN"],
    events: [
      { kind: "Custom", label: "Web Summit", people: 6 },
      { kind: "Restaurant", label: "Taberna da Rua das Flores", people: 2 },
    ],
    incidents: 1, rates: { Work: 50, Leisure: 20, Night: 70 }, // rates in force in 2025
  },
];

// Card benefits the user holds, used or not. Entered by the user; Aether stores no card data.
export const cardBenefits = [
  { card: "Amex Platinum", benefit: "Priority Pass lounge visits", left: "3 of 4 unused", value: 96 },
  { card: "Amex Platinum", benefit: "Hotel credit (Fine Hotels + Resorts)", left: "€200 unused · expires Dec", value: 200 },
  { card: "Visa Business", benefit: "Fast-track security", left: "2 of 2 unused", value: 24 },
];

export const homeAirports = ["MXP", "LIN"];

export const spentOf = (s: Spend) => s.fares + s.hotels + s.activities + s.cash + s.fees;
