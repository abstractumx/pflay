// Illustrative sample data used until the backend exists. Mirrors apps/ios SampleData.
import { arrival, boardingInMinutes, pickupBufferMin, sched } from "@/lib/schedule";

export type Status = "onTime" | "watch" | "delayed" | "critical" | "info";

export type IconName =
  | "plane" | "cloud" | "luggage" | "bed" | "car" | "euro" | "home" | "shield" | "coffee"
  | "walk" | "takeoff" | "landing" | "utensils" | "alert" | "moon" | "sunrise" | "wifi" | "key" | "clock" | "ticket" | "train" | "laundry" | "palette";

export interface LiveCard {
  id: string;
  title: string;
  icon: IconName;
  status: Status;
  primary: string;
  impact: string;
  source: string;
  detail: [string, string][];
  live?: boolean;
}

export const trip = {
  name: "New York Summit",
  leg: "MXP → JFK · Leg 2 of 5",
  boardingInMinutes, // derived from the schedule: 11:42 → 14:05
};

// The flight leg the Command Center tracks (sample; a live provider replaces it).
export const flight = { number: "AZ 610", status: "On schedule", delayRiskPct: 34 };

export const liveCards: LiveCard[] = [
  { id: "flight", title: `Flight ${flight.number}`, icon: "plane", status: "watch", primary: `Dep ${sched.departure}`,
    impact: `Delay risk ${flight.delayRiskPct}% · pickup buffer ${pickupBufferMin} min`, source: "Cirium · 12s ago", live: true,
    detail: [["Departs", sched.departure], ["Arrives", `${arrival} local`], ["Aircraft", "A330-900"], ["Seat", "4A"]] },
  { id: "weather", title: "Weather", icon: "cloud", status: "onTime", primary: "JFK 14°",
    impact: "Impact score 2/10", source: "WeatherKit · 4m ago",
    detail: [["Milan", "19° clear"], ["En route", "Light chop over Atlantic"], ["New York", "14° showers 18:00"]] },
  { id: "bags", title: "Bags", icon: "luggage", status: "onTime", primary: "1 checked",
    impact: "Loaded on AZ 610", source: "Airline · 6m ago",
    detail: [["Tag", "AZ 482 913"], ["Weight", "21.4 kg"], ["AirTag", "Linked"]] },
  { id: "hotel", title: "Hotel", icon: "bed", status: "info", primary: "Check-in 15:00",
    impact: "Late arrival noted by front desk", source: "The Greenwich · 1h ago",
    detail: [["Room", "Assigned at arrival"], ["Digital key", "Available at 15:00"]] },
  { id: "ground", title: "Ground", icon: "car", status: "onTime", primary: `Pickup ${sched.pickup}`,
    impact: "Driver tracks your flight", source: "Blacklane · 20m ago",
    detail: [["Meeting point", "Terminal 1 arrivals"], ["Drive", "≈ 55 min"]] },
  { id: "cost", title: "Trip cost", icon: "euro", status: "watch", primary: "€1,972",
    impact: "+7.2% vs €1,840 estimate", source: "Wallet · live",
    detail: [["Biggest variance", "Food +€64"], ["Incidents", "€47"]] },
];

export interface TimelineEvent {
  time: string;
  title: string;
  subtitle: string;
  icon: IconName;
  state: "done" | "now" | "upcoming";
  status?: Status;
}

export const timeline: TimelineEvent[] = [
  { time: "08:15", title: "Left home", subtitle: "Taxi to Malpensa · 48 min", icon: "home", state: "done" },
  { time: "09:15", title: "Security cleared", subtitle: "Fast track · 9 min", icon: "shield", state: "done" },
  { time: "11:25", title: "At gate area", subtitle: "Lounge Pergolesi · 400 m from gate", icon: "coffee", state: "now" },
  { time: "14:05", title: "Boarding", subtitle: "Gate B38 · Group 2", icon: "walk", state: "upcoming", status: "watch" },
  { time: "14:35", title: "Departure AZ 610", subtitle: "MXP → JFK · 8h 45m", icon: "takeoff", state: "upcoming" },
  { time: "17:20", title: "Arrive JFK T1", subtitle: "Immigration ≈ 35 min · buffer 1h 05m", icon: "landing", state: "upcoming" },
  { time: "18:00", title: "Driver pickup", subtitle: "Blacklane · Terminal 1 arrivals", icon: "car", state: "upcoming" },
  { time: "19:00", title: "Check in", subtitle: "The Greenwich · Tribeca", icon: "bed", state: "upcoming" },
];

