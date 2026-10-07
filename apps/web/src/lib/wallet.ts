import { branchOf, budgetFor, companyBranches, currentQuarter, daysUntil } from "@/lib/business";
import type { JourneyNode } from "@/lib/journey";
import { canBeCompany, chargedTo, companySpendFor, type TripBusiness } from "@/lib/store";

// Wallet (SEC-04): one portfolio per branch plus Personal. Each holds credentials (passes, documents, loyalty and
// negotiated rates, company card references) and a read-only money view (budget, trip spend, what still has to be
// settled). Passes come from the Journey Timeline; the rest is sample data. Aether holds and moves no money and
// stores no card numbers. Spec: §2, §5.17; ADR 0013.

export type PortfolioId = "personal" | string; // "personal" or a branch id
export interface Portfolio { id: PortfolioId; code: string; name: string; currency: string; costCenter?: string }

// Sample FX, EUR → local, for showing local equivalents only. Not live rates.
export const sampleFx: Record<string, number> = { EUR: 1, USD: 1.09, GBP: 0.85, AED: 4.0, SGD: 1.46, BRL: 5.9, JPY: 162 };
const branchCurrency: Record<string, string> = { mil: "EUR", nyc: "USD", lon: "GBP", dxb: "AED", sin: "SGD", gru: "BRL", tyo: "JPY" };

export const portfolios: Portfolio[] = [
  { id: "personal", code: "ME", name: "Personal", currency: "EUR" },
  ...companyBranches.map((b) => ({ id: b.id, code: b.iata, name: b.city, currency: branchCurrency[b.id] ?? "EUR", costCenter: b.costCenter })),
];
export const portfolioOf = (id: PortfolioId) => portfolios.find((p) => p.id === id) ?? portfolios[0];

export type ItemKind = "pass" | "document" | "loyalty" | "rate" | "card";
export const kindLabel: Record<ItemKind, string> = {
  pass: "Passes", document: "Documents · end-to-end encrypted", loyalty: "Loyalty", rate: "Negotiated rates", card: "Company cards",
};
export interface WalletItem {
  id: string; kind: ItemKind; title: string; detail: string; home: PortfolioId;
  movable: boolean; // identity documents stay Personal
  expires?: string; // YYYY-MM-DD
  node?: string; // passes: the timeline node
  amount?: number; // passes: the booked amount, EUR
}

// Sample credentials. Company cards are references only: issuer, holder and limit, never a number.
export const sampleItems: WalletItem[] = [
  { id: "w-passport", kind: "document", title: "Passport", detail: "Italy · valid until Mar 2031", home: "personal", movable: false, expires: "2031-03-14" },
  { id: "w-esta", kind: "document", title: "ESTA", detail: "Approved · valid until Jun 2027", home: "personal", movable: false, expires: "2027-06-02" },
  { id: "w-insurance", kind: "document", title: "Travel insurance", detail: "Allianz · personal annual policy", home: "personal", movable: true, expires: "2027-01-31" },
  { id: "w-volare", kind: "loyalty", title: "ITA Volare", detail: "Executive · 42,180 pts", home: "personal", movable: false },
  { id: "w-bonvoy", kind: "loyalty", title: "Marriott Bonvoy", detail: "Gold · 18,400 pts", home: "personal", movable: false },
  { id: "w-mil-insurance", kind: "document", title: "Group business travel insurance", detail: "Meridian · every branch's travellers", home: "mil", movable: true, expires: "2026-12-31" },
  { id: "w-mil-airline", kind: "loyalty", title: "Corporate airline programme", detail: "Group agreement · fares and lounge access", home: "mil", movable: true },
  { id: "w-mil-card", kind: "card", title: "Company card · Milan", detail: "Held in Apple Wallet · holder Giulia Ferri · €15,000 / month", home: "mil", movable: true },
  { id: "w-nyc-rate", kind: "rate", title: "Hudson Square hotel rate", detail: "Negotiated corporate rate · Tribeca and SoHo", home: "nyc", movable: true, expires: "2026-12-31" },
  { id: "w-nyc-card", kind: "card", title: "Company card · New York", detail: "Held in Apple Wallet · holder Daniel Okafor · $10,000 / month", home: "nyc", movable: true },
  { id: "w-nyc-car", kind: "loyalty", title: "Corporate car service account", detail: "Airport transfers · billed to CC-NYC", home: "nyc", movable: true },
  { id: "w-lon-rate", kind: "rate", title: "Clerkenwell hotel rate", detail: "Negotiated corporate rate · Farringdon", home: "lon", movable: true, expires: "2027-03-31" },
  { id: "w-lon-rail", kind: "loyalty", title: "Rail business account", detail: "Heathrow Express and intercity · billed to CC-LON", home: "lon", movable: true },
  { id: "w-dxb-visa", kind: "document", title: "UAE business visa", detail: "Multiple entry · sponsored by the DIFC branch", home: "dxb", movable: true, expires: "2026-11-20" },
  { id: "w-dxb-rate", kind: "rate", title: "DIFC hotel rate", detail: "Negotiated corporate rate", home: "dxb", movable: true, expires: "2027-06-30" },
  { id: "w-sin-pass", kind: "document", title: "Singapore business visit letter", detail: "Issued by the Robinson Rd branch", home: "sin", movable: true, expires: "2027-02-28" },
  { id: "w-sin-card", kind: "card", title: "Company card · Singapore", detail: "Held in Apple Wallet · holder Mei Lin Tan · S$8,000 / month", home: "sin", movable: true },
  { id: "w-gru-visa", kind: "document", title: "Brazil business visa", detail: "Application pending · branch opening", home: "gru", movable: true },
  { id: "w-tyo-visa", kind: "document", title: "Japan business visit", detail: "Visa-free 90 days · invitation letter from Shibuya office", home: "tyo", movable: true, expires: "2026-12-01" },
  { id: "w-tyo-rate", kind: "rate", title: "Shibuya serviced-apartment rate", detail: "Monthly corporate rate", home: "tyo", movable: true },
];

