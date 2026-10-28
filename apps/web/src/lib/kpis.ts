import type { Status } from "@/lib/data";
import { asOf, budgets, companyBranches, currentQuarter, noticeBy, quarters, type Asset, type Contract, type OpEntry, type PlanItem } from "@/lib/business";
import { coverage, functions, kpiName, operations, overdueAll, processes, type OpsView } from "@/lib/matrix";
import type { TripBusiness } from "@/lib/store";

// KPI catalogue and measurement (SEC-06, spec §5.17). Every KPI named anywhere in the machine — function headline
// KPIs, operation KPIs and the KPIs on every process card — gets one definition: unit, which way is better, target and
// the band around it, and how it is measured. A KPI is read per branch and for the group:
//  · live   — computed now from the records PFLAY holds (Business Journey, plan, budgets, contracts, assets, trip);
//  · sample — a labelled sample series (12 months, deterministic) until a real source (accounting, CRM, HR, ITSM…)
//             is connected. Sample values are never presented as measured.
// Definitions come from an explicit table for headline and ambiguous KPIs, then from naming rules; `npm run check:ops`
// fails if a KPI falls through to no rule.

export type Unit = "pct" | "days" | "hours" | "min" | "eur" | "count" | "ratio" | "score" | "months" | "turns" | "tco2";
export type Better = "up" | "down";
export type Source = "live" | "sample";

export interface KpiDef {
  key: string; slug: string; name: string; unit: Unit; better: Better; target: number; span: number;
  sum: boolean; // additive across branches (totals); else a headcount-weighted mean
  group: boolean; // measured for the group only (runway, ratios, brand…)
  source: Source; rule: string; how: string;
  fns: string[]; ops: string[]; procs: string[]; headline: { fns: string[]; ops: string[] };
}

export interface KpiCtx {
  plan: PlanItem[]; contracts: Contract[]; assets: Asset[]; log: OpEntry[]; ops: OpsView; business: TripBusiness | null;
}
export interface Point { label: string; value: number }
export interface Reading { value: number | null; target: number; status: Status; series: Point[] | null; source: Source }

// ── Definitions ─────────────────────────────────────────────────────────────
type Def = [Unit, Better, number, number, ("sum" | "group")?];
const pct = (target: number, span: number, better: Better = "up"): Def => ["pct", better, target, span];

