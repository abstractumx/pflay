// Food on the trip (Services sector). Sample places and prices; times come from schedule.ts.
// Every meal is logged as an expense node, category Food (included meals log at €0).
import type { PhaseId } from "@/lib/journey";
import { places, sched } from "@/lib/schedule";

export interface FoodPlace {
  id: string;
  name: string;
  kind: "Lounge" | "On board" | "Room service" | "Delivery" | "Restaurant";
  phase: PhaseId; // when on the trip it applies
  when: string;
  price: string;
  typical: number; // EUR, prefilled when logging; 0 = included
  billed: string;
  maps?: { to: string; mode: "walk" | "drive"; from: string };
}

export const foodPlaces: FoodPlace[] = [
  { id: "lounge", name: "Sala Pergolesi", kind: "Lounge", phase: "preflight", when: `Open now · leave by ${sched.loungeUntil}`, price: "Included", typical: 0, billed: "Lounge access" },
  { id: "onboard", name: "AZ 610 · Business", kind: "On board", phase: "flight", when: `After departure ${sched.departure} · special meals close 24 h before`, price: "Included", typical: 0, billed: "Fare" },
  { id: "roomservice", name: "The Greenwich · in-room dining", kind: "Room service", phase: "ontrip", when: `From check-in until ${sched.roomServiceUntil}`, price: "€€€", typical: 58, billed: "Room folio" },
  { id: "delivery", name: "Delivery to the hotel (sample)", kind: "Delivery", phase: "ontrip", when: `≈ ${sched.deliveryEtaMin} min to the front desk`, price: "€€", typical: 32, billed: "Apple Pay" },
  { id: "nearby", name: "Restaurants in Tribeca (sample)", kind: "Restaurant", phase: "ontrip", when: `${sched.walkToRestaurantMin} min walk from the hotel`, price: "€€–€€€", typical: 45, billed: "Apple Pay",
    maps: { to: places.restaurant, mode: "walk", from: places.hotel } },
];
