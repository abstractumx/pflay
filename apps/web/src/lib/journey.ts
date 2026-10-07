// Journey Timeline sample data. Spec: product doc §5.12.

export type NodeType = "transit" | "stay" | "incident" | "encounter" | "expense" | "note" | "milestone" | "event" | "status";

// An incident changed cost, time, inventory or safety. Gate and platform changes are "status" nodes unless promoted.
export const incidentKinds = ["Delay", "Cancellation", "Missed connection", "Bag", "Medical", "Theft", "Refusal at security", "Other"] as const;
export type IncidentKind = (typeof incidentKinds)[number];
export type Severity = "Low" | "Medium" | "High" | "Critical";
export type Payer = "Traveller" | "Airline" | "Insurer" | "Unknown";
export type Impact = "Safe" | "Tight" | "Blocked";
export const incidentStates = ["Open", "Needs document", "Claim drafted", "With insurer", "Resolved"] as const;
export type IncidentState = (typeof incidentStates)[number];
export const dispositions = ["Refunded", "Claimed", "Absorbed", "False alarm"] as const;
export type Disposition = (typeof dispositions)[number];

export interface IncidentInfo {
  kind: IncidentKind;
  severity: Severity;
  payer: Payer;
  impact: Impact; // on the next phase
  state: IncidentState;
  disposition?: Disposition; // required once Resolved
  pinned?: boolean; // the user pinned it to the Emergency line
  packDiff?: boolean; // the pack diff is attached
}

export function defaultSeverity(kind: IncidentKind, impact: Impact): Severity {
  if (impact === "Blocked") return "Critical";
  if (["Medical", "Theft", "Refusal at security", "Missed connection", "Cancellation"].includes(kind)) return "High";
  if (kind === "Delay" || kind === "Bag") return impact === "Tight" ? "High" : "Medium";
  return "Low";
}

export const incidentOf = (kind: IncidentKind, extra: Partial<IncidentInfo> = {}): IncidentInfo => {
  const impact = extra.impact ?? "Safe";
  return { kind, severity: defaultSeverity(kind, impact), payer: "Unknown", impact, state: "Open", ...extra };
};

// Emergency line only for medical or safety incidents, or when the user pins it.
export const isSafetyIncident = (n: { incident?: IncidentInfo }) =>
  !!n.incident && (n.incident.kind === "Medical" || n.incident.kind === "Theft" || !!n.incident.pinned);

export const isOpenIncident = (n: { type: string; deleted?: unknown; incident?: IncidentInfo }) =>
  n.type === "incident" && !n.deleted && n.incident?.state !== "Resolved";

// A booked train on the timeline. Station ids come from the station directory; the seller holds the money.
export interface TrainInfo {
  bookingId: string;
  fromId: string;
  from: string;
  toId: string;
  to: string;
  depart: string; // local ISO
  arrive: string;
  trains: string; // "Trenitalia FR 9615 → SNCF TGV 1712"
  travelClass?: string;
  reference?: string;
  coach?: string;
  seat?: string;
  walletUrl?: string;
  pdfUrl?: string;
  cancelBy?: string;
  payer: string;
  seller: string;
}

// A train delay or platform change becomes an incident only if it costs money, misses a connection,
// or blocks the next phase; otherwise it stays a status node on the train.
export const railChangeQualifies = (missedConnection: boolean, cash = 0, blocksNext = false) => missedConnection || cash > 0 || blocksNext;

// A gate or platform change becomes an incident only if it hurt: tight buffer, a missed bag, or money spent.
export const gateChangeQualifies = (bufferMin: number, missedBag = false, cash = 0) => bufferMin < 45 || missedBag || cash > 0;

// Events: what the traveller did between phases. Custom uses the same fields, named by the user.
export const eventKinds = ["Social meeting", "Cinema", "Sport", "Relax", "Gym", "Club", "Restaurant", "Museum", "Show", "Tour", "Custom"] as const;
export type EventKind = (typeof eventKinds)[number];

