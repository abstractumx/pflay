import type { BusinessModel, ProcessMeta, Scope } from "@/lib/ops/types";
import { designedProcesses } from "@/lib/ops/design/processes";

// The value chain: what happens from first contact to cash and back to the next sale. Each stage is a set of
// processes; finishing a stage emits the event that starts the next. Delivery differs for services and products.
// Processes outside the chain (HR, IT, legal, risk, finance controls…) join in because they listen to the same events.

export interface Stage { id: string; name: string; lead: string; scope: Scope; processes: string[]; emits: string; does: string }

export const stages: Stage[] = [
  { id: "attract", name: "Attract", lead: "mks", scope: "both", processes: ["mks-plan", "mks-content"], emits: "lead.captured", does: "Campaigns and content turn attention into leads." },
  { id: "qualify", name: "Qualify", lead: "mks", scope: "both", processes: ["mks-leads", "fin-credit"], emits: "lead.qualified", does: "Contact, qualify, check who the client is." },
  { id: "propose", name: "Propose", lead: "mks", scope: "both", processes: ["mks-proposal", "fin-pricing"], emits: "quote.sent", does: "Understand the need; send a costed proposal." },
  { id: "close", name: "Close and contract", lead: "mks", scope: "both", processes: ["mks-close", "tax-contracts"], emits: "contract.signed", does: "Negotiate, win, sign the contract." },
  { id: "onboard", name: "Onboard", lead: "mks", scope: "both", processes: ["mks-onboard"], emits: "client.onboarded", does: "Kick off and hand over to delivery." },
  { id: "deliver-service", name: "Deliver the service", lead: "ops", scope: "service", processes: ["ops-service-plan", "ops-service-run", "ops-service-accept"], emits: "delivery.accepted", does: "Plan and staff, deliver milestones, get acceptance." },
  { id: "deliver-product", name: "Deliver the product", lead: "ops", scope: "product", processes: ["ops-order", "ops-fulfil"], emits: "order.shipped", does: "Confirm the order, pick, ship and deliver." },
  { id: "bill", name: "Bill", lead: "fin", scope: "both", processes: ["fin-invoice", "tax-vat"], emits: "invoice.issued", does: "Invoice correctly, the right VAT." },
  { id: "collect", name: "Collect", lead: "fin", scope: "both", processes: ["fin-collect"], emits: "payment.received", does: "Get paid on time." },
  { id: "support", name: "Support", lead: "mks", scope: "both", processes: ["mks-support"], emits: "ticket.resolved", does: "Answer, fix, handle returns." },
  { id: "grow", name: "Retain and grow", lead: "mks", scope: "both", processes: ["mks-feedback", "mks-accounts"], emits: "upsell.found", does: "Measure satisfaction, renew, find the next sale." },
];

// The chain for a case of a given kind (service or product).
export const chainFor = (kind: "service" | "product") => stages.filter((s) => s.scope === "both" || s.scope === kind);

// Events that come from outside the company (a client, a candidate, a law, a person leaving…).
export const externalEvents: Record<string, string> = {
  "ticket.opened": "A client opens a request", "ticket.internal": "Staff reports an IT need", "resignation.received": "Someone resigns or is let go",
  "data.request": "Someone exercises a privacy right", "entity.change": "Owner decides a structural change", "expense.submitted": "Staff submits expenses",
  "travel.requested": "Staff requests a business trip", "trip.archived": "A business trip is archived in Trips", "hr.request": "An employee asks HR",
  "grievance.raised": "An employee raises a grievance", "concern.reported": "Someone speaks up", "conflict.declared": "A conflict of interest is declared",
  "gift.declared": "A gift or hospitality is given or received",
};

// Outcomes: events that end a flow — the result is recorded and nothing else has to start. Every other event a process
// emits or raises starts at least one process (npm run check:ops).
export const outcomes: Record<string, string> = {
  "decision.recorded": "Decision recorded", "report.sent": "Report sent", "filing.done": "Filing done", "ip.filed": "IP filed",
  "traveller.briefed": "Traveller briefed", "permit.ready": "Permit ready", "gift.recorded": "Gift recorded", "backup.verified": "Backup verified",
  "platform.reported": "Platform report out", "vendors.reviewed": "Vendors reviewed", "calibration.done": "Calibration done", "training.done": "Training done",
  "staff.assigned": "Staff assigned", "applicants.sourced": "Applicants sourced", "request.answered": "Request answered", "vat.checked": "VAT checked",
  "presence.checked": "Travel presence checked", "records.purged": "Records purged", "stock.counted": "Stock counted", "facilities.checked": "Facilities checked",
};

