import { estimate } from "@/lib/data";
import { euro, percent } from "@/lib/format";
import { companySpendFor, tripTotals, type useTrip } from "@/lib/store";
import { isOpenIncident } from "@/lib/journey";
import type { useBusiness } from "@/lib/businessStore";
import { budgetFor, calendarEntries, companyBranches, currentQuarter } from "@/lib/business";
import { functions, gapsAll, overdueAll, processes } from "@/lib/matrix";
import { kpiCatalog } from "@/lib/kpis";
import { portfolioMoney, portfolios, walletItems } from "@/lib/wallet";
import { spendSide, type Lens } from "@/lib/lens";
import { dependencyEdges } from "@/lib/ops/graph";
import { casesOf } from "@/lib/ops/cases";
import type { DevBoard } from "@/lib/dev/types";

// Dependency links between processes: fixed by the design, counted once.
let linkCount: number | null = null;
const links = () => (linkCount ??= dependencyEdges().length);

// Every sector and its sub-sectors, with a live detail read from the trip and business stores. One config, three
// readers: the sector sidebar (AppShell), the second nav column (SubNav) and the Command Center's all-sector view
// (Oculus). `lens` marks what exists on one side only; unmarked = both sides.

export type Trip = ReturnType<typeof useTrip>;
export type Biz = ReturnType<typeof useBusiness>;
// `dev`: the Development board (lib/dev/useDevBoard.ts), polled only inside SEC-07; null elsewhere or before it loads.
export interface Item { code: string; href: string; label: string; lens?: Lens; detail: (t: Trip, b: Biz, lens: Lens, dev?: DevBoard | null) => string }
// `hashNav`: the items are views of one page (`/wallet#p=nyc`), shown as plain anchors; the page has its own strip
// below lg, so the sector gets no SubNavStrip. `column: false`: no second nav column (the hub still shows it).
export interface Sector { code: string; title: string; lens?: Lens; groups: { label: string; items: Item[] }[]; hashNav?: boolean; column?: false }

const DEV_IDLE = "LIVE FROM GIT · PMO";
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "S"}`;

const walletItem = (id: string, code: string, label: string, lens: Lens): Item => ({
  code, href: `/wallet#p=${id}`, label, lens, detail: (t) => {
    const items = walletItems(t.nodes, t.business, t.walletHome).filter((i) => i.home === id).length;
    const m = portfolioMoney(id, t.nodes, t.business, t.archived);
    const n = plural(items, "ITEM");
    return m.budget ? `${Math.round(m.budget.used * 100)}% ${currentQuarter} · ${n}` : `${n} · ${euro(m.tripSpend)} PAID`;
  },
});

// Spend on this lens's side of the trip.
const sideSpend = (t: Trip, lens: Lens) => t.nodes.filter((n) => spendSide(n, t.business) === lens).reduce((s, n) => s + (n.amount ?? 0), 0);
const orders = (t: Trip, origin: string, lens: Lens) =>
  t.nodes.filter((x) => x.origin === origin && x.type === "expense" && !x.deleted && (spendSide(x, t.business) ?? lens) === lens);