const table: Record<string, Def> = {
  // Finance
  "operating margin": pct(18, 6), "net profit margin": pct(10, 4), "cash flow": ["eur", "up", 1_200_000, 450_000, "sum"],
  "cash burn rate": ["eur", "down", 150_000, 90_000, "sum"], runway: ["months", "up", 24, 8, "group"], dso: ["days", "down", 45, 12],
  "forecast accuracy": pct(92, 6), "forecast vs actual": pct(5, 4, "down"), "working capital": ["eur", "up", 2_500_000, 900_000, "group"],
  "current ratio": ["ratio", "up", 1.5, 0.4, "group"], "debt-to-equity": ["ratio", "down", 0.8, 0.3, "group"], "payout ratio": ["pct", "down", 40, 15, "group"],
  "runway after payout": ["months", "up", 18, 6, "group"], "headroom on credit lines": ["eur", "up", 3_000_000, 1_000_000, "group"],
  "headroom on facilities": ["eur", "up", 3_000_000, 1_000_000, "group"], "fx gain / loss": ["eur", "up", 0, 30_000, "group"],
  "net exposure per currency": ["eur", "down", 400_000, 200_000, "group"], "portfolio value": ["eur", "up", 5_000_000, 1_500_000, "group"],
  "bad debt / revenue": pct(1, 0.8, "down"), "unbilled revenue": ["eur", "down", 150_000, 90_000, "sum"], "bank fees": ["eur", "down", 6_000, 2_500, "sum"],
  "losses from fraud": ["eur", "down", 0, 5_000, "sum"], savings: ["eur", "up", 200_000, 90_000, "sum"], "credits claimed": ["eur", "up", 120_000, 50_000, "sum"],
  "budget approved before year start": ["pct", "up", 100, 50, "group"], "variance vs budget": pct(2, 3, "down"), "variance per cost center": pct(2, 3, "down"),
  "variance vs plan (quarterly)": pct(2, 3, "down"), "cost overrun": pct(5, 5, "down"), "increase vs budget": pct(0, 3, "down"),
  "close in days": ["days", "down", 5, 2], "margin to date": pct(28, 8), "planned vs sold margin": pct(2, 3, "down"),
  // Strategy
  "okr progress": pct(70, 15), "share of revenue from new offers": pct(15, 6), "time to market": ["days", "down", 90, 30], "return vs case": pct(100, 15),
  "synergies vs case": pct(100, 20), "first-90-day revenue vs plan": pct(100, 20), "brand awareness": ["pct", "up", 25, 8, "group"],
  "share of voice": ["pct", "up", 15, 5, "group"], "strategic goals on track": pct(80, 12),
  // Marketing & Sales
  "revenue growth": pct(12, 6), cac: ["eur", "down", 4_000, 1_500], "ltv:cac": ["ratio", "up", 3, 1], "customer lifetime value": ["eur", "up", 18_000, 6_000],
  "win rate": pct(30, 8), "proposal win rate": pct(30, 8), "win rate with technical support": pct(40, 10), nrr: pct(108, 8), nps: ["score", "up", 45, 15],
  csat: pct(88, 6), "churn rate": pct(5, 3, "down"), "conversion rate": pct(22, 6), "local conversion rate": pct(22, 6), "mql → sql ratio": pct(30, 8),
  "customer effort score": ["score", "down", 2.5, 1], romi: ["ratio", "up", 3, 1], "pipeline value": ["eur", "up", 4_000_000, 1_500_000, "sum"],
  "pipeline velocity": ["eur", "up", 45_000, 15_000, "sum"], "average deal": ["eur", "up", 85_000, 25_000], "cost per lead": ["eur", "down", 120, 50],
  "cost per event lead": ["eur", "down", 250, 100], "leads per channel": ["count", "up", 60, 25, "sum"], "sales cycle": ["days", "down", 45, 15],
  "renewal rate": pct(90, 6), "response rate": pct(40, 12), "qualification rate": pct(35, 10), "key accounts retained": pct(95, 5),
  "partner-sourced revenue": ["eur", "up", 600_000, 250_000, "sum"], "revenue per partner": ["eur", "up", 60_000, 20_000],
  "active partners": ["count", "up", 12, 4, "sum"], "number of partnerships": ["count", "up", 8, 3, "sum"], "event leads converted": pct(15, 6),
  "gross margin per offer": pct(32, 8), "approved deal margin": pct(30, 8), "average quoted margin": pct(30, 8), "quoted margin": pct(30, 8),
  "complaints per client": ["ratio", "down", 0.1, 0.1], "complaints per 100 clients": ["count", "down", 2, 2],
  // Operations
  "milestones on time": pct(90, 8), "on-time delivery": pct(95, 5), "defect rate": pct(2, 1.5, "down"), utilisation: pct(80, 8), "final margin": pct(25, 7),
  "project margin": pct(25, 7), "portfolio margin vs plan": pct(100, 8), "change requests": ["count", "down", 3, 4, "sum"], "stock turns": ["turns", "up", 8, 3],
  "stock cover": ["days", "up", 30, 10], "return rate": pct(3, 2, "down"), "damage rate": pct(1, 1, "down"), "rent per square metre": ["eur", "down", 45, 12],
  "facility cost per head": ["eur", "down", 4_500, 1_000], "cost per order or project": ["eur", "down", 1_500, 600], "estimate accuracy": pct(90, 8),
  "travel emissions": ["tco2", "down", 120, 40, "sum"], "average fare vs policy": pct(100, 10, "down"), "kpi change after improvement": pct(10, 6),
  // Technology
  uptime: pct(99.9, 0.2), "ticket resolution time": ["hours", "down", 8, 4], "mean time to repair": ["hours", "down", 4, 3], "mean time to fix": ["hours", "down", 4, 3],
  "time to restore": ["hours", "down", 2, 2], "restore time": ["hours", "down", 2, 2], "time to contain": ["hours", "down", 4, 3], "response time": ["hours", "down", 2, 1.5],
  "open vulnerabilities": ["count", "down", 2, 4, "sum"], "backup success rate": pct(99, 1.5), "it spend per head": ["eur", "down", 2_800, 600],
  "deployment frequency": ["count", "up", 20, 8, "sum"], "change failure rate": pct(10, 5, "down"), "test coverage": pct(80, 10), "patch compliance": pct(95, 5),
  "phishing test pass rate": pct(92, 6), "model accuracy vs target": pct(100, 5),
  // HR
  "time to hire": ["days", "down", 35, 12], "time to staff": ["days", "down", 10, 5], "time to first value": ["days", "down", 14, 7],
  "voluntary turnover": pct(10, 4, "down"), "absenteeism rate": pct(3, 1.5, "down"), engagement: pct(75, 8), "training hours": ["hours", "up", 24, 8],
  "pay gap by gender and level": pct(3, 3, "down"), "hires by referral": pct(25, 10), "applicants per role": ["count", "up", 30, 12], "offer acceptance": pct(85, 8),
  "90-day retention": pct(92, 6), "collaborator rating": ["score", "up", 4.3, 0.4], "exit feedback": pct(70, 15), "representation by level": pct(40, 10),
  "onboarding satisfaction": pct(88, 6),
  // R&D
  "ideas to projects": pct(20, 8), "prototypes validated": pct(60, 15), "defects after release": ["count", "down", 2, 4, "sum"], "grant success rate": pct(40, 12),
  "disclosures per project": ["ratio", "up", 1.5, 0.8], "patents and trademarks filed": ["count", "up", 4, 2, "sum"], "articles published": ["count", "up", 6, 3, "sum"],
  "active collaborations": ["count", "up", 6, 3, "sum"], "joint results": ["count", "up", 4, 2, "sum"], "cases funded": ["count", "up", 3, 2, "sum"],
  // Governance, risk, tax and legal
  "process coverage": pct(90, 8), "overdue runs": ["count", "down", 0, 5, "sum"], "process cycle time": ["days", "down", 5, 3], "policy acknowledgement rate": pct(95, 5),
  "late filings": ["count", "down", 0, 2, "sum"], penalties: ["eur", "down", 0, 5_000, "sum"], "days to signature": ["days", "down", 7, 4], "open requests": ["count", "down", 5, 6, "sum"],
  "cost of disputes": ["eur", "down", 20_000, 15_000, "sum"], "high risks without a plan": ["count", "down", 0, 2, "sum"], "failed controls": ["count", "down", 0, 3, "sum"],
  "repeat incidents": ["count", "down", 0, 2, "sum"], "critical vendors without review": ["count", "down", 0, 2, "sum"], "actions closed / opened": ["ratio", "up", 1, 0.3],
  "claims paid": pct(95, 6), "declarations per director": ["count", "up", 1, 1], "kpis measured vs defined": pct(100, 40),
  "agent actions overridden by people": pct(10, 8, "down"), "minutes to reach a traveller": ["min", "down", 15, 10], "hours to convene": ["hours", "down", 4, 3],
  "hours to first statement": ["hours", "down", 6, 4], "products sold without a valid certificate": ["count", "down", 0, 1, "sum"],
  "approved initiatives hitting their case": pct(70, 15), "changes assessed late": ["count", "down", 0, 3, "sum"], "defects found after release": ["count", "down", 2, 4, "sum"],
  "disclosures filed as patents": pct(30, 12), "entities documented": pct(100, 10), "resolution in sla": pct(92, 6), "review actions closed": pct(90, 8),
  "scenario triggers watched": pct(100, 15), "skills gaps vs plan": ["count", "down", 3, 4, "sum"], "supplier on-time delivery": pct(92, 6),
};