export const eventLabel: Record<string, string> = {
  ...externalEvents,
  "plan.proposed": "Plan proposed", "budget.approved": "Budget approved", "decision.needed": "Decision needed", "decision.recorded": "Decision recorded",
  "policy.updated": "Policy updated", "period.closed": "Month closed", "quarter.closed": "Quarter closed", "year.closed": "Year closed", "review.done": "Operations review done",
  "accounts.filed": "Accounts filed", "report.sent": "Report sent", "entity.changed": "Entity changed", "insight.shared": "Market insight shared",
  "feedback.collected": "Client feedback collected", "offer.proposed": "New offer proposed", "prototype.validated": "Prototype validated", "initiative.approved": "Initiative approved",
  "release.ready": "Release ready", "offer.launched": "Offer launched", "partner.signed": "Partner signed", "forecast.updated": "Forecast updated",
  "quote.requested": "Quote requested", "quote.costed": "Quote costed", "lead.qualified": "Lead qualified", "credit.approved": "Credit approved",
  "milestone.reached": "Milestone reached", "delivery.accepted": "Delivery accepted", "order.shipped": "Order shipped", "invoice.issued": "Invoice issued",
  "payment.received": "Payment received", "payment.overdue": "Payment overdue", "purchase.received": "Purchase received", "payment.made": "Supplier paid",
  "payroll.inputs": "Payroll inputs ready", "payroll.paid": "Payroll paid", "funding.needed": "Funding needed", "risk.raised": "Risk raised", "risk.treated": "Risk treated",
  "deviation.logged": "Deviation logged", "incident.raised": "Incident raised", "improvement.proposed": "Improvement proposed", "vendor.new": "New supplier or partner",
  "vendor.approved": "Supplier approved", "employee.hired": "Employee hired", "employee.leaving": "Employee leaving", "client.onboarded": "Client onboarded",
  "access.ready": "Access ready", "access.revoked": "Access revoked", "ticket.resolved": "Ticket resolved", "change.requested": "Change requested", "change.done": "Change done",
  "project.proposed": "Research project proposed", "invention.disclosed": "Invention disclosed", "purchase.requested": "Purchase requested", "campaign.live": "Campaign live",
  "lead.captured": "Lead captured", "upsell.found": "Upsell found", "quote.sent": "Proposal sent", "deal.won": "Deal won", "deal.lost": "Deal lost",
  "contract.signed": "Contract signed", "return.requested": "Return requested", "dispute.raised": "Dispute raised", "renewal.due": "Renewal due",
  "capacity.gap": "Capacity gap", "role.approved": "Role approved", "collaborator.needed": "Collaborator needed", "employee.ready": "Employee ready",
  "filing.done": "Filing done", "ip.filed": "IP filed", "dispute.closed": "Dispute closed", "project.planned": "Delivery planned", "order.confirmed": "Order confirmed",
  "refund.issued": "Refund issued", ...outcomes,
  "filing.needed": "Filing needed", "process.changed": "Process changed", "regulation.changed": "Regulation changed", "kpis.measured": "KPIs measured",
  "group.consolidated": "Group consolidated", "tech.priorities": "Technology priorities set", "approval.needed": "Approval needed",
  "escalation.raised": "Escalated to the owner", "crisis.declared": "Crisis declared", "dividend.declared": "Dividend declared", "strategy.set": "Strategy set",
  "approval.granted": "Regulatory approval granted", "acquisition.proposed": "Acquisition proposed", "brand.updated": "Brand updated",
  "revenue.recognised": "Revenue recognised", "bank.reconciled": "Bank reconciled", "fx.revalued": "FX revalued", "assets.reconciled": "Assets reconciled",
  "funding.secured": "Funding secured", "access.reviewed": "Access reviewed", "trip.settled": "Trip settled", "intercompany.settled": "Intercompany settled",
  "lease.signed": "Lease signed", "lease.due": "Lease due", "controls.tested": "Controls tested", "deal.screened": "Deal screened", "trip.booked": "Trip booked",
  "release.deployed": "Release deployed", "licences.reconciled": "Licences reconciled", "ai.approved": "AI use approved", "invention.found": "Invention found",
  "partner.needed": "Research partner needed", "design.validated": "Design validated", "release.candidate": "Release candidate", "feasibility.confirmed": "Feasibility confirmed",
  "ticket.escalated": "Ticket escalated to R&D", "knowledge.published": "Knowledge published", "coverage.published": "Coverage published", "handover.done": "Handover done",
  "pipeline.updated": "Pipeline updated", "training.needed": "Training needed", "capacity.planned": "Capacity planned",
};
export const labelOf = (e: string) => eventLabel[e] ?? e;

// Who starts on an event, and who sends it.
export const subscribers = (event: string, list: ProcessMeta[] = designedProcesses) => list.filter((p) => p.on?.includes(event));
export const emitters = (event: string, list: ProcessMeta[] = designedProcesses) => list.filter((p) => p.emits?.includes(event) || p.raises?.includes(event));

// A process applies to the business model when its scope fits what the company sells.
export const inModel = (scope: Scope, model: BusinessModel) => scope === "both" || model === "both" || scope === model;
