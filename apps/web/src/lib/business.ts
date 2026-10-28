import type { Status } from "@/lib/data";
import { euro } from "@/lib/format";

// Business sector (SEC-06): one owner runs a company with branches worldwide. Sample data only, fixed strings so
// server and client render identical markup. Fiscal year = calendar year (Q1 = Jan–Mar). Spec: product doc §5.17.

export type Quarter = "Q1" | "Q2" | "Q3" | "Q4";
export const quarters: Quarter[] = ["Q1", "Q2", "Q3", "Q4"];
export const YEAR = 2026;
// "Today" for the sample: the trip day (Milan → JFK, 21 Oct), so the New York visit is live in Q4.
export const asOf = "2026-10-21";

export const quarterOf = (date: string): Quarter => `Q${Math.floor((Number(date.slice(5, 7)) - 1) / 3) + 1}` as Quarter;
export const currentQuarter = quarterOf(asOf);
export const quarterState = (q: Quarter) => (q === currentQuarter ? "current" : q < currentQuarter ? "closed" : "ahead");

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export interface Month { key: string; name: string; days: number; firstWeekday: number } // firstWeekday: 0 = Monday

export function quarterMonths(q: Quarter): Month[] {
  const first = (Number(q[1]) - 1) * 3;
  return [first, first + 1, first + 2].map((m) => ({
    key: `${YEAR}-${String(m + 1).padStart(2, "0")}`,
    name: monthNames[m],
    days: new Date(Date.UTC(YEAR, m + 1, 0)).getUTCDate(),
    firstWeekday: (new Date(Date.UTC(YEAR, m, 1)).getUTCDay() + 6) % 7,
  }));
}

export const quarterRange = (q: Quarter) => {
  const m = quarterMonths(q);
  return `${m[0].name.slice(0, 3)}–${m[2].name.slice(0, 3)} ${YEAR}`;
};

// "2026-10-21" → "21 Oct"
export const shortDate = (d: string) => `${Number(d.slice(8, 10))} ${monthNames[Number(d.slice(5, 7)) - 1].slice(0, 3)}`;
const dayNum = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 86_400_000;
export const daysUntil = (d: string, from = asOf) => Math.round(dayNum(d) - dayNum(from));
export const addDays = (d: string, n: number) => new Date((dayNum(d) + n) * 86_400_000).toISOString().slice(0, 10);

export const company = { name: "Halcyon Group", note: "Sample company", hq: "mil", currency: "EUR" };

// ── Branches ────────────────────────────────────────────────────────────────
export type BranchStatus = "Operational" | "Opening" | "Under review";
export interface CompanyBranch {
  id: string; city: string; country: string; iata: string; tz: string; lonLat: [number, number];
  head: string; headcount: number; status: BranchStatus; costCenter: string; address: string; opened: string;
}