// Naming rules for the rest, in order. Each yields [unit, better, target, span, sum?].
const rules: [RegExp, Def][] = [
  [/^days |days to|days from|days open|days since/, ["days", "down", 5, 4]],
  [/^hours to/, ["hours", "down", 4, 3]],
  [/^minutes to/, ["min", "down", 15, 10]],
  [/time to|cycle time|refund time/, ["days", "down", 10, 5]],
  [/^(open|overdue|late|failed|repeat|unreviewed|unreconciled|unmatched|unused|orphan|duplicate|stale|uncovered|unregistered|unstaffed|excess|known errors|red flags|hits found|security incidents|safety incidents|breaches|stock-outs|notices missed|renewals missed|promises missed|single points|deals |devices without|systems |models without|data ?sets without|records |roles without|users with|vendors |clients over|contacts without|certifications expiring|permits expiring|travellers near|trips |shipments held|assets |articles past|policies past|risks past|registers out|findings|complaints|commission disputes|scope disputes|employment claims|cases taken|retaliation|decisions challenged|design changes|invoices corrected|vat corrections|duty corrections|sdi rejections|audit adjustments|year-end adjustments|post-close adjustments|revenue adjustments|elimination differences|record errors|errors per run|policy exceptions|declarations above|spend outside|spend without|quotes below|leads without|client-reported|risks that became|projects at risk|projects stopped|plan items at risk|accepted it risks|claims challenged|rework|errors|questions? unanswered)/, ["count", "down", 0, 3, "sum"]],
  [/margin/, ["pct", "up", 28, 8]],
  [/rate$|rate |on time|accuracy|coverage|success|retention|retained|completion|compliance|met$|progress|share|acceptance|achieved|signed|used$|used in|readiness|reused|adoption|answered|on track|done$|terms$|with briefing|by their effective date|decided on time|before signing|revoked on the last day|suppliers$|top-ranked projects|satisfaction|goals met/, ["pct", "up", 90, 8]],
  [/cost|spend|fees|losses/, ["eur", "down", 50_000, 25_000, "sum"]],
  [/revenue|value|savings/, ["eur", "up", 500_000, 200_000, "sum"]],
];

