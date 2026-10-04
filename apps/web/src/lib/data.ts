// Illustrative sample data used until the backend exists. Mirrors apps/ios SampleData.
import { arrival, boardingInMinutes, pickupBufferMin, sched } from "@/lib/schedule";

export type Status = "onTime" | "watch" | "delayed" | "critical" | "info";

export type IconName =
  | "plane" | "cloud" | "luggage" | "bed" | "car" | "euro" | "home" | "shield" | "coffee"
  | "walk" | "takeoff" | "landing" | "utensils" | "alert" | "moon" | "sunrise" | "wifi" | "key" | "clock" | "ticket";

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

export const liveCards: LiveCard[] = [
  { id: "flight", title: "Flight AZ 610", icon: "plane", status: "watch", primary: `Dep ${sched.departure}`,
    impact: `Delay risk 34% · pickup buffer ${pickupBufferMin} min`, source: "Cirium · 12s ago", live: true,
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

export type Category = "Flight" | "Hotel" | "Food" | "Transport" | "Unexpected" | "Activities";

export const categories: { name: Category; color: string; icon: IconName }[] = [
  { name: "Flight", color: "var(--accent)", icon: "plane" },
  { name: "Hotel", color: "var(--info)", icon: "bed" },
  { name: "Food", color: "#30b0c7", icon: "utensils" },
  { name: "Transport", color: "#af52de", icon: "car" },
  { name: "Unexpected", color: "var(--delayed)", icon: "alert" },
  { name: "Activities", color: "#d4a373", icon: "ticket" },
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

export interface AtlasRegion {
  id: string;
  name: string;
  visited: number;
  total: number;
  daysByMonth: number[];
}

export const atlas: AtlasRegion[] = [
  { id: "eu", name: "Europe", visited: 12, total: 44, daysByMonth: [4, 6, 3, 8, 5, 10, 12, 0, 7, 4, 3, 6] },
  { id: "as", name: "Asia", visited: 5, total: 48, daysByMonth: [0, 0, 9, 0, 0, 0, 0, 0, 0, 14, 0, 0] },
  { id: "na", name: "North America", visited: 3, total: 23, daysByMonth: [0, 0, 0, 0, 6, 0, 0, 0, 5, 0, 0, 4] },
  { id: "sa", name: "South America", visited: 2, total: 12, daysByMonth: [0, 0, 0, 0, 0, 0, 0, 11, 0, 0, 0, 0] },
  { id: "af", name: "Africa", visited: 1, total: 54, daysByMonth: [0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0] },
  { id: "oc", name: "Oceania", visited: 0, total: 14, daysByMonth: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
];

export interface Fare {
  id: string;
  airline: string;
  times: string;
  duration: string;
  stops: string;
  fare: number;
  extras: number;
  co2: number;
  reliability: number;
  tag?: string;
}

export const fares: Fare[] = [
  { id: "f1", airline: "ITA Airways", times: "14:35 – 17:20", duration: "8h 45m", stops: "Nonstop", fare: 742, extras: 0, co2: 612, reliability: 81, tag: "Best" },
  { id: "f2", airline: "Delta", times: "10:05 – 13:15", duration: "9h 10m", stops: "Nonstop", fare: 689, extras: 85, co2: 640, reliability: 86 },
  { id: "f3", airline: "Emirates", times: "16:00 – 19:05", duration: "9h 05m", stops: "Nonstop", fare: 812, extras: 0, co2: 598, reliability: 90, tag: "Greenest" },
  { id: "f4", airline: "Lufthansa", times: "07:10 – 13:40", duration: "12h 30m", stops: "1 stop FRA", fare: 498, extras: 70, co2: 780, reliability: 78, tag: "Cheapest" },
];

// Sample price per day for October (euros).
export const octoberPrices = [612, 590, 655, 702, 688, 540, 520, 575, 610, 630, 598, 560, 505, 498, 530, 620, 690, 710, 650,
  600, 742, 760, 820, 780, 640, 590, 560, 610, 650, 700, 720];