export interface EventInfo {
  kind: EventKind;
  custom?: string; // name for a Custom event
  start: string; // local HH:MM
  end: string;
  people: string[]; // each also becomes an encounter node
  payer: "You" | "Partner";
  payerName?: string;
  recorded?: number; // amount on the bill; counts as your cash only when you paid
  planned: boolean; // planned vs extra
  gapId?: string; // free-time gap this event used
  receipt: boolean; // receipt photo or scan attached
}
export type AppleLink = "Wallet" | "Calendar" | "Contacts" | "Photos" | "Maps" | "Weather" | "Reminders" | "Apple Pay";
export type PhaseId = "plan" | "pack" | "preflight" | "flight" | "arrival" | "ontrip" | "prereturn" | "return" | "close";
export type CostCategory = "Flight" | "Hotel" | "Food" | "Transport" | "Unexpected" | "Activities" | "Services" | "Trains" | "Art";

// One color per phase for the timeline's trunk, markers and phase headers. Deviation branches stay yellow.
export const phaseColor: Record<PhaseId, string> = {
  plan: "#a1a1aa", pack: "#63e6e2", preflight: "#5ac8fa", flight: "#0a84ff", arrival: "#bf5af2",
  ontrip: "#30d158", prereturn: "#ff9f0a", return: "#ff375f", close: "#8e8cff",
};

export interface Attachment { id: string; kind: "photo" | "video"; name: string; url: string; size: number }

export interface JourneyNode {
  id: string;
  time: string; // local
  utc: string;
  type: NodeType;
  title: string;
  detail: string;
  place: string;
  coords: string;
  weather?: string;
  cost?: number; // delta vs plan, EUR
  amount?: number; // actual spend, EUR (feeds the cost dashboard)
  category?: CostCategory;
  phase: PhaseId;
  origin?: string; // the page that wrote this node, when not the sample plan
  waitMin?: number; // elapsed wait or delay on this node (time cost, non-cash)
  manual?: boolean; // added by the traveller from the Now line: only these can be deleted
  deleted?: { at: string; reason: string }; // deleted nodes stay as a trace and leave every total
  attachments?: Attachment[];
  event?: EventInfo;
  incident?: IncidentInfo;
  statusOf?: string; // status nodes: the node whose status changed (e.g. the flight)
  train?: TrainInfo; // a booked train (trunk node), from the Explore hand-off
  parentEvent?: string; // encounter nodes written by an event
  rateOverride?: number; // EUR/h for this node only
  companyPaid?: boolean; // business trip: false = personal (left out of company spend); unset = company
  chargeTo?: string; // business trip: the branch whose budget this company expense is charged to (moved in Wallet); unset = the trip's branch
  source: string;
  lane: 0 | 1; // 0 = trunk (plan), 1 = branch (deviation)
  branch?: string;
  fork?: boolean; // a branch leaves the trunk at this node
  merge?: boolean; // the branch rejoins the trunk at this node
  state: "done" | "upcoming";
  links: AppleLink[];
  media?: { kind: "photo" | "voice"; label: string; duration?: string };
  person?: { name: string; role: string; context: string };
  pending?: boolean; // created offline / not yet in iCloud
}

export interface Branch {
  id: string;
  name: string;
  cause: string;
  status: "merged" | "open";
  cost: number;
  minutes: number;
}

export const branches: Branch[] = [
  { id: "delay", name: "Shuttle delay", cause: "Operator delay 40 min", status: "merged", cost: 47, minutes: 40 },
];

export const nowLabel = "11:42";