export const sectors: Record<string, Sector> = {
  "/explore": {
    code: "SEC-01",
    title: "Explore",
    column: false,
    groups: [{
      label: "Book",
      items: [
        { code: "EX", href: "/explore", label: "Search & book", detail: (t, _, lens) =>
          lens === "business" ? (t.business ? `BOOKS ON ${t.business.costCenter}` : "TRIP NOT TAGGED") : "PERSONAL BOOKINGS" },
      ],
    }],
  },
  "/trips": {
    code: "SEC-02",
    title: "Trips",
    groups: [
      {
        label: "Live",
        items: [
          { code: "CC", href: "/trips", label: "Command center", detail: (t) => `GATE ${t.gate} · ${plural(t.alerts.filter((a) => !a.leaving).length, "ALERT")}` },
          { code: "IN", href: "/trips/incidents", label: "Incidents", detail: (t) => `${plural(tripTotals(t.nodes, estimate).incidents.length, "INCIDENT")} · ${t.nodes.filter(isOpenIncident).length} OPEN` },
          { code: "SC", href: "/trips/stay", label: "Stay channel", detail: (t) => `${t.nodes.filter((n) => n.origin === "/trips/stay").length} NODES WRITTEN` },
          { code: "EM", href: "/trips/emergency", label: "Emergency", detail: () => "SOS · LOCAL LINE" },
        ],
      },
      {
        label: "Dossier",
        items: [
          { code: "JT", href: "/trips/journey", label: "Journey timeline", detail: (t) => `${t.nodes.length} NODES` },
          { code: "BK", href: "/trips/bookings", label: "Bookings", detail: () => "BOOKED AT PARTNERS" },
          { code: "CX", href: "/trips/cost", label: "Cost", detail: (t, _, lens) => {
            const x = tripTotals(t.nodes, estimate);
            return `${euro(sideSpend(t, lens))} ${lens === "business" ? "COMPANY" : "PERSONAL"} · TRIP ${percent(x.variance)}`;
          } },
          { code: "EV", href: "/trips/events", label: "Events", detail: (t) => plural(t.nodes.filter((x) => x.type === "event" && !x.deleted).length, "EVENT") },
          { code: "PK", href: "/trips/pack", label: "Pack", detail: (t) => `${Object.values(t.decl.review).filter((r) => r !== "unreviewed").length}/4 DECLARED REVIEWED` },
          { code: "AR", href: "/trips/archive", label: "Archive", detail: (t) => (t.archived ? "ARCHIVED" : "CLOSE-OUT PENDING") },
        ],
      },
    ],
  },
  "/insights": {
    code: "SEC-03",
    title: "Insights",
    column: false,
    groups: [{
      label: "Analytics",
      items: [
        { code: "IN", href: "/insights", label: "Insights", detail: (_, __, lens) => (lens === "business" ? "WORK TRIPS" : "LEISURE TRIPS") },
        { code: "AT", href: "/insights/atlas", label: "Atlas", detail: () => "WHERE YOU HAVE BEEN" },
      ],
    }],
  },
  "/wallet": {
    code: "SEC-04",
    title: "Wallet",
    hashNav: true,
    groups: [
      { label: "Portfolios", items: [walletItem("personal", "ME", "Personal", "personal")] },
      { label: "Branches", items: portfolios.filter((p) => p.id !== "personal").map((p) => walletItem(p.id, p.id.slice(0, 2).toUpperCase(), p.name, "business")) },
    ],
  },
  "/services": {
    code: "SEC-05",
    title: "Services",
    groups: [
      {
        label: "On trip",
        items: [
          { code: "SV", href: "/services", label: "All services", detail: (_, __, lens) => (lens === "business" ? "LAUNDRY · FOOD · ART" : "LAUNDRY · FOOD · ART · 21+ · 18+") },
          { code: "LD", href: "/services/laundry", label: "Laundry", detail: (t, _, lens) => { const n = orders(t, "/services/laundry", lens).length; return n ? plural(n, "ORDER") : "NO ORDERS"; } },
          { code: "FD", href: "/services/food", label: "Food", detail: (t, _, lens) => `${plural(orders(t, "/services/food", lens).length, "MEAL")} LOGGED` },
          { code: "AT", href: "/services/art", label: "Art", detail: (t, _, lens) => { const n = orders(t, "/services/art", lens).length; return n ? `${plural(n, "PIECE")} BOUGHT` : "GALLERIES NEARBY"; } },
          { code: "21", href: "/services/gaming", label: "Gaming · 21+", lens: "personal", detail: () => "ADULTS ONLY" },
          { code: "18", href: "/services/connect", label: "Connect · 18+", lens: "personal", detail: (t) => { const n = t.nodes.filter((x) => x.origin === "/services/connect" && !x.deleted).length; return n ? `${plural(n, "MEET-UP")} PLANNED` : "OPT-IN ONLY"; } },
        ],
      },
    ],
  },
  "/business": {
    code: "SEC-06",
    title: "Business",
    lens: "business",
    groups: [
      {
        label: "Plan",
        items: [
          { code: "MD", href: "/business/desk", label: "My desk", detail: (_, b) => { const n = [...b.ops.pending.values()].filter((x) => x.request.approval!.approvers.includes(b.me) && !x.approvedBy.includes(b.me)).length; return n ? `${n} FOR ${b.me.toUpperCase()}` : "AGENTS AT WORK"; } },
          { code: "OV", href: "/business", label: "Overview", detail: () => `${currentQuarter} · ${companyBranches.length} BRANCHES` },
          { code: "BJ", href: "/business/journey", label: "Business journey", detail: (_, b) => { const n = b.log.filter((o) => o.live).length; return `${b.log.length} OPERATIONS${n ? ` · ${n} NEW` : ""}`; } },
          { code: "QP", href: "/business/plan", label: "Quarter planner", detail: (_, b) => `${currentQuarter} · ${b.plan.filter((i) => i.q === currentQuarter && i.status === "At risk").length} AT RISK` },
          { code: "BG", href: "/business/budget", label: "Budget", detail: (t) => {
            const cc = t.business?.costCenter ?? "CC-MIL";
            const x = budgetFor(cc, currentQuarter, companySpendFor(t.nodes, t.business, cc));
            return `${cc} · ${Math.round(x.used * 100)}% ${currentQuarter}`;
          } },
        ],
      },
      {
        label: "Operate",
        items: [
          { code: "MX", href: "/business/matrix", label: "Operating matrix", detail: (_, b) => plural(gapsAll(b.ops), "PROCESS GAP") },
          { code: "VC", href: "/business/value-chain", label: "Value chain", detail: (_, b) => {
            const n = casesOf(b.log).filter((c) => c.next).length;
            return b.ops.model === "both" ? plural(n, "OPEN CASE") : `${n} OPEN · ${b.ops.model.toUpperCase()}S ONLY`;
          } },
          { code: "OJ", href: "/business/operations", label: "Operations journal", detail: (_, b) => `${b.ops.open.size} OPEN · ${overdueAll(b.ops).length} OVERDUE` },
          { code: "TR", href: "/business/triage", label: "Overdue triage", detail: (_, b) => { const n = overdueAll(b.ops).length; return n ? `${n} LATE · ${b.ops.escalated.size} ESCALATED` : "ALL ON TIME"; } },
          { code: "FN", href: "/business/functions", label: "Functions", detail: () => `${functions.length} FUNCTIONS · ${processes.length} PROCESSES` },
          { code: "KP", href: "/business/kpis", label: "KPI dashboard", detail: () => `${kpiCatalog.length} KPIS · ${kpiCatalog.filter((k) => k.source === "live").length} LIVE` },
          { code: "SM", href: "/business/map", label: "Sphere map", detail: () => `${processes.length} PROCESSES · ${links()} LINKS` },
        ],
      },
      {
        label: "Company",
        items: [
          { code: "BR", href: "/business/branches", label: "Branches", detail: () => `${companyBranches.length} BRANCHES · ${new Set(companyBranches.map((x) => x.tz)).size} TZ` },
          { code: "AS", href: "/business/assets", label: "Assets", detail: (_, b) => `${b.assets.length} ASSETS · ${b.assets.filter((a) => a.status === "Service due").length} DUE` },
          { code: "CT", href: "/business/contracts", label: "Contracts", detail: (_, b) => {
            const n = calendarEntries(currentQuarter, [], b.contracts, []).filter((e) => e.kind === "Renewal").length;
            return `${plural(n, "RENEWAL")} ${currentQuarter}`;
          } },
          { code: "TM", href: "/business/team", label: "Team", detail: () => `${companyBranches.reduce((s, x) => s + x.headcount, 0)} PEOPLE` },
        ],
      },
    ],
  },
  "/development": {
    code: "SEC-07",
    title: "Development",
    groups: [
      {
        label: "Build",
        items: [
          { code: "FN", href: "/development", label: "Funnel", detail: (_, __, ___, d) => (d ? `${d.pipeline.counts.inFlight} IN FLIGHT · ${d.pipeline.counts.waitingPush} TO PUSH` : DEV_IDLE) },
          { code: "DO", href: "/development/devops", label: "DevOps players", detail: (_, __, ___, d) => (d ? `${d.devops.totals.spawned}/${d.devops.totals.agents} SPAWNED · ${d.devops.totals.finished} DONE` : DEV_IDLE) },
          { code: "AW", href: "/development/agents", label: "Agents at work", detail: (_, __, ___, d) => (d ? `${d.agents.length} AGENTS · ${plural(d.worktrees.length, "WORKTREE")}` : DEV_IDLE) },
        ],
      },
      {
        label: "Track",
        items: [
          { code: "PB", href: "/development/board", label: "Project board", detail: (_, __, ___, d) => (d ? `${d.board.summary.counts.done}/${d.board.summary.total} DONE · ${d.board.summary.counts.blocked} BLOCKED` : DEV_IDLE) },
          { code: "SL", href: "/development/log", label: "Status log", detail: (_, __, ___, d) => (d?.log[0] ? `LAST ${d.log[0].date} · ${d.log[0].id}` : DEV_IDLE) },
          { code: "BD", href: "/development/budget", label: "Budget", detail: (_, __, ___, d) => (d ? `$${d.budget.totalUsd.toFixed(2)} · ${d.budget.windowDays}D` : DEV_IDLE) },
        ],
      },
      {
        label: "Learn",
        items: [
          { code: "AM", href: "/development/memory", label: "Agent memory", detail: (_, __, ___, d) => (d ? plural(d.agents.reduce((s, a) => s + a.notes.length, 0), "NOTE") : DEV_IDLE) },
        ],
      },
    ],
  },
  "/profile": {
    code: "SEC-08",
    title: "Profile",
    column: false,
    groups: [{
      label: "You",
      items: [{ code: "PR", href: "/profile", label: "Profile & rates", detail: (t, _, lens) =>
        lens === "business" ? `WORK ${euro(t.rates.Work)}/H · NIGHT ${euro(t.rates.Night)}/H` : `LEISURE ${euro(t.rates.Leisure)}/H · NIGHT ${euro(t.rates.Night)}/H` }],
    }],
  },
};

const fits = (l: Lens | undefined, lens: Lens) => !l || l === lens;

// One sector seen through a lens: items of the other side dropped, empty groups dropped.
export function sectorIn(s: Sector, lens: Lens): Sector {
  return { ...s, groups: s.groups.map((g) => ({ ...g, items: g.items.filter((i) => fits(i.lens, lens)) })).filter((g) => g.items.length) };
}

// Every sector on this side, in sector order, as [root href, sector].
export const sectorsFor = (lens: Lens) =>
  Object.entries(sectors).filter(([, s]) => fits(s.lens, lens)).map(([href, s]) => [href, sectorIn(s, lens)] as const);
