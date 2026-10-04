// Trip phase rail: the as-is status of one trip. Spec: product doc §5.14.
import { arrival, hotelEta, kerbReady, landingToPickupMin, pickupBufferMin, sched } from "@/lib/schedule";

export type PhaseState = "done" | "current" | "next" | "blocked";
export type CheckState = "ok" | "pending" | "live" | "fail";

export interface Check {
  label: string;
  value: string;
  state: CheckState;
}

export interface Phase {
  id: string;
  name: string;
  state: PhaseState;
  summary: string; // one line on the rail
  live?: boolean; // stays live on the rail without opening it
  blocker?: string; // the single missing item when blocked
  checks: Check[];
}

export const flightPhases: Phase[] = [
  { id: "plan", name: "Plan", state: "done", summary: "4/4 booked", checks: [
    { label: "Route", value: "MXP → JFK → MXP", state: "ok" },
    { label: "Bookings", value: "4 of 4 confirmed", state: "ok" },
    { label: "Estimate", value: "€2,300", state: "ok" },
    { label: "Insurance attached", value: "Allianz Travel · policy on file", state: "ok" },
    { label: "Companions", value: "None on this trip", state: "ok" },
  ] },
  { id: "pack", name: "Pack", state: "done", summary: "19 items sealed", checks: [
    { label: "Bag inventory", value: "3 bags · 19 items · sealed", state: "ok" },
    { label: "Documents valid", value: "Passport to Mar 2031", state: "ok" },
    { label: "Visas", value: "ESTA approved", state: "ok" },
    { label: "Wallet passes", value: "3 of 3 loaded", state: "ok" },
  ] },
  { id: "preflight", name: "Pre-flight", state: "current", summary: "Gate window 14:05", checks: [
    { label: "Check-in", value: "Done · 2 Oct", state: "ok" },
    { label: "Seat", value: "4A window", state: "ok" },
    { label: "Bags tagged", value: "AZ 482913 · loaded", state: "ok" },
    { label: "Gate window", value: "B42 · 14:05–14:20", state: "live" },
    { label: "Airport transfer", value: "Arrived 09:30 (+40 min)", state: "ok" },
    { label: "Lounge", value: "Pergolesi until 13:50", state: "ok" },
  ] },
  { id: "flight", name: "Flight", state: "next", summary: `B42 · risk 34% · pickup ${landingToPickupMin}m`, live: true, checks: [
    { label: "Live gate", value: "B42", state: "live" },
    { label: "Delay risk", value: "34%", state: "live" },
    { label: "Connection", value: `${landingToPickupMin} min landing → pickup · buffer ${pickupBufferMin} min`, state: pickupBufferMin < 0 ? "fail" : "live" },
    { label: "Baggage", value: "Loaded · hold 2", state: "ok" },
  ] },
  { id: "arrival", name: "Arrival", state: "next", summary: `Land ${arrival} · hotel ${hotelEta}`, checks: [
    { label: "Immigration", value: "≈ 35 min · ESTA", state: "pending" },
    { label: "Baggage claim", value: "Belt assigned on landing", state: "pending" },
    { label: "Ground transport", value: `Blacklane ${sched.pickup} · at kerb ${kerbReady}`, state: pickupBufferMin < 0 ? "fail" : "ok" },
    { label: "Hotel ETA", value: `${hotelEta} = land ${arrival} + immigration ${sched.immigrationMin} + walk ${sched.arrivalWalkMin} + drive ${sched.driveToHotelMin}`, state: "live" },
    { label: "Hotel check-in window", value: "15:00–23:00", state: "ok" },
  ] },
  { id: "ontrip", name: "On trip", state: "next", summary: "2 nights NYC", checks: [
    { label: "Hotel", value: "The Greenwich · 2 nights", state: "ok" },
    { label: "Trains and cars", value: "None booked", state: "ok" },
    { label: "Daily cost vs estimate", value: "Starts on arrival", state: "pending" },
    { label: "Incidents open", value: "1 (hotel early check-in)", state: "pending" },
  ] },
  { id: "prereturn", name: "Pre-return", state: "next", summary: "Check-in opens 5 Oct", checks: [
    { label: "Return check-in", value: "Opens 5 Oct 18:35", state: "pending" },
    { label: "Bag re-check", value: "Against pack inventory", state: "pending" },
    { label: "Checkout", value: "11:00", state: "ok" },
    { label: "Transfer to JFK", value: "Not booked yet", state: "pending" },
  ] },
  { id: "return", name: "Return", state: "next", summary: "AZ 611 · 6 Oct", live: true, checks: [
    { label: "Live gate", value: "Published 24h before", state: "pending" },
    { label: "Delay risk", value: "—", state: "pending" },
    { label: "Baggage", value: "—", state: "pending" },
  ] },
  { id: "close", name: "Close", state: "next", summary: "Archive after landing", checks: [
    { label: "Bag diff", value: "After return", state: "pending" },
    { label: "Rewards pending", value: "—", state: "pending" },
    { label: "Claims", value: "None open", state: "ok" },
    { label: "Archive ready", value: "After last segment", state: "pending" },
  ] },
];

// A trip with no flight: Pre-flight and Flight collapse into Depart and Arrive.
export const railPhases: Phase[] = [
  flightPhases[0],
  flightPhases[1],
  { id: "depart", name: "Depart", state: "current", summary: "Frecciarossa 9518 · 14:10", live: true, checks: [
    { label: "Ticket in Wallet", value: "Coach 3 · seat 7D", state: "ok" },
    { label: "Platform", value: "Published 20 min before", state: "pending" },
    { label: "Delay", value: "On time", state: "live" },
  ] },
  { id: "arrive", name: "Arrive", state: "next", summary: "Roma Termini 17:10", checks: [
    { label: "Ground transport", value: "Metro A · 9 min", state: "ok" },
    { label: "Hotel check-in window", value: "15:00–24:00", state: "ok" },
  ] },
  { ...flightPhases[5], summary: "3 nights Rome", checks: [
    { label: "Hotel", value: "Hotel Locarno · 3 nights", state: "ok" },
    { label: "Daily cost vs estimate", value: "Starts on arrival", state: "pending" },
  ] },
  { ...flightPhases[6], summary: "Seat reserved", checks: [
    { label: "Return ticket", value: "In Wallet · coach 5 · 12A", state: "ok" },
    { label: "Bag re-check", value: "Against pack inventory", state: "pending" },
    { label: "Checkout", value: "11:00", state: "ok" },
  ] },
  { ...flightPhases[7], summary: "Frecciarossa 9545 · 9 Oct", checks: [
    { label: "Platform", value: "Published 20 min before", state: "pending" },
    { label: "Delay", value: "—", state: "pending" },
  ] },
  flightPhases[8],
];