export const companyBranches: CompanyBranch[] = [
  { id: "mil", city: "Milan", country: "Italy", iata: "MXP", tz: "Europe/Rome", lonLat: [9.19, 45.46], head: "Giulia Ferri", headcount: 84, status: "Operational", costCenter: "CC-MIL", address: "Via Tortona 31 · HQ", opened: "2014" },
  { id: "nyc", city: "New York", country: "United States", iata: "JFK", tz: "America/New_York", lonLat: [-74.01, 40.71], head: "Daniel Okafor", headcount: 46, status: "Operational", costCenter: "CC-NYC", address: "75 Varick St, Hudson Square", opened: "2018" },
  { id: "lon", city: "London", country: "United Kingdom", iata: "LHR", tz: "Europe/London", lonLat: [-0.13, 51.51], head: "Priya Raman", headcount: 31, status: "Operational", costCenter: "CC-LON", address: "Clerkenwell Rd 12", opened: "2019" },
  { id: "dxb", city: "Dubai", country: "United Arab Emirates", iata: "DXB", tz: "Asia/Dubai", lonLat: [55.27, 25.2], head: "Omar Haddad", headcount: 18, status: "Operational", costCenter: "CC-DXB", address: "DIFC Gate Village 4", opened: "2022" },
  { id: "sin", city: "Singapore", country: "Singapore", iata: "SIN", tz: "Asia/Singapore", lonLat: [103.82, 1.35], head: "Mei Lin Tan", headcount: 22, status: "Operational", costCenter: "CC-SIN", address: "Robinson Rd 71", opened: "2021" },
  { id: "gru", city: "São Paulo", country: "Brazil", iata: "GRU", tz: "America/Sao_Paulo", lonLat: [-46.63, -23.55], head: "Rafael Costa", headcount: 6, status: "Opening", costCenter: "CC-GRU", address: "Av. Paulista 1000 (fit-out)", opened: "2026" },
  { id: "tyo", city: "Tokyo", country: "Japan", iata: "HND", tz: "Asia/Tokyo", lonLat: [139.69, 35.69], head: "Kenji Mori", headcount: 9, status: "Under review", costCenter: "CC-TYO", address: "Shibuya 2-21 (serviced office)", opened: "2024" },
];
export const branchOf = (id: string) => companyBranches.find((b) => b.id === id)!;
export const branchStatus: Record<BranchStatus, Status> = { Operational: "onTime", Opening: "info", "Under review": "watch" };

// ── Assets ──────────────────────────────────────────────────────────────────
export const assetKinds = ["Property", "Vehicle", "Equipment", "IT", "IP"] as const;
export type AssetKind = (typeof assetKinds)[number];
export type AssetStatus = "In use" | "Service due" | "Idle" | "Disposed";
export interface Asset { id: string; kind: AssetKind; name: string; branchId: string; value: number; acquired: string; nextService?: string; status: AssetStatus }

export const sampleAssets: Asset[] = [
  { id: "a1", kind: "Property", name: "HQ floors 3–4 (owned)", branchId: "mil", value: 4_200_000, acquired: "2016-03-01", nextService: "2026-11-12", status: "In use" },
  { id: "a2", kind: "Property", name: "Logistics bay, Rho", branchId: "mil", value: 860_000, acquired: "2020-06-15", status: "In use" },
  { id: "a3", kind: "Vehicle", name: "Delivery van · EV", branchId: "mil", value: 48_000, acquired: "2024-02-10", nextService: "2026-10-28", status: "Service due" },
  { id: "a4", kind: "Equipment", name: "Studio lighting rig", branchId: "nyc", value: 72_000, acquired: "2023-09-01", nextService: "2026-12-04", status: "In use" },
  { id: "a5", kind: "IT", name: "Laptop fleet (46)", branchId: "nyc", value: 98_000, acquired: "2025-01-20", status: "In use" },
  { id: "a6", kind: "Vehicle", name: "Branch car · hybrid", branchId: "lon", value: 36_000, acquired: "2023-04-11", nextService: "2027-01-15", status: "In use" },
  { id: "a7", kind: "IT", name: "Server rack · colo", branchId: "lon", value: 140_000, acquired: "2022-11-03", nextService: "2026-11-30", status: "In use" },
  { id: "a8", kind: "Equipment", name: "Showroom fixtures", branchId: "dxb", value: 55_000, acquired: "2022-08-08", status: "In use" },
  { id: "a9", kind: "IT", name: "Meeting room AV (4)", branchId: "sin", value: 31_000, acquired: "2021-10-01", nextService: "2026-08-20", status: "In use" },
  { id: "a10", kind: "Equipment", name: "Office fit-out", branchId: "gru", value: 210_000, acquired: "2026-07-01", status: "In use" },
  { id: "a11", kind: "IT", name: "Spare laptops (12)", branchId: "tyo", value: 18_000, acquired: "2024-05-01", status: "Idle" },
  { id: "a12", kind: "IP", name: "Halcyon trademark (EU, US)", branchId: "mil", value: 320_000, acquired: "2015-01-01", nextService: "2026-12-31", status: "In use" },
];
export const assetStatus: Record<AssetStatus, Status> = { "In use": "onTime", "Service due": "watch", Idle: "info", Disposed: "critical" };