// How a live KPI is computed, per branch (branchId) or for the group (null). Null = no data in the records yet.
type Live = { how: string; read: (c: KpiCtx, b: string | null) => number | null; series?: (c: KpiCtx, b: string | null) => Point[] | null };
const inBranch = (b: string | null) => (x: { branchId: string }) => !b || x.branchId === b;
const ccOf = (b: string) => companyBranches.find((x) => x.id === b)!.costCenter;
const variance = (b: string | null, q: string) => {
  const rows = budgets.filter((x) => x.q === q && (!b || x.costCenter === ccOf(b)) && x.plan > 0);
  const plan = rows.reduce((s, x) => s + x.plan, 0), actual = rows.reduce((s, x) => s + x.actual, 0);
  return plan ? (Math.abs(actual - plan) / plan) * 100 : null;
};
const closed = quarters.filter((q) => q < currentQuarter);
const varianceLive: Live = {
  how: "Budgets: |actual − plan| / plan for the last closed quarter, per cost center; the trend is each closed quarter.",
  read: (_, b) => variance(b, closed[closed.length - 1]),
  series: (_, b) => closed.map((q) => ({ label: `${q}`, value: variance(b, q) ?? 0 })),
};
const procDeviations = (c: KpiCtx, b: string | null) => {
  const n = new Map<string, number>();
  for (const o of c.log) if (o.event === "deviation" && o.procId && (!b || o.branchId === b)) n.set(`${o.branchId}:${o.procId}`, (n.get(`${o.branchId}:${o.procId}`) ?? 0) + 1);
  return [...n.values()].filter((x) => x >= 2).length;
};
const live: Record<string, Live> = {
  "process coverage": { how: "Operating matrix: share of applicable processes running locally or from HQ (partial counts half).",
    read: (c, b) => { const l = (b ? [b] : companyBranches.map((x) => x.id)).map((id) => coverage(id, processes, c.ops).score); return (l.reduce((s, x) => s + x, 0) / l.length) * 100; } },
  "overdue runs": { how: "Business Journey: tracked process runs past their due date (cadence from the last run, or a rescheduled date).",
    read: (c, b) => overdueAll(c.ops, b ?? undefined).length },
  "milestones on time": { how: "Plan: milestones, key results and operations this year that are done, or still open and not at risk, blocked or past due.",
    read: (c, b) => {
      const l = c.plan.filter(inBranch(b)).filter((i) => i.kind === "Milestone" || i.kind === "Key result" || i.kind === "Operation");
      const ok = l.filter((i) => i.status === "Done" || (i.status !== "At risk" && i.status !== "Blocked" && i.date >= asOf));
      return l.length ? (ok.length / l.length) * 100 : null;
    } },
  "plan items at risk": { how: "Plan: items this quarter marked At risk or Blocked.",
    read: (c, b) => c.plan.filter(inBranch(b)).filter((i) => i.q === currentQuarter && (i.status === "At risk" || i.status === "Blocked")).length },
  "okr progress": { how: "Plan: average progress of this quarter's objectives and key results.",
    read: (c, b) => { const l = c.plan.filter(inBranch(b)).filter((i) => i.q === currentQuarter && (i.kind === "Objective" || i.kind === "Key result")); return l.length ? l.reduce((s, i) => s + i.progress, 0) / l.length : null; },
    series: (c, b) => quarters.filter((q) => q <= currentQuarter).map((q) => { const l = c.plan.filter(inBranch(b)).filter((i) => i.q === q && (i.kind === "Objective" || i.kind === "Key result")); return { label: q, value: l.length ? l.reduce((s, i) => s + i.progress, 0) / l.length : 0 }; }) },
  "overdue actions": { how: "Plan: open items whose date has passed.",
    read: (c, b) => c.plan.filter(inBranch(b)).filter((i) => i.status !== "Done" && i.date < asOf).length },
  "variance vs budget": varianceLive, "variance per cost center": varianceLive, "variance vs plan (quarterly)": varianceLive,
  "budget approved before year start": { how: "Plan: progress of the key result “2027 budget approved by the board”.",
    read: (c) => c.plan.find((i) => i.title.toLowerCase().includes("budget approved"))?.progress ?? null },
  "notices missed": { how: "Contracts: active contracts whose notice date has passed before the renewal, without a renewal decision.",
    read: (c, b) => c.contracts.filter(inBranch(b)).filter((x) => x.status === "Active" && x.noticeDays > 0 && noticeBy(x) < asOf && x.renewal >= asOf).length },
  "renewals missed": { how: "Contracts: renewal date passed while still Active (no renewal or cancellation recorded).",
    read: (c, b) => c.contracts.filter(inBranch(b)).filter((x) => x.status === "Active" && x.renewal < asOf).length },
  "assets past service date": { how: "Asset register: assets in use whose next service date has passed.",
    read: (c, b) => c.assets.filter(inBranch(b)).filter((a) => a.status !== "Disposed" && !!a.nextService && a.nextService < asOf).length },
  "repeat deviations": { how: "Business Journey: processes with two or more deviations logged at the branch.", read: procDeviations },
  "agent actions overridden by people": { how: "Business Journey: share of approval decisions on agent-prepared steps that were rejections.",
    read: (c, b) => { const d = c.log.filter((o) => o.event === "approval" && inBranch(b)(o)); return d.length ? (d.filter((o) => o.approval?.ok === false).length / d.length) * 100 : null; } },
  "days to approval": { how: "Business Journey: average days from an approval request to the decision.",
    read: (c, b) => {
      const req = new Map(c.log.filter((o) => o.event === "approval-request" && o.approval).map((o) => [o.approval!.id, o.date]));
      const d = c.log.filter((o) => o.event === "approval" && o.approval && req.has(o.approval.id) && inBranch(b)(o))
        .map((o) => (Date.parse(o.date) - Date.parse(req.get(o.approval!.id)!)) / 86_400_000);
      return d.length ? d.reduce((s, x) => s + x, 0) / d.length : null;
    } },
  "trips without a plan item": { how: "Trip store: the current trip tagged business without the plan visit it serves.",
    read: (c, b) => (c.business && (!b || c.business.branchId === b) && !c.business.visitId ? 1 : 0) },
};
// Measured live once the catalogue exists: KPIs with a live source over all KPIs defined.
live["kpis measured vs defined"] = { how: "This catalogue: KPIs computed from PFLAY's records over all KPIs defined (the rest are sample until a source is connected).",
  read: () => (kpiCatalog.filter((d) => d.source === "live").length / kpiCatalog.length) * 100 };