export interface Incident {
  id: string;
  kind: string;
  title: string;
  time: string;
  cost: number;
  resolved: boolean;
  source: string;
  severity: Status;
}

export const incidents: Incident[] = [
  { id: "i3", kind: "Gate change", title: "Gate moved B12 → B38", time: "Today 11:30", cost: 0, resolved: true,
    source: "Cirium", severity: "info" },
  { id: "i1", kind: "Delay", title: "Leg 1 LIN → MXP shuttle late 40 min", time: "Today 08:35", cost: 47, resolved: true,
    source: "Detected from operator data", severity: "delayed" },
  { id: "i2", kind: "Hotel", title: "Room not ready at early check-in request", time: "Yesterday 12:05", cost: 0,
    resolved: false, source: "Stay channel", severity: "watch" },
];

export type Category = "Flight" | "Hotel" | "Food" | "Transport" | "Unexpected" | "Activities" | "Services" | "Trains" | "Art";

export const categories: { name: Category; color: string; icon: IconName }[] = [
  { name: "Flight", color: "var(--accent)", icon: "plane" },
  { name: "Hotel", color: "var(--info)", icon: "bed" },
  { name: "Food", color: "#30b0c7", icon: "utensils" },
  { name: "Transport", color: "#af52de", icon: "car" },
  { name: "Unexpected", color: "var(--delayed)", icon: "alert" },
  { name: "Activities", color: "#d4a373", icon: "ticket" },
  { name: "Services", color: "#7fb8a4", icon: "laundry" },
  { name: "Trains", color: "#e0904f", icon: "train" },
  { name: "Art", color: "#c084fc", icon: "palette" },
];

export interface Expense {
  id: string;
  category: Category;
  title: string;
  amount: number;
  when: string;
}

export const expenses: Expense[] = [
  { id: "e1", category: "Food", title: "Lounge bar", amount: 38, when: "Today 11:40" },
  { id: "e2", category: "Transport", title: "Taxi to Malpensa", amount: 96, when: "Today 08:15" },
  { id: "e3", category: "Unexpected", title: "Shuttle delay: meal + rebook", amount: 47, when: "Today 08:50" },
  { id: "e4", category: "Food", title: "Breakfast, Milano Centrale", amount: 26, when: "Today 07:40" },
  { id: "e5", category: "Transport", title: "Blacklane JFK → Tribeca", amount: 69, when: "2 Oct" },
  { id: "e6", category: "Flight", title: "AZ 610 + seat 4A + 1 bag", amount: 1084, when: "20 Sep" },
  { id: "e7", category: "Hotel", title: "The Greenwich · 2 nights", amount: 612, when: "20 Sep" },
];

export const estimate = 1840;

export const staff = [
  { name: "Giulia Conti", role: "Manager" },
  { name: "Marcus Hill", role: "Front desk" },
  { name: "Ana Ruiz", role: "Concierge" },
];

export interface Message {
  id: string;
  from: "guest" | { name: string; role: string };
  text: string;
  time: string;
}

export const messages: Message[] = [
  { id: "m1", from: { name: "Marcus Hill", role: "Front desk" },
    text: "Welcome! Your room will be ready from 15:00. Wi-Fi details are pinned above.", time: "Yesterday 10:12" },
  { id: "m2", from: "guest", text: "Thanks! Any chance of an early check-in around 12:00?", time: "Yesterday 10:50" },
  { id: "m3", from: { name: "Giulia Conti", role: "Manager" },
    text: "We're fully booked last night, so I can't promise early. I've added a request and will confirm on the day.",
    time: "Yesterday 11:10" },
];

export interface StayRequest {
  id: string;
  title: string;
  icon: IconName;
  price?: number;
  state: "Requested" | "Accepted" | "Declined" | "Done";
  node?: string; // Journey Timeline node written for this request
}

export const requests: StayRequest[] = [
  { id: "r1", title: "Late check-in after 23:00", icon: "moon", state: "Accepted" },
  { id: "r2", title: "Airport pickup", icon: "car", price: 69, state: "Done" },
  { id: "r3", title: "Extra pillows", icon: "bed", state: "Requested" },
];

export const pinned: { icon: IconName; text: string }[] = [
  { icon: "wifi", text: "Greenwich-Guest · tribeca2026" },
  { icon: "key", text: "Digital key from 15:00" },
  { icon: "clock", text: "Checkout 11:00" },
];

