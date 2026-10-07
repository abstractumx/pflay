"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Review, SectionId, WeaponStatus } from "@/lib/declarations";
import { gateChangeQualifies, incidentOf, isOpenIncident, journey, type JourneyNode, type PhaseId } from "@/lib/journey";
import { haptic } from "@/lib/haptics";
import { branchOf, nycVisitTag } from "@/lib/business";
import { airsideWaitMinutes, boardingInMinutes, gates, sched } from "@/lib/schedule";
import type { Lens } from "@/lib/lens";

const phaseOrder: PhaseId[] = ["plan", "pack", "preflight", "flight", "arrival", "ontrip", "prereturn", "return", "close"];

// One trip store: the Journey Timeline's nodes are the single record every page reads from and writes to.

export type NewNode = Omit<JourneyNode, "id" | "time" | "utc" | "state" | "lane" | "links" | "phase"> &
  Partial<Pick<JourneyNode, "links" | "phase" | "lane" | "state">> & { at?: string }; // `at` = local HH:MM, defaults to now; state defaults to "done"

export interface Declarations {
  review: Record<SectionId, Review>;
  child: boolean;
  pet: boolean;
  weapon: boolean;
  weaponStatus: WeaponStatus;
}

export type TripType = "Work" | "Leisure";
export interface Rates { Work: number; Leisure: number; Night: number }
export interface Ledger { time: number; cash: number; waitMin: number }
export interface Frozen extends Ledger { rates: Rates; tripType: TripType }
// A business trip: whose budget it spends (Business → Budget) and which plan item it serves. Spec: §5.17.
export interface TripBusiness { branchId: string; costCenter: string; purpose: string; visitId?: string }

// A live alert shown in the dashboard ticker. It lives only while it is still useful:
// it clears when the traveller acknowledges it (dismiss, or opens it on the timeline)
// or when it goes stale at `expiresAt`. `leaving` holds it briefly for the exit animation.
export interface Alert { id: string; text: string; href: string; level: "watch" | "critical"; expiresAt: number; leaving?: boolean }
const ALERT_EXIT_MS = 500;
const GATE_ALERT_TTL_MS = 2 * 60_000; // a gate change is news for ~2 min, then the gate card carries it

interface TripStore {
  nodes: JourneyNode[];
  addNode: (n: NewNode) => string;
  updateNode: (id: string, patch: Partial<JourneyNode>) => void;
  deleteNode: (id: string, reason: string) => void;
  clockNow: () => string;
  gate: "B38" | "B42";
  alerts: Alert[];
  clearAlert: (id: string) => void;
  currentPhase: PhaseId;
  decl: Declarations;
  setDecl: (patch: Partial<Declarations>) => void;
  archived: boolean;
  setArchived: (v: boolean) => void;
  rates: Rates;
  setRates: React.Dispatch<React.SetStateAction<Rates>>;
  tripType: TripType;
  setTripType: (t: TripType) => void;
  mountedAt: number | null;
  frozen: Frozen | null; // totals and rates frozen at archive
  freeze: (l: Frozen) => void;
  pricing: { rates: Rates; tripType: TripType }; // the rates that price this trip: frozen once archived
  business: TripBusiness | null;
  setBusiness: (b: TripBusiness | null) => void;
  // Wallet: the portfolio ("personal" or a branch id) a credential was moved to; unset = its home (lib/wallet.ts).
  walletHome: Record<string, string>;
  moveWalletItem: (id: string, to: string) => void;
  // Personal / Business lens chosen by the traveller; read it with useLens() (lib/lens.tsx), which applies one-sided pages.
  lens: Lens;
  setLens: (l: Lens) => void;
}

const Ctx = createContext<TripStore | null>(null);

