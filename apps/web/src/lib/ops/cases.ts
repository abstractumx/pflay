import { addDays, asOf, type OpEntry } from "@/lib/business";
import { chainFor, stages, subscribers, type Stage } from "@/lib/ops/design/chain";

// Value-chain cases: one sale (a service or a product) moving through the chain. A case is entries on the Business
// Journey — opened (`case-open`), each stage completed (`stage`) — so it needs no store of its own.

export type CaseKind = "service" | "product";
export interface ChainCase {
  id: string; kind: CaseKind; branchId: string; client: string; value: number; opened: string;
  chain: Stage[]; done: string[]; next: Stage | null; startAt: number;
}

// The events a stage fires when it completes normally (side events like a lost deal or a dispute are raised by hand).
export const stageSignals: Record<string, string[]> = {
  attract: ["campaign.live", "lead.captured"], qualify: ["lead.qualified", "credit.approved"], propose: ["quote.requested", "quote.costed", "quote.sent"],
  close: ["deal.won", "contract.signed"], onboard: ["client.onboarded"], "deliver-service": ["project.planned", "milestone.reached", "delivery.accepted"],
  "deliver-product": ["order.confirmed", "order.shipped"], bill: ["invoice.issued"], collect: ["payment.received"], support: ["ticket.opened", "ticket.resolved"],
  grow: ["feedback.collected", "renewal.due", "upsell.found"],
};

export function casesOf(log: OpEntry[]): ChainCase[] {
  const out = new Map<string, ChainCase>();
  for (const o of log) {
    if (!o.caseId) continue;
    if (o.event === "case-open") {
      // case-open carries the kind in `signal` and the first stage in `stage` (attract, or propose for an upsell).
      const kind: CaseKind = o.signal === "product" ? "product" : "service";
      const chain = chainFor(kind);
      const startAt = Math.max(0, chain.findIndex((s) => s.id === (o.stage ?? "attract")));
      out.set(o.caseId, { id: o.caseId, kind, branchId: o.branchId, client: o.title.replace(/^New (service|product) sale · /, ""), value: o.amount ?? 0,
        opened: o.date, chain, done: chain.slice(0, startAt).map((s) => s.id), next: null, startAt });
    }
    if (o.event === "stage" && o.stage) out.get(o.caseId)?.done.push(o.stage);
  }
  for (const c of out.values()) c.next = c.chain.find((s) => !c.done.includes(s.id)) ?? null;
  return [...out.values()];
}

// Processes outside the case's chain that start because a stage fired an event (HR, IT, R&D, capacity…).
export function sideRuns(stageId: string, kind: CaseKind) {
  const inChain = new Set(chainFor(kind).flatMap((s) => s.processes));
  const fired = stageSignals[stageId] ?? [];
  return fired.flatMap((e) => subscribers(e).filter((p) => !inChain.has(p.id) && (p.scope === "both" || p.scope === kind)).map((p) => ({ event: e, p })));
}

export const stageOf = (id: string) => stages.find((s) => s.id === id)!;

// Sample sales in flight, at different stages, written as journal entries like live ones.
const samples: { client: string; kind: CaseKind; branchId: string; value: number; reached: number; days: number }[] = [
  { client: "Northwind Logistics", kind: "service", branchId: "nyc", value: 84000, reached: 6, days: 40 },
  { client: "Atlas Retail", kind: "product", branchId: "mil", value: 26500, reached: 5, days: 18 },
  { client: "Fjord Energy", kind: "service", branchId: "lon", value: 152000, reached: 3, days: 25 },
  { client: "Sakura Foods", kind: "product", branchId: "dxb", value: 12800, reached: 8, days: 30 },
  { client: "Brightline Health", kind: "service", branchId: "sin", value: 47000, reached: 1, days: 6 },
];
export function seedCases(): OpEntry[] {
  return samples.flatMap((x, i) => {
    const caseId = `seed-case-${i + 1}`, chain = chainFor(x.kind), start = addDays(asOf, -x.days);
    const open: OpEntry = { id: `${caseId}-open`, date: start, kind: "Process", lane: 0, branchId: x.branchId, event: "case-open", caseId, signal: x.kind, stage: "attract",
      amount: x.value, title: `New ${x.kind} sale · ${x.client}`, detail: "New client", href: `/business/value-chain#case=${caseId}`, status: "info" };
    const done = chain.slice(0, x.reached).map((st, j): OpEntry => ({
      id: `${caseId}-${st.id}`, date: addDays(start, Math.round(((j + 1) * x.days) / (x.reached + 1))), kind: "Process", lane: 0, branchId: x.branchId,
      event: "stage", caseId, stage: st.id, signal: st.emits, title: `${x.client} · ${st.name} done`, detail: (stageSignals[st.id] ?? []).join(" · "),
      href: `/business/value-chain#case=${caseId}`, status: "onTime",
    }));
    return [open, ...done];
  });
}