// Passes come from the timeline: booked transit and stays that live in Apple Wallet, and booked trains.
export const isPassNode = (n: JourneyNode) =>
  !n.deleted && (n.train !== undefined || ((n.type === "transit" || n.type === "stay") && n.links.includes("Wallet")));

// Where a pass sits: Personal unless it is company spend, then the branch it is charged to.
export function portfolioOfNode(n: JourneyNode, business: TripBusiness | null): PortfolioId {
  if (!business || !canBeCompany(n) || n.companyPaid === false) return "personal";
  return chargedTo(n, business);
}

export function walletItems(nodes: JourneyNode[], business: TripBusiness | null, moved: Record<string, string>): WalletItem[] {
  const passes = nodes.filter(isPassNode).map((n): WalletItem => ({
    id: `pass-${n.id}`, kind: "pass", title: n.title, detail: n.detail, node: n.id, amount: n.amount,
    home: portfolioOfNode(n, business), movable: !!business && canBeCompany(n),
  }));
  return [...passes, ...sampleItems.map((i) => ({ ...i, home: moved[i.id] ?? i.home }))];
}

// Expiring within 90 days of the trip day.
export const expiringSoon = (i: WalletItem) => !!i.expires && daysUntil(i.expires) <= 90;
export const daysLeft = (i: WalletItem) => (i.expires ? daysUntil(i.expires) : null);

// Read-only money view of a portfolio. A branch: its live-quarter budget with this trip's spend charged to it, and the
// company spend still to settle (FIN-14) until the trip is archived. Personal: what the traveller paid themselves.
export function portfolioMoney(id: PortfolioId, nodes: JourneyNode[], business: TripBusiness | null, archived: boolean) {
  const p = portfolioOf(id);
  const spendNodes = nodes.filter((n) => canBeCompany(n) && portfolioOfNode(n, business) === id);
  const tripSpend = spendNodes.reduce((s, n) => s + (n.amount ?? 0), 0);
  const fx = sampleFx[p.currency] ?? 1;
  if (!p.costCenter) return { portfolio: p, tripSpend, spendNodes, budget: null, toSettle: 0, fx };
  const budget = budgetFor(p.costCenter, currentQuarter, companySpendFor(nodes, business, p.costCenter));
  return { portfolio: p, tripSpend, spendNodes, budget, toSettle: archived ? 0 : tripSpend, fx };
}

export const local = (eur: number, currency: string) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency, maximumFractionDigits: 0 }).format(eur * (sampleFx[currency] ?? 1));

export const branchName = (id: PortfolioId) => (id === "personal" ? "Personal" : branchOf(id).city);
