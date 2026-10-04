import { history, spentOf } from "@/lib/history";

// Pack inventory and archive sample data. Spec: product doc §5.13.

export type BagKind = "Cabin" | "Checked" | "Personal item";
export type ItemCategory = "Clothes" | "Electronics" | "Documents" | "Valuables";
export type ReturnStatus = "Present" | "Missing" | "Damaged" | "Left behind";

export interface Bag {
  id: string;
  kind: BagKind;
  name: string;
  color: string;
  tag?: string;
  weightKg?: number;
  segments: string[];
}

export interface PackItem {
  id: string;
  bag: string;
  name: string;
  category: ItemCategory;
  qty: number;
  highValue?: { serial?: string; photo?: boolean; declared?: number };
}

export const bags: Bag[] = [
  { id: "b1", kind: "Cabin", name: "Rimowa Essential Cabin", color: "Black", weightKg: 9.8, segments: ["AZ 610 MXP → JFK", "AZ 611 JFK → MXP"] },
  { id: "b2", kind: "Checked", name: "Samsonite Proxis 69", color: "Silver", tag: "AZ 482913", weightKg: 21.4, segments: ["AZ 610 MXP → JFK", "AZ 611 JFK → MXP"] },
  { id: "b3", kind: "Personal item", name: "Bellroy Transit backpack", color: "Navy", segments: ["All segments"] },
];

export const items: PackItem[] = [
  { id: "i1", bag: "b1", name: "MacBook Pro 14\"", category: "Electronics", qty: 1, highValue: { serial: "C02X•••Q6L", photo: true, declared: 2400 } },
  { id: "i2", bag: "b1", name: "AirPods Pro", category: "Electronics", qty: 1, highValue: { serial: "GX7•••2LK", declared: 279 } },
  { id: "i3", bag: "b1", name: "Chargers and cables", category: "Electronics", qty: 3 },
  { id: "i4", bag: "b1", name: "Shirts", category: "Clothes", qty: 2 },
  { id: "i5", bag: "b2", name: "Suit, navy", category: "Clothes", qty: 1 },
  { id: "i6", bag: "b2", name: "Shirts", category: "Clothes", qty: 4 },
  { id: "i7", bag: "b2", name: "Shoes", category: "Clothes", qty: 2 },
  { id: "i8", bag: "b2", name: "Leica Q3", category: "Valuables", qty: 1, highValue: { serial: "5•••871", photo: true, declared: 5900 } },
  { id: "i9", bag: "b2", name: "Toiletries", category: "Clothes", qty: 1 },
  { id: "i10", bag: "b3", name: "Kindle Paperwhite", category: "Electronics", qty: 1 },
  { id: "i11", bag: "b3", name: "Wallet", category: "Valuables", qty: 1, highValue: { photo: true } },
  { id: "i12", bag: "b3", name: "Notebook", category: "Documents", qty: 1 },
];

// Referenced from the Profile and Wallet, never retyped.
export const tripDocuments = [
  { name: "Passport · IT", note: "Valid · expires Mar 2031" },
  { name: "ESTA · US", note: "Approved" },
  { name: "Travel insurance", note: "Allianz · policy on file" },
];
export const tripLoyalty = [
  { name: "ITA Volare", note: "Executive · •••• 4821" },
  { name: "Leaders Club", note: "Member · •••• 7730" },
];

// What the return check starts from (the user confirms or changes each row).
export const returnDefaults: Record<string, ReturnStatus> = {
  b2: "Damaged", i2: "Missing",
};

export type RewardStatus = "Posted" | "Pending" | "Missing";
export interface RewardLine {
  id: string;
  segment: string;
  paid: number;
  card: string; // entered by the user, never read from card data
  program: string;
  expected: string;
  status: RewardStatus;
}

export const rewards: RewardLine[] = [
  { id: "r1", segment: "AZ 610 MXP → JFK", paid: 1084, card: "Amex Platinum", program: "ITA Volare · SkyTeam", expected: "4,180 miles", status: "Posted" },
  { id: "r2", segment: "AZ 610 card bonus", paid: 1084, card: "Amex Platinum", program: "Amex Membership Rewards 5×", expected: "5,420 pts", status: "Posted" },
  { id: "r3", segment: "The Greenwich · 2 nights", paid: 612, card: "Amex Platinum", program: "Leaders Club", expected: "2 night credits", status: "Pending" },
  { id: "r4", segment: "Blacklane JFK → Tribeca", paid: 69, card: "Visa Business", program: "Card bonus 3×", expected: "207 pts", status: "Pending" },
  { id: "r5", segment: "AZ 611 JFK → MXP", paid: 0, card: "Same booking", program: "ITA Volare · SkyTeam", expected: "4,180 miles", status: "Missing" },
];

export const closeOut = {
  route: "MXP → JFK → MXP",
  dates: "4–6 Oct 2026",
  spent: 2486,
  estimate: 2300,
  aetherFees: 12,
  incidents: 4,
  delayCost: 198,
  people: 2,
};

export interface ArchivedTrip {
  id: string;
  name: string;
  route: string;
  ended: string; // ISO, for sorting
  spent: number;
  incidents: number;
  rewardsPending: number;
  bagExceptions: number;
  insuranceOpen?: boolean;
}

// Derived from the trip history, so the archive list and Insights cannot disagree.
export const archived: ArchivedTrip[] = history.map((t) => ({
  id: t.id, name: t.name, route: t.route, ended: t.ended, spent: spentOf(t.spend), incidents: t.incidents,
  rewardsPending: t.rewards.filter((r) => r.status !== "Posted").length, bagExceptions: t.pack.bags,
  insuranceOpen: t.claims.some((c) => c.kind === "Insurance" && c.status === "Open") || undefined,
}));
