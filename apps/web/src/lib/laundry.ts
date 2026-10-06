// Laundry on the trip (Services sector). Sample prices; a provider API replaces them.
// Times come from schedule.ts; every order is written to the Journey Timeline.
import { items } from "@/lib/pack";
import { sched } from "@/lib/schedule";

export type LaundryOptionId = "hotel" | "express" | "washfold";

export interface LaundryOption {
  id: LaundryOptionId;
  name: string;
  provider: string;
  turnaround: string;
  back: string; // when the clothes are back, for the order summary
  pricing: string;
  billed: string;
}

export const laundryOptions: LaundryOption[] = [
  { id: "hotel", name: "Hotel laundry", provider: "The Greenwich", turnaround: `Bag out by ${sched.laundryPickupBy} · back ${sched.laundryReturn} same day`, back: `${sched.laundryReturn} same day`, pricing: "Per item", billed: "Room folio" },
  { id: "express", name: "Express press", provider: "The Greenwich", turnaround: `Back in ${sched.laundryExpressHours} h`, back: `In ${sched.laundryExpressHours} h`, pricing: "Per item +50%", billed: "Room folio" },
  { id: "washfold", name: "Wash & fold", provider: "Tribeca laundromat (sample)", turnaround: `Ready in ${sched.washFoldHours} h · ${sched.walkToLaundromatMin} min walk`, back: `In ${sched.washFoldHours} h`, pricing: "€6 per kg · min 3 kg", billed: "Pay at counter" },
];

// Per-item hotel prices, keyed by pack item name.
export const itemPrice: Record<string, number> = { Shirts: 9, "Suit, navy": 28, Shoes: 22 };
export const EXPRESS = 1.5;
export const KG_PRICE = 6;
export const KG_MIN = 3;
export const kgPerItem: Record<string, number> = { Shirts: 0.25, "Suit, navy": 1.4, Shoes: 1 };

// What can go out: clothes from the pack inventory that have a laundry price, merged across bags.
export const launderable = Object.values(
  items.filter((i) => i.category === "Clothes" && itemPrice[i.name] !== undefined)
    .reduce<Record<string, { name: string; qty: number }>>((acc, i) => {
      acc[i.name] = { name: i.name, qty: (acc[i.name]?.qty ?? 0) + i.qty };
      return acc;
    }, {}),
);

export function laundryQuote(option: LaundryOptionId, picked: Record<string, number>) {
  const lines = Object.entries(picked).filter(([, q]) => q > 0);
  const count = lines.reduce((s, [, q]) => s + q, 0);
  if (option === "washfold") {
    const kg = Math.round(lines.reduce((s, [n, q]) => s + q * (kgPerItem[n] ?? 0.5), 0) * 10) / 10;
    return { count, kg, total: count ? Math.max(KG_MIN, kg) * KG_PRICE : 0 };
  }
  const base = lines.reduce((s, [n, q]) => s + q * itemPrice[n], 0);
  return { count, kg: null, total: Math.round(base * (option === "express" ? EXPRESS : 1)) };
}