// ── Contracts (vendors and services the company buys) ───────────────────────
export const contractCategories = ["Facilities", "IT / SaaS", "Legal", "Logistics", "Insurance", "Travel"] as const;
export type ContractCategory = (typeof contractCategories)[number];
export type ContractStatus = "Active" | "Renewing" | "Renewed" | "Cancelled";
export interface Contract {
  id: string; vendor: string; what: string; category: ContractCategory; branchId: string; annual: number;
  start: string; renewal: string; noticeDays: number; status: ContractStatus;
}

export const sampleContracts: Contract[] = [
  { id: "c1", vendor: "Hudson Square Realty", what: "Office lease · NYC", category: "Facilities", branchId: "nyc", annual: 540_000, start: "2021-11-01", renewal: "2026-10-31", noticeDays: 60, status: "Renewing" },
  { id: "c2", vendor: "CloudCore", what: "Cloud hosting · group", category: "IT / SaaS", branchId: "mil", annual: 186_000, start: "2024-01-01", renewal: "2026-12-31", noticeDays: 90, status: "Active" },
  { id: "c3", vendor: "Studio Legale Brera", what: "Corporate counsel", category: "Legal", branchId: "mil", annual: 96_000, start: "2023-04-01", renewal: "2027-03-31", noticeDays: 30, status: "Active" },
  { id: "c4", vendor: "Atlas Freight", what: "EU and US logistics", category: "Logistics", branchId: "mil", annual: 148_000, start: "2025-07-01", renewal: "2026-06-30", noticeDays: 45, status: "Renewed" },
  { id: "c5", vendor: "Meridian Insurance", what: "Group property and liability", category: "Insurance", branchId: "mil", annual: 74_000, start: "2025-01-01", renewal: "2026-12-31", noticeDays: 60, status: "Active" },
  { id: "c6", vendor: "Clerkenwell Workspaces", what: "Office lease · London", category: "Facilities", branchId: "lon", annual: 310_000, start: "2022-02-01", renewal: "2027-01-31", noticeDays: 90, status: "Active" },
  { id: "c7", vendor: "Gulf Facilities", what: "Cleaning and security · DIFC", category: "Facilities", branchId: "dxb", annual: 42_000, start: "2025-09-01", renewal: "2026-08-31", noticeDays: 30, status: "Renewed" },
  { id: "c8", vendor: "Robinson Serviced Offices", what: "Office · Singapore", category: "Facilities", branchId: "sin", annual: 168_000, start: "2024-04-01", renewal: "2027-03-31", noticeDays: 60, status: "Active" },
  { id: "c9", vendor: "Shibuya Desk", what: "Serviced office · Tokyo", category: "Facilities", branchId: "tyo", annual: 54_000, start: "2024-05-01", renewal: "2026-11-30", noticeDays: 30, status: "Active" },
  { id: "c10", vendor: "Paulista Build", what: "Fit-out · São Paulo", category: "Facilities", branchId: "gru", annual: 120_000, start: "2026-04-01", renewal: "2026-12-15", noticeDays: 15, status: "Active" },
  { id: "c11", vendor: "Travel partners via PFLAY", what: "Flights, hotels, trains · booked and paid at partners", category: "Travel", branchId: "mil", annual: 0, start: "2026-01-01", renewal: "2026-12-31", noticeDays: 0, status: "Active" },
  { id: "c12", vendor: "WorkSuite", what: "Email, docs and HR seats", category: "IT / SaaS", branchId: "mil", annual: 61_000, start: "2025-02-01", renewal: "2027-01-31", noticeDays: 30, status: "Active" },
];
export const contractStatus: Record<ContractStatus, Status> = { Active: "onTime", Renewing: "watch", Renewed: "info", Cancelled: "critical" };
// The last day to give notice before a renewal.
export const noticeBy = (c: Contract) => addDays(c.renewal, -c.noticeDays);