const BASE_MIN = 11 * 60 + 42; // sample trip clock starts at 11:42 local (UTC+2)
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function TripProvider({ children }: { children: React.ReactNode }) {
  const [nodes, setNodes] = useState<JourneyNode[]>(journey);
  const [gate, setGate] = useState<"B38" | "B42">("B38");
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [decl, setDeclState] = useState<Declarations>({
    review: { medical: "reviewed", kids: "none", pets: "none", weapons: "none" },
    child: false, pet: false, weapon: false, weaponStatus: "Declared",
  });
  const [archived, setArchived] = useState(false);
  const [rates, setRates] = useState<Rates>({ Work: 60, Leisure: 25, Night: 80 });
  const [tripType, setTripType] = useState<TripType>("Work");
  const [mountedAt, setMountedAt] = useState<number | null>(null);
  const [frozen, setFrozen] = useState<Frozen | null>(null);
  const [business, setBusiness] = useState<TripBusiness | null>(nycVisitTag);
  const [lens, setLens] = useState<Lens>(nycVisitTag ? "business" : "personal"); // a business trip opens on Business
  const [walletHome, setWalletHome] = useState<Record<string, string>>({});
  const moveWalletItem = useCallback((id: string, to: string) => setWalletHome((h) => ({ ...h, [id]: to })), []);
  const mounted = useRef<number | null>(null);
  const counter = useRef(0);
  const lensRef = useRef(lens);
  useEffect(() => { lensRef.current = lens; }, [lens]);

  const clock = useCallback(() => {
    if (mounted.current === null) mounted.current = Date.now();
    const m = BASE_MIN + Math.floor((Date.now() - mounted.current) / 60000);
    return { time: hhmm(m), utc: `${hhmm(m - 120)}Z` };
  }, []);

  const addNode = useCallback((n: NewNode) => {
    counter.current += 1;
    const id = `x${counter.current}`;
    const { at, ...rest } = n;
    // Spend added in the Personal view is personal; in the Business view it is company spend unless marked otherwise.
    if (lensRef.current === "personal" && (rest.amount ?? 0) > 0 && rest.companyPaid === undefined) rest.companyPaid = false;
    const now = clock();
    const time = at ?? now.time;
    const utc = at ? `${hhmm((Number(at.slice(0, 2)) * 60 + Number(at.slice(3, 5)) - 120 + 1440) % 1440)}Z` : now.utc;
    const node: JourneyNode = { lane: 0, links: [], phase: "preflight", ...rest, id, time, utc, state: rest.state ?? "done" };
    setNodes((list) => {
      // Chronological: before the first later node, and never after the first upcoming one.
      // An upcoming node (a booked train) goes before the first upcoming node of a later phase.
      const later = (p: PhaseId) => phaseOrder.indexOf(p) > phaseOrder.indexOf(node.phase);
      const i = node.state === "upcoming"
        ? list.findIndex((x) => x.state === "upcoming" && later(x.phase))
        : list.findIndex((x) => x.state === "upcoming" || x.time > time);
      return i === -1 ? [...list, node] : [...list.slice(0, i), node, ...list.slice(i)];
    });
    return id;
  }, [clock]);

  const updateNode = useCallback((id: string, patch: Partial<JourneyNode>) => {
    setNodes((list) => list.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  }, []);

  // Deleting keeps the node as a trace (struck through, with when and why) and takes it out of every total.
  const deleteNode = useCallback((id: string, reason: string) => {
    const at = clock().time;
    setNodes((list) => {
      const target = list.find((n) => n.id === id && n.manual);
      if (!target) return list;
      return list.map((n) => {
        if (n.id === id) return { ...n, deleted: { at, reason } };
        // An event's people go with it, also as traces.
        if (target.event && n.parentEvent === id) return { ...n, deleted: { at, reason: `Event deleted: ${reason}` } };
        return n;
      });
    });
  }, [clock]);

  // The live gate change happens once, here, and every page sees it.
  useEffect(() => {
    if (mounted.current === null) mounted.current = Date.now();
    const m = setTimeout(() => setMountedAt(mounted.current), 0);
    const t = setTimeout(() => {
      haptic("warning");
      setGate("B42");
      setAlerts((list) => [...list, {
        id: "gate", level: "watch", href: "/trips/journey#node=gate", expiresAt: Date.now() + GATE_ALERT_TTL_MS,
        text: `Gate reassigned B38 → B42 · +${gates.B42.distanceM - gates.B38.distanceM} m · boarding time unchanged`,
      }]);
      setNodes((list) => {
        const i = list.findIndex((n) => n.id === "n11");
        // A gate change is a status change on the flight unless it hurt (tight buffer, missed bag, money spent).
        const bufferAfter = boardingInMinutes - 15 - gates.B42.walkMin;
        const promoted = gateChangeQualifies(bufferAfter);
        const node: JourneyNode = {
          id: "gate", time: "11:41", utc: "09:41Z", type: promoted ? "incident" : "status", statusOf: "n12", title: "Gate B38 → B42",
          detail: `Status change · +${gates.B42.distanceM - gates.B38.distanceM} m walk · boarding time unchanged · buffer ${bufferAfter} min`, place: "Malpensa T1 airside",
          coords: "45.6318N 008.7262E", source: "Cirium", lane: 0, state: "done", links: ["Wallet"], phase: "preflight",
          ...(promoted ? { incident: incidentOf("Delay", { impact: "Tight", payer: "Unknown" }) } : {}),
        };
        const updated = list.map((n) => (n.id === "n11" ? { ...n, detail: "Gate B42 · group 2 · seat 4A", place: "Gate B42" } : n));
        return [...updated.slice(0, i), node, ...updated.slice(i)];
      });
    }, 5000);
    return () => { clearTimeout(t); clearTimeout(m); };
  }, []);

  const clearAlert = useCallback((id: string) => {
    setAlerts((list) => list.map((a) => (a.id === id ? { ...a, leaving: true } : a)));
    setTimeout(() => setAlerts((list) => list.filter((a) => a.id !== id)), ALERT_EXIT_MS);
  }, []);

  // Stale alerts retire on their own.
  useEffect(() => {
    const live = alerts.filter((a) => !a.leaving);
    if (!live.length) return;
    const next = Math.min(...live.map((a) => a.expiresAt));
    const t = setTimeout(() => live.filter((a) => a.expiresAt <= Date.now()).forEach((a) => clearAlert(a.id)), Math.max(0, next - Date.now()));
    return () => clearTimeout(t);
  }, [alerts, clearAlert]);

  const setDecl = useCallback((patch: Partial<Declarations>) => setDeclState((d) => ({ ...d, ...patch })), []);

  // The root node always reflects the declared sections.
  const view = useMemo(() => {
    const reviewed = Object.values(decl.review).filter((r) => r !== "unreviewed").length;
    return nodes.map((n) => (n.id === "n0" ? { ...n, detail: `Root node · 3 bags · 19 items · 4 high-value · declared sections ${reviewed}/4 reviewed` } : n));
  }, [nodes, decl]);

  const value: TripStore = {
    nodes: view, addNode, updateNode, deleteNode, clockNow: () => clock().time, gate, alerts, clearAlert,
    currentPhase: "preflight", decl, setDecl, archived, setArchived,
    rates, setRates, tripType, setTripType, mountedAt, frozen, freeze: setFrozen,
    pricing: archived && frozen ? { rates: frozen.rates, tripType: frozen.tripType } : { rates, tripType },
    business, setBusiness, walletHome, moveWalletItem, lens, setLens,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTrip() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useTrip must be used inside TripProvider");
  return ctx;
}

// Derived figures every page agrees on.
export function tripTotals(all: JourneyNode[], estimate: number) {
  const nodes = all.filter((n) => !n.deleted);
  const spent = nodes.reduce((s, n) => s + (n.amount ?? 0), 0);
  const delta = nodes.reduce((s, n) => s + (n.cost ?? 0), 0);
  return { spent, delta, variance: (spent - estimate) / estimate, incidents: nodes.filter((n) => n.type === "incident") };
}

// Company spend on a business trip: every amount (fares and hotel included) unless marked personal.
// Gaming and Connect are always personal; an event counts only when you paid.
const personalOrigins = ["/services/gaming", "/services/connect"];
export const canBeCompany = (n: JourneyNode) =>
  !n.deleted && (n.amount ?? 0) > 0 && !personalOrigins.includes(n.origin ?? "") && (!n.event || n.event.payer === "You");
export const isCompanySpend = (n: JourneyNode, business: TripBusiness | null) => !!business && canBeCompany(n) && n.companyPaid !== false;

// The branch a company expense is charged to: the trip's branch unless it was moved to another in Wallet.
export const chargedTo = (n: JourneyNode, business: TripBusiness) => n.chargeTo ?? business.branchId;

// Company spend charged to one cost center (its live-quarter budget); every budget figure reads this.
export function companySpendFor(nodes: JourneyNode[], business: TripBusiness | null, costCenter: string) {
  if (!business) return 0;
  return nodes.filter((n) => isCompanySpend(n, business) && branchOf(chargedTo(n, business)).costCenter === costCenter)
    .reduce((s, n) => s + (n.amount ?? 0), 0);
}

export function businessSpend(nodes: JourneyNode[], business: TripBusiness | null) {
  const list = nodes.filter((n) => isCompanySpend(n, business));
  const personal = nodes.filter((n) => canBeCompany(n) && n.companyPaid === false);
  return {
    list,
    total: list.reduce((s, n) => s + (n.amount ?? 0), 0),
    personal: personal.reduce((s, n) => s + (n.amount ?? 0), 0),
  };
}

// Time cost: minutes of wait or delay × the active hourly rate. Non-cash, never billed.
export const AIRSIDE_WAIT_START = sched.securityCleared; // last committed point before now
export const AIRSIDE_WAIT_AT_MOUNT = airsideWaitMinutes; // 09:48 → 11:42 = 114

export const isNight = (hhmm: string) => {
  const h = Number(hhmm.slice(0, 2));
  return h >= 22 || h < 7;
};

export function rateFor(n: Pick<JourneyNode, "time" | "rateOverride">, rates: Rates, tripType: TripType) {
  if (n.rateOverride !== undefined) return n.rateOverride;
  return isNight(n.time) ? rates.Night : rates[tripType];
}

export const timeCost = (minutes: number, rate: number) => Math.round((minutes * rate) / 60);

// Cash = in-trip spend already on the cost dashboard (food, water, transport, fees, incident spend), not booked fares.
export const isCash = (n: JourneyNode) => !n.deleted && n.state === "done" && (n.amount ?? 0) > 0 && n.category !== "Flight" && n.category !== "Hotel";
export const isConsumption = (n: JourneyNode) => n.category === "Food";

export interface LedgerLine { id: string | null; label: string; minutes: number; rate: number; cost: number }

export function ledger(nodes: JourneyNode[], rates: Rates, tripType: TripType, liveWaitMin: number): Ledger & { lines: LedgerLine[] } {
  const lines: LedgerLine[] = nodes
    .filter((n) => (n.waitMin ?? 0) > 0 && n.state === "done" && !n.deleted)
    .map((n) => { const rate = rateFor(n, rates, tripType); return { id: n.id, label: n.title, minutes: n.waitMin!, rate, cost: timeCost(n.waitMin!, rate) }; });
  const liveRate = rates[tripType];
  // Time spent inside events that used this free time is not wait: it is not time cost.
  const used = eventMinutesInGap(nodes, "g1");
  const wait = Math.max(0, liveWaitMin - used);
  if (wait > 0) lines.push({ id: null, label: `Airside wait since ${AIRSIDE_WAIT_START} (live)${used ? ` − ${used} min in events` : ""}`, minutes: wait, rate: liveRate, cost: timeCost(wait, liveRate) });
  const time = lines.reduce((s, l) => s + l.cost, 0);
  const cash = nodes.filter(isCash).reduce((s, n) => s + (n.amount ?? 0), 0);
  return { time, cash, waitMin: lines.reduce((s, l) => s + l.minutes, 0), lines };
}

// Live airside wait in minutes, counting from the store's mount.
export function liveWait(mountedAt: number | null, now: Date | null) {
  if (!mountedAt || !now) return AIRSIDE_WAIT_AT_MOUNT;
  return AIRSIDE_WAIT_AT_MOUNT + Math.floor((now.getTime() - mountedAt) / 60000);
}

const minOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const eventMinutes = (n: JourneyNode) => (n.event ? Math.max(0, minOf(n.event.end) - minOf(n.event.start)) : 0);
export const eventMinutesInGap = (nodes: JourneyNode[], gapId: string) =>
  nodes.filter((n) => n.event?.gapId === gapId && !n.deleted).reduce((s, n) => s + eventMinutes(n), 0);

// Incident figures: cash stays cash; time is minutes × the trip's rate (frozen once archived), never billed.
export function incidentTotals(nodes: JourneyNode[], rates: Rates, tripType: TripType) {
  const list = nodes.filter((n) => n.type === "incident" && !n.deleted);
  const cash = list.reduce((s, n) => s + (n.amount ?? 0), 0);
  const priced = list.map((n) => ({ node: n, minutes: n.waitMin ?? 0, rate: rateFor(n, rates, tripType), time: timeCost(n.waitMin ?? 0, rateFor(n, rates, tripType)) }));
  const time = priced.reduce((s, p) => s + p.time, 0);
  return { list: priced, cash, time, timeMin: priced.reduce((s, p) => s + p.minutes, 0), open: list.filter(isOpenIncident).length };
}