// ── Catalogue ───────────────────────────────────────────────────────────────
const slugOf = (k: string) => k.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const display = (raw: string) => raw.replace(/^KPI-\d+ /, "");

function define(key: string, name: string): KpiDef {
  let def: Def | undefined = table[key], rule = "table";
  if (!def) for (const [re, d] of rules) if (re.test(key)) { def = d; rule = `rule ${re.source.slice(0, 24)}…`; break; }
  if (!def) { def = ["pct", "up", 90, 8]; rule = "fallback"; }
  const [unit, better, target, span, flag] = def;
  const l = live[key];
  const procs = processes.filter((p) => p.kpis.some((k) => kpiName(k) === key));
  return {
    key, slug: slugOf(key), name, unit, better, target, span, sum: flag === "sum", group: flag === "group",
    source: l ? "live" : "sample", rule,
    how: l?.how ?? `Sample series until a source is connected${procs.length ? ` · measured by ${procs.map((p) => p.code).join(", ")}` : ""}.`,
    procs: procs.map((p) => p.id),
    fns: [...new Set([...procs.map((p) => p.fn), ...functions.filter((f) => f.kpis.some((k) => kpiName(k) === key)).map((f) => f.id)])],
    ops: [...new Set([...procs.map((p) => p.op), ...operations.filter((o) => o.kpis.some((k) => kpiName(k) === key)).map((o) => o.id)])],
    headline: { fns: functions.filter((f) => f.kpis.some((k) => kpiName(k) === key)).map((f) => f.id), ops: operations.filter((o) => o.kpis.some((k) => kpiName(k) === key)).map((o) => o.id) },
  };
}