// ── Team ────────────────────────────────────────────────────────────────────
export interface Person { id: string; name: string; role: string; branchId: string; owner?: boolean }
export const people: Person[] = [
  { id: "p0", name: "You", role: "Owner · CEO", branchId: "mil", owner: true },
  { id: "p1", name: "Giulia Ferri", role: "Head of HQ · COO", branchId: "mil" },
  { id: "p2", name: "Luca Bianchi", role: "Finance lead", branchId: "mil" },
  { id: "p3", name: "Sara Conti", role: "Operations", branchId: "mil" },
  { id: "p4", name: "Daniel Okafor", role: "Branch head", branchId: "nyc" },
  { id: "p5", name: "Ava Lindqvist", role: "Sales lead · Americas", branchId: "nyc" },
  { id: "p6", name: "Marcus Hale", role: "Facilities", branchId: "nyc" },
  { id: "p7", name: "Priya Raman", role: "Branch head", branchId: "lon" },
  { id: "p8", name: "Tom Ashford", role: "IT lead", branchId: "lon" },
  { id: "p9", name: "Omar Haddad", role: "Branch head", branchId: "dxb" },
  { id: "p10", name: "Mei Lin Tan", role: "Branch head · APAC", branchId: "sin" },
  { id: "p11", name: "Rafael Costa", role: "Branch head (opening)", branchId: "gru" },
  { id: "p12", name: "Kenji Mori", role: "Country manager", branchId: "tyo" },
];

// ── Budgets: one per cost center per quarter. Q1–Q3 are closed; Q4 actual is to date, before live trip spend. ──
export interface Budget { costCenter: string; q: Quarter; plan: number; actual: number }
const budgetRows: [string, number[], number[]][] = [
  // cost center, plan Q1–Q4, actual Q1–Q4 (Q4 = to date)
  ["CC-MIL", [1_240_000, 1_260_000, 1_250_000, 1_300_000], [1_198_000, 1_284_000, 1_231_000, 702_000]],
  ["CC-NYC", [780_000, 790_000, 800_000, 820_000], [771_000, 812_000, 836_000, 433_000]],
  ["CC-LON", [520_000, 520_000, 530_000, 540_000], [498_000, 517_000, 529_000, 288_000]],
  ["CC-DXB", [210_000, 215_000, 220_000, 230_000], [204_000, 219_000, 214_000, 121_000]],
  ["CC-SIN", [260_000, 260_000, 270_000, 275_000], [255_000, 262_000, 281_000, 140_000]],
  ["CC-GRU", [0, 120_000, 260_000, 310_000], [0, 96_000, 244_000, 203_000]],
  ["CC-TYO", [90_000, 90_000, 90_000, 80_000], [86_000, 88_000, 97_000, 39_000]],
];
export const budgets: Budget[] = budgetRows.flatMap(([cc, plan, actual]) => quarters.map((q, i) => ({ costCenter: cc, q, plan: plan[i], actual: actual[i] })));

// ── Quarter plan ────────────────────────────────────────────────────────────
export const planKinds = ["Objective", "Key result", "Milestone", "Operation", "Visit", "Meeting"] as const;
export type PlanKind = (typeof planKinds)[number];
export const planStatuses = ["Planned", "On track", "At risk", "Blocked", "Done"] as const;
export type PlanStatus = (typeof planStatuses)[number];
export interface Travel { origin: string; destination: string; start_date: string; end_date: string }
export interface PlanItem {
  id: string; q: Quarter; kind: PlanKind; title: string; branchId: string; date: string; end?: string;
  owner: string; status: PlanStatus; progress: number; parentId?: string; travel?: Travel; note?: string;
}
export const planStatus: Record<PlanStatus, Status> = { Planned: "info", "On track": "onTime", "At risk": "watch", Blocked: "critical", Done: "onTime" };
export const isOpenItem = (i: PlanItem) => i.status !== "Done";