export const journey: JourneyNode[] = [
  { id: "n0", time: "06:50", utc: "04:50Z", type: "milestone", title: "Pack inventory sealed", detail: "Root node · 3 bags · 19 items · 4 high-value",
    place: "Home, Milan", coords: "45.4642N 009.1900E", source: "Pack inventory", lane: 0, state: "done", links: ["Wallet"], phase: "pack", origin: "/trips/pack" },
  { id: "n0m", time: "06:55", utc: "04:55Z", type: "note", title: "Medical declared", detail: "2 medications (1 essential) · allergies · emergency contact · reviewed",
    place: "Home, Milan", coords: "45.4642N 009.1900E", source: "Pack inventory · private", lane: 0, state: "done", links: [], phase: "pack", origin: "/trips/pack" },
  { id: "n1", time: "07:30", utc: "05:30Z", type: "note", title: "Packing list complete", detail: "14/14 items · 9.8 kg cabin bag",
    place: "Home, Milan", coords: "45.4642N 009.1900E", source: "Reminders", lane: 0, state: "done", links: ["Reminders"], phase: "pack" },
  { id: "n2", time: "08:15", utc: "06:15Z", type: "milestone", title: "Left home", detail: "Departure milestone · on schedule",
    place: "Via Solferino, Milan", coords: "45.4766N 009.1876E", weather: "17° clear", source: "Maps", lane: 0, state: "done", links: ["Maps", "Weather"], phase: "preflight" },
  { id: "n3", time: "08:40", utc: "06:40Z", type: "transit", title: "Shuttle LIN → MXP", detail: "Planned transfer · booked",
    place: "Linate Airport", coords: "45.4451N 009.2767E", amount: 22, category: "Transport", source: "Calendar", lane: 0, fork: true, state: "done", links: ["Calendar", "Wallet"], phase: "preflight" },
  { id: "n4", time: "08:52", utc: "06:52Z", type: "incident", title: "Shuttle delayed 40 min", detail: "Opens branch “Shuttle delay” · rebooked transfer · buffer 2h 55m → 2h 15m",
    place: "A8 motorway, km 12", coords: "45.5612N 008.9934E", cost: 29, amount: 29, category: "Unexpected", waitMin: 40, source: "Operator feed", lane: 1, branch: "delay",
    incident: { kind: "Delay", severity: "Medium", payer: "Traveller", impact: "Safe", state: "Open" }, state: "done", links: ["Maps"], phase: "preflight" },
  { id: "n5", time: "09:05", utc: "07:05Z", type: "expense", title: "Meal during delay", detail: "Autogrill · coffee + panino",
    place: "Autogrill Villoresi", coords: "45.5701N 008.9512E", cost: 18, amount: 18, category: "Food", source: "Apple Pay", lane: 1, branch: "delay", state: "done", links: ["Apple Pay"], phase: "preflight" },
  { id: "n6", time: "09:12", utc: "07:12Z", type: "note", title: "Voice memo", detail: "Moved the 15:00 call to Monday",
    place: "Autogrill Villoresi", coords: "45.5701N 008.9512E", source: "Voice capture", lane: 1, branch: "delay", state: "done", links: ["Calendar"],
    media: { kind: "voice", label: "Call with office", duration: "0:42" }, phase: "preflight" },
  { id: "n7", time: "09:30", utc: "07:30Z", type: "milestone", title: "At Malpensa, back on plan", detail: "Merge · branch closed · total +€47, +40 min",
    place: "Malpensa T1", coords: "45.6306N 008.7281E", weather: "19° clear", source: "Location", lane: 0, merge: true, state: "done", links: ["Maps"], phase: "preflight" },
  { id: "n8", time: "09:48", utc: "07:48Z", type: "expense", title: "Fast-track security", detail: "Unplanned · saved ≈ 14 min",
    place: "Malpensa T1 security", coords: "45.6302N 008.7275E", cost: 12, amount: 12, category: "Unexpected", source: "Apple Pay", lane: 0, state: "done", links: ["Apple Pay"], phase: "preflight" },
  { id: "n9e", time: "10:15", utc: "08:15Z", type: "event", title: "Espresso with Marco", detail: "Caffè before security closed for the morning rush",
    place: "Caffè Milano, Malpensa T1 airside", coords: "45.6304N 008.7279E", source: "You", lane: 0, state: "done", links: ["Maps", "Contacts"], phase: "preflight",
    manual: true, event: { kind: "Social meeting", start: "10:15", end: "10:45", people: ["Marco Bianchi"], payer: "Partner", payerName: "Marco", recorded: 8.5, planned: false, receipt: false } },
  { id: "n9m", time: "10:15", utc: "08:15Z", type: "encounter", title: "Met Marco Bianchi", detail: "At Espresso with Marco",
    place: "Caffè Milano, Malpensa T1 airside", coords: "45.6304N 008.7279E", source: "Event", lane: 0, state: "done", links: ["Contacts"], phase: "preflight",
    parentEvent: "n9e", person: { name: "Marco Bianchi", role: "Colleague, Milan office", context: "Met at Espresso with Marco (Social meeting)" } },
  { id: "n9", time: "11:25", utc: "09:25Z", type: "encounter", title: "Met Sara Lind", detail: "Lufthansa Innovation Hub · lounge",
    place: "Lounge Pergolesi", coords: "45.6309N 008.7290E", source: "You", lane: 0, state: "done", links: ["Contacts", "Reminders"],
    person: { name: "Sara Lind", role: "Partnerships, Lufthansa Innovation Hub", context: "Talked about corporate travel APIs; wants a demo." }, phase: "preflight" },
  { id: "n9g", time: "11:30", utc: "09:30Z", type: "status", statusOf: "n12", title: "Gate B12 → B38", detail: "Status change · boarding time unchanged · buffer safe",
    place: "Malpensa T1 airside", coords: "45.6318N 008.7262E", source: "Cirium", lane: 0, state: "done", links: ["Wallet"], phase: "preflight" },
  { id: "n9b", time: "11:35", utc: "09:35Z", type: "expense", title: "Lounge bar", detail: "Within the food allowance",
    place: "Lounge Pergolesi", coords: "45.6309N 008.7290E", amount: 38, category: "Food", source: "Apple Pay", lane: 0, state: "done", links: ["Apple Pay"], phase: "preflight" },
  { id: "n10", time: "11:40", utc: "09:40Z", type: "note", title: "Photo · Lounge Pergolesi", detail: "Location from photo metadata",
    place: "Lounge Pergolesi", coords: "45.6309N 008.7290E", source: "Photos", lane: 0, state: "done", links: ["Photos"],
    media: { kind: "photo", label: "IMG_4821 · runway view" }, phase: "preflight" },
  { id: "n11", time: "14:05", utc: "12:05Z", type: "milestone", title: "Boarding", detail: "Gate B38 · group 2 · seat 4A",
    place: "Gate B38", coords: "45.6318N 008.7262E", source: "Cirium", lane: 0, state: "upcoming", links: ["Wallet"], phase: "flight" },
  { id: "n12", time: "14:35", utc: "12:35Z", type: "transit", title: "AZ 610 MXP → JFK", detail: "A330-900 · 8h 45m · boarding pass in Wallet",
    place: "Malpensa → JFK", coords: "45.63N 008.72E → 40.64N 073.78W", weather: "En route: light chop", amount: 1084, category: "Flight", source: "Cirium", lane: 0, state: "upcoming", links: ["Wallet", "Calendar", "Weather"], phase: "flight" },
  { id: "n13", time: "17:20", utc: "21:20Z", type: "milestone", title: "Arrive JFK · US border", detail: "ESTA on file · immigration ≈ 35 min",
    place: "JFK Terminal 1", coords: "40.6413N 073.7781W", weather: "14° showers", source: "Calendar", lane: 0, state: "upcoming", links: ["Calendar", "Weather"], phase: "arrival" },
  { id: "n14", time: "18:00", utc: "22:00Z", type: "transit", title: "Driver pickup → Tribeca", detail: "Blacklane · tracks your flight",
    place: "JFK T1 arrivals", coords: "40.6413N 073.7781W", amount: 69, category: "Transport", source: "Blacklane", lane: 0, state: "upcoming", links: ["Maps"], phase: "arrival" },
  { id: "n15", time: "19:00", utc: "23:00Z", type: "stay", title: "Check in · The Greenwich", detail: "2 nights · hotel key in Wallet from 15:00",
    place: "377 Greenwich St, NYC", coords: "40.7197N 074.0100W", amount: 612, category: "Hotel", source: "Booking", lane: 0, state: "upcoming", links: ["Wallet", "Maps"], phase: "ontrip" },
  { id: "n16", time: "20:30", utc: "00:30Z", type: "encounter", title: "Dinner with Daniel Ortiz", detail: "From shared calendar · Locanda Verde",
    place: "Locanda Verde, Tribeca", coords: "40.7198N 074.0098W", source: "Calendar", lane: 0, state: "upcoming", links: ["Calendar", "Contacts"],
    person: { name: "Daniel Ortiz", role: "Founder, Northwind Labs", context: "Planned dinner; companion from shared calendar." }, phase: "ontrip" },
];
