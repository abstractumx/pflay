// Adults-only gaming (Services sector): casinos, sports betting, lottery. Sample data.
// Aether never takes bets or links to operators: it checks the legal age, keeps a budget and logs sessions.
import { places, sched } from "@/lib/schedule";

export const legalAge = {
  where: "New York State",
  rows: [
    { what: "Casino gaming", age: 21 },
    { what: "Mobile sports betting", age: 21 },
    { what: "Lottery and scratch cards", age: 18 },
  ],
  home: { where: "Italy", age: 18 },
};

export const gamingVenues = [
  { id: "casino", name: "Casino in Queens (sample)", kind: "Casino", detail: `${sched.driveToCasinoMin} min by car from the hotel · ID checked at the door`,
    maps: { to: places.casino, mode: "drive" as const, from: places.hotel } },
  { id: "betting", name: "Sports betting", kind: "Mobile", detail: "Licensed apps only, and only while physically in New York State" },
  { id: "lottery", name: "Lottery", kind: "Retail", detail: "Sold at licensed shops; tickets bought abroad are not claimable from home" },
];

// Help is always shown, with or without a session.
export const helpLine = { name: "1-800-GAMBLER", detail: "Free, confidential, 24/7 (US)" };

export const defaultBudget = 100; // EUR, the traveller can change it