export const samplePlan: PlanItem[] = [
  // Q1
  { id: "o1", q: "Q1", kind: "Objective", title: "Stabilise group margins", branchId: "mil", date: "2026-03-31", owner: "You", status: "Done", progress: 100 },
  { id: "k11", q: "Q1", kind: "Key result", title: "Opex within 2% of plan in every branch", branchId: "mil", date: "2026-03-31", owner: "Luca Bianchi", status: "Done", progress: 100, parentId: "o1" },
  { id: "k12", q: "Q1", kind: "Key result", title: "Renegotiate 3 vendor contracts", branchId: "mil", date: "2026-03-31", owner: "Sara Conti", status: "Done", progress: 100, parentId: "o1" },
  { id: "v1", q: "Q1", kind: "Visit", title: "London branch review", branchId: "lon", date: "2026-02-10", end: "2026-02-12", owner: "You", status: "Done", progress: 100,
    travel: { origin: "MXP", destination: "LHR", start_date: "2026-02-10", end_date: "2026-02-12" } },
  // Q2
  { id: "o2", q: "Q2", kind: "Objective", title: "Open São Paulo", branchId: "gru", date: "2026-06-30", owner: "You", status: "Done", progress: 100 },
  { id: "k21", q: "Q2", kind: "Key result", title: "Lease signed and fit-out started", branchId: "gru", date: "2026-05-15", owner: "Rafael Costa", status: "Done", progress: 100, parentId: "o2" },
  { id: "k22", q: "Q2", kind: "Key result", title: "First 5 hires onboarded", branchId: "gru", date: "2026-06-30", owner: "Rafael Costa", status: "Done", progress: 100, parentId: "o2" },
  { id: "m2", q: "Q2", kind: "Milestone", title: "Logistics contract renewed", branchId: "mil", date: "2026-06-30", owner: "Sara Conti", status: "Done", progress: 100 },
  { id: "v2", q: "Q2", kind: "Visit", title: "Singapore + Tokyo APAC tour", branchId: "sin", date: "2026-05-04", end: "2026-05-11", owner: "You", status: "Done", progress: 100,
    travel: { origin: "MXP", destination: "SIN", start_date: "2026-05-04", end_date: "2026-05-11" } },
  // Q3
  { id: "o3", q: "Q3", kind: "Objective", title: "Grow Americas revenue", branchId: "nyc", date: "2026-09-30", owner: "Ava Lindqvist", status: "Done", progress: 100 },
  { id: "k31", q: "Q3", kind: "Key result", title: "+12% NYC pipeline vs Q2", branchId: "nyc", date: "2026-09-30", owner: "Ava Lindqvist", status: "Done", progress: 100, parentId: "o3" },
  { id: "op3", q: "Q3", kind: "Operation", title: "Group-wide security audit", branchId: "lon", date: "2026-08-03", end: "2026-08-28", owner: "Tom Ashford", status: "Done", progress: 100 },
  // Q4 — the live quarter
  { id: "o4", q: "Q4", kind: "Objective", title: "Close 2026 above plan, ready for 2027", branchId: "mil", date: "2026-12-31", owner: "You", status: "On track", progress: 58 },
  { id: "k41", q: "Q4", kind: "Key result", title: "Renew NYC lease on better terms", branchId: "nyc", date: "2026-10-31", owner: "Daniel Okafor", status: "At risk", progress: 40, parentId: "o4" },
  { id: "k42", q: "Q4", kind: "Key result", title: "São Paulo fully operational", branchId: "gru", date: "2026-12-15", owner: "Rafael Costa", status: "On track", progress: 70, parentId: "o4" },
  { id: "k43", q: "Q4", kind: "Key result", title: "Decide Tokyo: grow or close", branchId: "tyo", date: "2026-11-30", owner: "You", status: "At risk", progress: 25, parentId: "o4" },
  { id: "k44", q: "Q4", kind: "Key result", title: "2027 budget approved by the board", branchId: "mil", date: "2026-12-18", owner: "Luca Bianchi", status: "Planned", progress: 10, parentId: "o4" },
  { id: "pv-nyc", q: "Q4", kind: "Visit", title: "New York branch review", branchId: "nyc", date: "2026-10-21", end: "2026-10-24", owner: "You", status: "On track", progress: 50,
    travel: { origin: "MXP", destination: "JFK", start_date: "2026-10-21", end_date: "2026-10-24" }, note: "This trip" },
  { id: "mt1", q: "Q4", kind: "Meeting", title: "Lease negotiation · Hudson Square Realty", branchId: "nyc", date: "2026-10-22", owner: "Daniel Okafor", status: "At risk", progress: 0, parentId: "pv-nyc" },
  { id: "mt2", q: "Q4", kind: "Meeting", title: "Americas pipeline review", branchId: "nyc", date: "2026-10-23", owner: "Ava Lindqvist", status: "Planned", progress: 0, parentId: "pv-nyc" },
  { id: "op4", q: "Q4", kind: "Operation", title: "Year-end inventory and asset count", branchId: "mil", date: "2026-12-01", end: "2026-12-12", owner: "Sara Conti", status: "Planned", progress: 0 },
  { id: "v4", q: "Q4", kind: "Visit", title: "Dubai branch · 2027 planning", branchId: "dxb", date: "2026-11-16", end: "2026-11-19", owner: "You", status: "Planned", progress: 0,
    travel: { origin: "MXP", destination: "DXB", start_date: "2026-11-16", end_date: "2026-11-19" } },
  { id: "v5", q: "Q4", kind: "Visit", title: "Tokyo decision visit", branchId: "tyo", date: "2026-11-09", end: "2026-11-13", owner: "You", status: "Planned", progress: 0,
    travel: { origin: "MXP", destination: "HND", start_date: "2026-11-09", end_date: "2026-11-13" } },
  { id: "m4", q: "Q4", kind: "Milestone", title: "Board meeting · 2027 budget", branchId: "mil", date: "2026-12-18", owner: "You", status: "Planned", progress: 0 },
];