export type AtlasRegionId = "eu" | "as" | "na" | "sa" | "af" | "oc";

export interface AtlasRegion {
  id: AtlasRegionId;
  name: string;
  total: number;
}

export const atlasRegions: AtlasRegion[] = [
  { id: "eu", name: "Europe", total: 44 },
  { id: "as", name: "Asia", total: 48 },
  { id: "na", name: "North America", total: 23 },
  { id: "sa", name: "South America", total: 12 },
  { id: "af", name: "Africa", total: 54 },
  { id: "oc", name: "Oceania", total: 14 },
];

// One stay in a country. `iso` is the ISO 3166-1 numeric code (the ids in world-atlas); `month` is 0-based.
export interface AtlasVisit {
  iso: string;
  name: string;
  region: AtlasRegionId;
  year: number;
  month: number;
  days: number;
}

export const atlasVisits: AtlasVisit[] = [
  { iso: "250", name: "France", region: "eu", year: 2026, month: 0, days: 4 },
  { iso: "276", name: "Germany", region: "eu", year: 2026, month: 1, days: 6 },
  { iso: "756", name: "Switzerland", region: "eu", year: 2026, month: 1, days: 2 },
  { iso: "392", name: "Japan", region: "as", year: 2026, month: 2, days: 9 },
  { iso: "724", name: "Spain", region: "eu", year: 2026, month: 3, days: 8 },
  { iso: "620", name: "Portugal", region: "eu", year: 2026, month: 4, days: 5 },
  { iso: "840", name: "United States", region: "na", year: 2026, month: 4, days: 6 },
  { iso: "300", name: "Greece", region: "eu", year: 2026, month: 5, days: 10 },
  { iso: "191", name: "Croatia", region: "eu", year: 2026, month: 6, days: 12 },
  { iso: "504", name: "Morocco", region: "af", year: 2026, month: 6, days: 3 },
  { iso: "076", name: "Brazil", region: "sa", year: 2026, month: 7, days: 11 },
  { iso: "124", name: "Canada", region: "na", year: 2026, month: 8, days: 5 },
  { iso: "528", name: "Netherlands", region: "eu", year: 2026, month: 8, days: 4 },
  { iso: "764", name: "Thailand", region: "as", year: 2026, month: 9, days: 14 },
  { iso: "826", name: "United Kingdom", region: "eu", year: 2026, month: 9, days: 3 },
  { iso: "032", name: "Argentina", region: "sa", year: 2025, month: 0, days: 14 },
  { iso: "604", name: "Peru", region: "sa", year: 2025, month: 0, days: 5 },
  { iso: "784", name: "United Arab Emirates", region: "as", year: 2025, month: 1, days: 3 },
  { iso: "392", name: "Japan", region: "as", year: 2025, month: 3, days: 10 },
  { iso: "826", name: "United Kingdom", region: "eu", year: 2025, month: 3, days: 4 },
  { iso: "578", name: "Norway", region: "eu", year: 2025, month: 5, days: 4 },
  { iso: "724", name: "Spain", region: "eu", year: 2025, month: 6, days: 7 },
  { iso: "352", name: "Iceland", region: "eu", year: 2025, month: 7, days: 6 },
  { iso: "404", name: "Kenya", region: "af", year: 2025, month: 7, days: 9 },
  { iso: "840", name: "United States", region: "na", year: 2025, month: 9, days: 8 },
  { iso: "704", name: "Vietnam", region: "as", year: 2025, month: 10, days: 12 },
  { iso: "040", name: "Austria", region: "eu", year: 2025, month: 11, days: 5 },
  { iso: "036", name: "Australia", region: "oc", year: 2024, month: 0, days: 18 },
  { iso: "840", name: "United States", region: "na", year: 2024, month: 2, days: 7 },
  { iso: "250", name: "France", region: "eu", year: 2024, month: 4, days: 5 },
  { iso: "528", name: "Netherlands", region: "eu", year: 2024, month: 5, days: 3 },
  { iso: "360", name: "Indonesia", region: "as", year: 2024, month: 6, days: 15 },
  { iso: "372", name: "Ireland", region: "eu", year: 2024, month: 8, days: 4 },
  { iso: "356", name: "India", region: "as", year: 2024, month: 11, days: 11 },
];

export const atlasFlights: Record<number, number> = { 2024: 14, 2025: 22, 2026: 38 };