const names = new Map<string, string>();
for (const raw of [...functions.flatMap((f) => f.kpis), ...operations.flatMap((o) => o.kpis), ...processes.flatMap((p) => p.kpis)]) {
  const key = kpiName(raw);
  if (!names.has(key)) names.set(key, display(raw));
}
export const kpiCatalog: KpiDef[] = [...names].map(([key, name]) => define(key, name)).sort((a, b) => a.name.localeCompare(b.name));
const byKey = new Map(kpiCatalog.map((d) => [d.key, d]));
const bySlug = new Map(kpiCatalog.map((d) => [d.slug, d]));
export const kpiOf = (nameOrKey: string) => byKey.get(kpiName(nameOrKey));
export const kpiBySlug = (slug: string) => bySlug.get(slug);

// ── Sample series ───────────────────────────────────────────────────────────
// Twelve months to the sample's "today" (Nov last year → Oct). Deterministic per KPI × branch, so server and client
// agree; most KPIs land near target, some drift off it.
export const months = Array.from({ length: 12 }, (_, i) => {
  const d = new Date(Date.UTC(Number(asOf.slice(0, 4)), Number(asOf.slice(5, 7)) - 12 + i, 1));
  return d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" });
});
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const totalHc = companyBranches.reduce((s, b) => s + b.headcount, 0);
const shareOf = (b: string) => companyBranches.find((x) => x.id === b)!.headcount / totalHc;

const clamp = (d: KpiDef, v: number) => {
  let x = d.unit === "pct" && d.target <= 100 ? Math.min(100, v) : v;
  if (!(d.key === "fx gain / loss")) x = Math.max(0, x);
  return d.unit === "count" && d.span >= 1 ? Math.round(x) : x;
};
const branchTarget = (d: KpiDef, b: string | null) => (d.sum && b ? d.target * shareOf(b) : d.target);