// The sample trip (Milan → JFK) is the New York visit: tagged business by default.
export const nycVisitTag = { branchId: "nyc", costCenter: "CC-NYC", purpose: "New York branch review", visitId: "pv-nyc" };

// Book travel for a visit: opens Explore with the route and dates filled in, tagged with the plan item.
export const exploreHref = (i: PlanItem) => {
  if (!i.travel) return null;
  const q = new URLSearchParams({ mode: "flights", ...i.travel, ref: i.id });
  return `/explore?${q}`;
};

// ── Calendar: plan items plus contract renewals, notice deadlines and asset services, per quarter ──
export type EntryKind = PlanKind | "Renewal" | "Notice" | "Service" | "Runs";
export interface CalendarEntry { id: string; date: string; end?: string; kind: EntryKind; title: string; branchId: string; status: Status; href: string }

export function calendarEntries(q: Quarter, plan: PlanItem[], contracts: Contract[], assets: Asset[]): CalendarEntry[] {
  const inQ = (d: string) => d.startsWith(String(YEAR)) && quarterOf(d) === q;
  return [
    ...plan.filter((i) => i.q === q && i.kind !== "Key result" && i.kind !== "Objective").map((i) => ({
      id: i.id, date: i.date, end: i.end, kind: i.kind as EntryKind, title: i.title, branchId: i.branchId, status: planStatus[i.status], href: `/business/plan#item=${i.id}`,
    })),
    ...contracts.filter((c) => c.status !== "Cancelled" && inQ(c.renewal)).map((c) => ({
      id: `r-${c.id}`, date: c.renewal, kind: "Renewal" as const, title: `${c.vendor} renews`, branchId: c.branchId, status: contractStatus[c.status], href: `/business/contracts#contract=${c.id}`,
    })),
    ...contracts.filter((c) => c.status === "Active" || c.status === "Renewing").filter((c) => c.noticeDays > 0 && inQ(noticeBy(c))).map((c) => ({
      id: `n-${c.id}`, date: noticeBy(c), kind: "Notice" as const, title: `Notice deadline · ${c.vendor}`, branchId: c.branchId, status: "watch" as Status, href: `/business/contracts#contract=${c.id}`,
    })),
    ...assets.filter((a) => a.nextService && a.status !== "Disposed" && inQ(a.nextService)).map((a) => ({
      id: `s-${a.id}`, date: a.nextService!, kind: "Service" as const, title: `Service · ${a.name}`, branchId: a.branchId, status: assetStatus[a.status], href: `/business/assets#asset=${a.id}`,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));
}

// Plan vs actual for a cost center; the current quarter adds live company spend from the trip.
export function budgetFor(costCenter: string, q: Quarter, tripSpend = 0) {
  const b = budgets.find((x) => x.costCenter === costCenter && x.q === q) ?? { costCenter, q, plan: 0, actual: 0 };
  const actual = b.actual + (q === currentQuarter ? tripSpend : 0);
  return { plan: b.plan, actual, used: b.plan ? actual / b.plan : 0, left: b.plan - actual };
}
export const budgetStatus = (used: number, closed: boolean): Status =>
  used > 1.02 ? "delayed" : closed ? "onTime" : used > 0.9 ? "watch" : "onTime";

// ── Business Journey: the single record of company operations (like the trip's Journey Timeline) ──
// Lane 0 = trunk (plan, contracts, assets, budget, team, operating-matrix processes); lane 1 = travel, which branches off for a trip and merges back.
export const opKinds = ["Plan", "Contract", "Asset", "Budget", "Travel", "Team", "Branch", "Process"] as const;
export type OpKind = (typeof opKinds)[number];
// Process entries (kind "Process") also carry what happened to which process: a state change, a run starting, a step
// done, a run finished, a deviation, a review, the business model, a value-chain case, its stages and the events
// processes emitted. The operating matrix, the operations journal, the value chain and the wheel read these.
export type OpEvent = "state" | "run-start" | "step" | "run-done" | "deviation" | "review" | "archive" | "model" | "case-open" | "stage" | "event"
  | "reschedule" | "reassign" | "escalate" | "approval-request" | "approval";
export interface OpEntry {
  id: string; date: string; time?: string; kind: OpKind; title: string; detail: string; branchId: string;
  amount?: number; href?: string; lane: 0 | 1; fork?: boolean; merge?: boolean; live?: boolean; status?: Status;
  procId?: string; fn?: string; op?: string; event?: OpEvent; runId?: string; step?: number;
  state?: "Running" | "HQ" | "Partial" | "Gap" | "N/A";
  // Triage of an overdue run: a new due date (`reschedule`), a new owner at the branch (`reassign`). Both hold until the
  // next finished run.
  due?: string; owner?: string;
  // Agent runs and approvals (ADR 0014): the agent that ran a run and how many steps it has; an agent's prepared step
  // waiting for named people (`approval-request`) and each person's decision on it (`approval`, with `by` and `ok`).
  agent?: string; stepCount?: number;
  approval?: { id: string; mode: "approve" | "two-person"; approvers: string[]; agent: string; by?: string; ok?: boolean };
  // Archive: the month ("YYYY-MM") an `archive` entry closes; its runs are frozen.
  period?: string;
  // Value chain: the business model setting, a case (one sale moving through the chain), the stage it reached and
  // the events processes emitted.
  model?: "both" | "service" | "product"; caseId?: string; stage?: string; signal?: string;
}

// What already happened in 2026 before today, derived from the sample records.
export function seedLog(): OpEntry[] {
  const inYear = (d: string) => d.startsWith(String(YEAR)) && d <= asOf;
  const ops: OpEntry[] = [
    ...samplePlan.filter((i) => i.status === "Done" && i.kind !== "Visit").map((i): OpEntry => ({
      id: `log-${i.id}`, date: i.end ?? i.date, kind: "Plan", title: `${i.kind} done · ${i.title}`, detail: `${i.q} · owner ${i.owner}`,
      branchId: i.branchId, href: `/business/plan#item=${i.id}`, lane: 0, status: "onTime",
    })),
    // Past visits: the trip leaves the trunk and comes back.
    ...samplePlan.filter((i) => i.kind === "Visit" && i.status === "Done").flatMap((i): OpEntry[] => [
      { id: `log-${i.id}-out`, date: i.date, kind: "Travel", title: `Trip out · ${i.title}`, detail: `${i.travel!.origin} → ${i.travel!.destination}`,
        branchId: i.branchId, href: `/business/plan#item=${i.id}`, lane: 1, fork: true },
      { id: `log-${i.id}-back`, date: i.end ?? i.date, kind: "Travel", title: `Back · ${i.title}`, detail: `${i.travel!.destination} → ${i.travel!.origin} · report filed`,
        branchId: i.branchId, href: `/business/plan#item=${i.id}`, lane: 1, merge: true, status: "onTime" },
    ]),
    ...sampleContracts.filter((c) => inYear(c.start)).map((c): OpEntry => ({
      id: `log-${c.id}-start`, date: c.start, kind: "Contract", title: `Contract signed · ${c.vendor}`, detail: `${c.what} · renews ${shortDate(c.renewal)}`,
      branchId: c.branchId, amount: c.annual || undefined, href: `/business/contracts#contract=${c.id}`, lane: 0,
    })),
    ...sampleContracts.filter((c) => c.status === "Renewed" && inYear(c.renewal)).map((c): OpEntry => ({
      id: `log-${c.id}-renew`, date: c.renewal, kind: "Contract", title: `Renewed · ${c.vendor}`, detail: c.what,
      branchId: c.branchId, amount: c.annual, href: `/business/contracts#contract=${c.id}`, lane: 0, status: "info",
    })),
    ...sampleAssets.filter((a) => inYear(a.acquired)).map((a): OpEntry => ({
      id: `log-${a.id}`, date: a.acquired, kind: "Asset", title: `Asset added · ${a.name}`, detail: `${a.kind} · ${branchOf(a.branchId).city}`,
      branchId: a.branchId, amount: a.value, href: `/business/assets#asset=${a.id}`, lane: 0,
    })),
    { id: "log-gru-open", date: "2026-06-30", kind: "Branch", title: "Branch opened · São Paulo", detail: "Opening · 6 people · fit-out running", branchId: "gru", href: "/business/branches#branch=gru", lane: 0, status: "info" },
    // Quarter closes: budget plan vs actual, all cost centers.
    ...quarters.filter((q) => quarterState(q) === "closed").map((q): OpEntry => {
      const rows = budgets.filter((b) => b.q === q);
      const plan = rows.reduce((s, b) => s + b.plan, 0);
      const actual = rows.reduce((s, b) => s + b.actual, 0);
      return { id: `log-close-${q}`, date: quarterMonths(q)[2].key + `-${quarterMonths(q)[2].days}`, kind: "Budget", title: `${q} closed`,
        detail: `Plan ${euro(plan)} · actual ${euro(actual)}`, branchId: "mil", amount: actual, href: `/business/budget#q=${q}`, lane: 0,
        status: budgetStatus(actual / plan, true) };
    }),
  ];
  return ops.sort((a, b) => a.date.localeCompare(b.date));
}