function sampleSeries(d: KpiDef, b: string): number[] {
  const r = rng(hash(`${d.key}|${b}`));
  const share = d.sum ? shareOf(b) : 1;
  const t = d.target * share, s = d.span * (d.sum ? Math.max(share, 0.12) : 1);
  const z = r() * 2.1 - 0.85; // where it ends, in spans past target: ~60% on target, ~25% close, the rest off
  const end = d.better === "up" ? t + s * z : t - s * z;
  const drift = s * (r() * 1.2 - 0.6); // the year's trend
  return Array.from({ length: 12 }, (_, i) => clamp(d, end - (drift * (11 - i)) / 11 + s * 0.25 * (r() - 0.5)));
}

// ── Reading ─────────────────────────────────────────────────────────────────
export function statusOf(d: KpiDef, v: number | null, target = d.target): Status {
  if (v === null) return "info";
  const gap = d.better === "up" ? target - v : v - target;
  const band = d.sum && target !== d.target ? d.span * (target / (d.target || 1)) : d.span;
  return gap <= 0 ? "onTime" : gap <= Math.max(band * 0.5, d.unit === "count" ? 1 : 0) ? "watch" : "critical";
}

const branchIds = companyBranches.map((b) => b.id);
function aggregate(d: KpiDef, rows: { b: string; v: number }[]) {
  if (!rows.length) return null;
  if (d.sum) return rows.reduce((s, x) => s + x.v, 0);
  const w = rows.reduce((s, x) => s + shareOf(x.b), 0);
  return rows.reduce((s, x) => s + x.v * shareOf(x.b), 0) / w;
}

export function readKpi(d: KpiDef, c: KpiCtx, b: string | null): Reading | null {
  if (d.group && b) return null;
  const target = branchTarget(d, b);
  const l = live[d.key];
  if (l) {
    const v = l.read(c, b);
    return { value: v, target, status: statusOf(d, v, target), series: l.series?.(c, b) ?? null, source: "live" };
  }
  const per = (b ? [b] : d.group ? ["group"] : branchIds).map((id) => ({ id, s: sampleSeries(d, id) }));
  const series = months.map((label, i) => ({ label, value: d.group ? per[0].s[i] : aggregate(d, per.map((x) => ({ b: x.id, v: x.s[i] })))! }));
  const v = series[series.length - 1].value;
  return { value: v, target, status: statusOf(d, v, target), series, source: "sample" };
}

// ── Formatting ──────────────────────────────────────────────────────────────
const compact = (v: number) => {
  const a = Math.abs(v), sign = v < 0 ? "−" : "";
  return a >= 1_000_000 ? `${sign}€${(a / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 1)}M` : a >= 10_000 ? `${sign}€${Math.round(a / 1000)}k` : `${sign}€${Math.round(a).toLocaleString("en-GB")}`;
};
// `precise` keeps one more decimal (chart axes, where nearby ticks must not read the same).
export function formatKpi(d: KpiDef, v: number | null, precise = false): string {
  if (v === null) return "—";
  const one = (x: number, suffix: string) => `${precise || x < 10 ? x.toFixed(1) : Math.round(x)}${suffix}`;
  switch (d.unit) {
    case "pct": return d.target >= 99 && d.target < 100 ? `${v.toFixed(2)}%` : one(v, "%");
    case "days": return one(v, " d");
    case "hours": return one(v, " h");
    case "min": return `${Math.round(v)} min`;
    case "eur": return compact(v);
    case "count": return d.span < 1 ? v.toFixed(1) : `${Math.round(v)}`;
    case "ratio": return `${v.toFixed(v < 1 ? 2 : 1)}×`;
    case "score": return d.target < 10 ? v.toFixed(1) : `${Math.round(v)}`;
    case "months": return `${Math.round(v)} mo`;
    case "turns": return `${v.toFixed(1)}×`;
    case "tco2": return `${Math.round(v)} t`;
  }
}
export const unitLabel: Record<Unit, string> = {
  pct: "percent", days: "days", hours: "hours", min: "minutes", eur: "euro", count: "count", ratio: "ratio", score: "score", months: "months", turns: "turns a year", tco2: "t CO₂e",
};
export const targetText = (d: KpiDef, b: string | null) => `${d.better === "up" ? "≥" : "≤"} ${formatKpi(d, branchTarget(d, b))}`;
