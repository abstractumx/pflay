import { eur, fx, ln, lines, num, pc, pct, sum, type CalcTool } from "@/lib/ops/tools/types";

// Finance calculators (Finance function). Formulas from the Pricing per Service, Margine Operativo, 5Y Costs Map,
// Runway management, Revenue Streams, Pre-Sales, 24M Bootstrap, Accounting, Berkus and Turnover workbooks.

const block = (ls: ReturnType<typeof lines>, b: string) => ls.filter((l) => String(l.block) === b);

export const pricingService: CalcTool = {
  id: "pricing-service", fn: "fin", title: "Pricing per service", source: "[FINANCE] Pricing per Service",
  summary: "Hourly rate that covers your target income, state contributions, overheads, management, marketing and professional costs (M1–M6), with min / average / max and a project quote.",
  disclaimer: "finance",
  inputs: [
    { key: "target", label: "M1 · target net income / year", kind: "money", default: 100000 },
    { key: "days", label: "Billable days / year", kind: "int", default: 125 },
    { key: "hours", label: "Hours / day", kind: "number", default: 8 },
    { key: "markup", label: "Step min → avg → max", kind: "percent", default: 33 },
    { key: "vat", label: "VAT", kind: "percent", default: 22 },
    { key: "proposal", label: "Project days for the quote", kind: "int", default: 120 },
    { key: "lines", label: "Cost lines (M2–M6)", kind: "lines", columns: [
      { key: "block", label: "Block", kind: "text" }, { key: "label", label: "Line", kind: "text" }, { key: "annual", label: "€ / year", kind: "money" },
      { key: "ded", label: "Deductible %", kind: "percent" }, { key: "vat", label: "VAT %", kind: "percent" }, { key: "rec", label: "VAT recoverable %", kind: "percent" },
    ], default: [
      { block: "M2", label: "INPS contributions (28% of target)", annual: 28000, ded: 0, vat: 0, rec: 0 },
      { block: "M2", label: "IRPEF (24% of target)", annual: 24000, ded: 0, vat: 0, rec: 0 },
      { block: "M2", label: "INAIL insurance", annual: 500, ded: 0, vat: 0, rec: 0 },
      { block: "M3", label: "Accountant", annual: 3500, ded: 0, vat: 22, rec: 0 },
      { block: "M3", label: "IP and copyright counsel", annual: 5000, ded: 0, vat: 22, rec: 0 },
      { block: "M3", label: "Legal counsel", annual: 8000, ded: 0, vat: 22, rec: 0 },
      { block: "M3", label: "Other consulting", annual: 3087, ded: 0, vat: 22, rec: 0 },
      { block: "M3", label: "Company reserves", annual: 4938, ded: 0, vat: 0, rec: 0 },
      { block: "M3", label: "Office and utilities", annual: 9948, ded: 0, vat: 22, rec: 0 },
      { block: "M3", label: "Contingency fund", annual: 15000, ded: 0, vat: 0, rec: 0 },
      { block: "M3", label: "Liquidity fund", annual: 10000, ded: 0, vat: 0, rec: 0 },
      { block: "M3", label: "Insurance", annual: 12000, ded: 0, vat: 0, rec: 0 },
      { block: "M3", label: "Client gifts (100 × €150)", annual: 15000, ded: 60, vat: 22, rec: 100 },
      { block: "M4", label: "Director pay", annual: 180000, ded: 60, vat: 0, rec: 0 },
      { block: "M4", label: "Withholding on director pay (20%)", annual: 36000, ded: 0, vat: 0, rec: 0 },
      { block: "M4", label: "CoCoCo collaboration", annual: 9000, ded: 0, vat: 0, rec: 0 },
      { block: "M5", label: "Marketing campaigns", annual: 3333, ded: 0, vat: 22, rec: 0 },
      { block: "M5", label: "Ads", annual: 3333, ded: 0, vat: 22, rec: 0 },
      { block: "M5", label: "Sales commissions", annual: 3334, ded: 0, vat: 22, rec: 0 },
      { block: "M6", label: "Meals and lodging", annual: 25000, ded: 75, vat: 22, rec: 0 },
      { block: "M6", label: "Transport", annual: 10000, ded: 75, vat: 22, rec: 100 },
      { block: "M6", label: "Car", annual: 50000, ded: 80, vat: 22, rec: 100 },
      { block: "M6", label: "Car running costs", annual: 17500, ded: 80, vat: 22, rec: 100 },
      { block: "M6", label: "Technology", annual: 10000, ded: 80, vat: 22, rec: 100 },
      { block: "M6", label: "Education and events", annual: 10000, ded: 100, vat: 22, rec: 100 },
    ] },
  ],
  run: (v) => {
    const ls = lines(v, "lines");
    const hoursYear = num(v, "days") * num(v, "hours");
    const m = pct(v, "markup");
    const blocks = ["M2", "M3", "M4", "M5", "M6"].map((b) => ({ b, total: sum(block(ls, b).map((l) => ln(l, "annual"))) }));
    const base = num(v, "target") + sum(blocks.map((x) => x.total));
    const min = hoursYear ? base / hoursYear : 0, avg = min * (1 + m), max = avg * (1 + m);
    const vat = pct(v, "vat");
    const deductible = sum(ls.map((l) => ln(l, "annual") * ln(l, "ded") / 100));
    const vatRec = sum(ls.map((l) => ln(l, "annual") * ln(l, "vat") / 100 * ln(l, "rec") / 100));
    const quoteH = num(v, "proposal") * num(v, "hours");
    return {
      kpis: [
        { label: "Annual cost base", value: eur(base), sub: `${fx(hoursYear, 0)} billable hours` },
        { label: "Min rate / hour", value: eur(min, true), sub: `${eur(min * (1 + vat), true)} incl. VAT` },
        { label: "Average rate / hour", value: eur(avg, true), sub: `${eur(avg * (1 + vat), true)} incl. VAT` },
        { label: "Max rate / hour", value: eur(max, true), sub: `${eur(max * (1 + vat), true)} incl. VAT` },
      ],
      tables: [
        { title: "Cost blocks", columns: ["Block", "€ / year", "Share", "€ / hour"], strong: [6], rows: [
          ["M1 · target income", eur(num(v, "target")), pc(num(v, "target") / base), eur(num(v, "target") / hoursYear, true)],
          ...blocks.map((x) => [`${x.b} · ${({ M2: "state", M3: "overheads", M4: "management", M5: "marketing", M6: "professional" } as Record<string, string>)[x.b]}`, eur(x.total), pc(x.total / base), eur(x.total / hoursYear, true)]),
          ["Total", eur(base), "100.0%", eur(min, true)],
        ] },
        { title: "Revenue scenarios (billable hours × rate)", columns: ["Scenario", "Revenue", "Incl. VAT", "Above cost base"], rows: [min, avg, max].map((r, i) => {
          const rev = r * hoursYear;
          return [["Min", "Average", "Max"][i], eur(rev), eur(rev * (1 + vat)), eur(rev - base)];
        }) },
        { title: `Project quote · ${num(v, "proposal")} days`, columns: ["Rate", "Quote", "Incl. VAT"], rows: [min, avg, max].map((r, i) => [["Min", "Average", "Max"][i], eur(r * quoteH), eur(r * quoteH * (1 + vat))]) },
        { title: "Deductions and VAT", columns: ["Item", "Amount"], rows: [["Deductible costs", eur(deductible)], ["Recoverable VAT", eur(vatRec)]] },
      ],
    };
  },
};

export const marginCascade: CalcTool = {
  id: "margin-cascade", fn: "fin", title: "Margin cascade (M1–M5)", source: "[FINANCE] Margine Operativo",
  summary: "From revenue to net margin: gross margin, contribution, EBITDA, operating net and net margin, each as a share of revenue.",
  inputs: [
    { key: "revenue", label: "Revenue", kind: "money", default: 500000 },
    { key: "direct", label: "Direct costs", kind: "lines", columns: [{ key: "label", label: "Line", kind: "text" }, { key: "amount", label: "€", kind: "money" }], default: [
      { label: "Materials", amount: 60000 }, { label: "Direct labour", amount: 90000 }, { label: "Subcontractors", amount: 30000 }, { label: "Shipping", amount: 10000 },
      { label: "Licences", amount: 8000 }, { label: "Packaging", amount: 4000 }, { label: "Other direct", amount: 3000 }] },
    { key: "marketing", label: "Marketing", kind: "money", default: 40000 },
    { key: "overheads", label: "Overheads", kind: "lines", columns: [{ key: "label", label: "Line", kind: "text" }, { key: "amount", label: "€", kind: "money" }], default: [
      { label: "Rent", amount: 36000 }, { label: "Utilities", amount: 6000 }, { label: "Insurance", amount: 8000 }, { label: "Maintenance", amount: 4000 }, { label: "Legal", amount: 6000 },
      { label: "Technology", amount: 15000 }, { label: "Professional services", amount: 12000 }, { label: "Salaries", amount: 120000 }, { label: "Travel", amount: 10000 }, { label: "Training", amount: 4000 }] },
    { key: "depreciation", label: "Depreciation", kind: "money", default: 12000 },
    { key: "financial", label: "Financial charges", kind: "money", default: 5000 },
    { key: "tax", label: "Taxes on profit", kind: "percent", default: 27.9, hint: "IRES 24% + IRAP 3.9% (simplified)" },
    { key: "nonop", label: "Non-operating costs", kind: "money", default: 2000 },
    { key: "rnd", label: "R&D", kind: "money", default: 10000 },
    { key: "gains", label: "Non-operating gains", kind: "money", default: 1000 },
  ],
  run: (v) => {
    const r = num(v, "revenue");
    const d = sum(lines(v, "direct").map((l) => ln(l, "amount")));
    const m1 = r - d, m2 = m1 - num(v, "marketing");
    const oh = sum(lines(v, "overheads").map((l) => ln(l, "amount")));
    const m3 = m2 - oh, ebit = m3 - num(v, "depreciation"), ebt = ebit - num(v, "financial");
    const taxes = Math.max(0, ebt) * pct(v, "tax"), m4 = ebt - taxes;
    const m5 = m4 - num(v, "nonop") - num(v, "rnd") + num(v, "gains");
    const row = (label: string, n: number) => [label, eur(n), pc(r ? n / r : 0)];
    return {
      kpis: [{ label: "M1 gross margin", value: pc(r ? m1 / r : 0) }, { label: "M3 EBITDA", value: eur(m3), sub: pc(r ? m3 / r : 0) },
        { label: "M5 net margin", value: eur(m5), sub: pc(r ? m5 / r : 0), tone: m5 < 0 ? "bad" : "good" }],
      tables: [{ title: "Cascade", columns: ["Line", "€", "% revenue"], strong: [2, 4, 6, 10, 14], rows: [
        row("Revenue", r), row("− Direct costs", -d), row("M1 · Gross margin", m1), row("− Marketing", -num(v, "marketing")), row("M2 · Contribution", m2),
        row("− Overheads", -oh), row("M3 · EBITDA (MOL)", m3), row("− Depreciation", -num(v, "depreciation")), row("EBIT", ebit), row("− Financial charges", -num(v, "financial")),
        row("M4 · Operating net (after tax)", m4), row("− Non-operating and R&D", -num(v, "nonop") - num(v, "rnd")), row("+ Non-operating gains", num(v, "gains")), row("Taxes", -taxes), row("M5 · Net margin", m5),
      ] }],
    };
  },
};

export const fiveYearPnl: CalcTool = {
  id: "five-year-pnl", fn: "fin", title: "Five-year P&L", source: "[CASH OUT] 5Y Costs Map · REVENUE – COGS – OPEX – EBT – EBIT – EBITA – EBITDA",
  summary: "Revenue, COGS and OPEX over five years down to EBITDA, EBITA, EBIT, EBT and net income.",
  inputs: [
    { key: "rev", label: "Revenue · year 1", kind: "money", default: 300000 }, { key: "growth", label: "Revenue growth / year", kind: "percent", default: 25 },
    { key: "cogs", label: "COGS · % of revenue", kind: "percent", default: 35 }, { key: "opex", label: "OPEX · year 1", kind: "money", default: 120000 },
    { key: "opexg", label: "OPEX growth / year", kind: "percent", default: 10 }, { key: "dep", label: "Depreciation (tangible) / year", kind: "money", default: 15000 },
    { key: "amo", label: "Amortisation (intangible) / year", kind: "money", default: 5000 }, { key: "int", label: "Interest / year", kind: "money", default: 6000 },
    { key: "tax", label: "Tax rate", kind: "percent", default: 27.9, hint: "IRES 24% + IRAP 3.9% (simplified)" },
  ],
  run: (v) => {
    const years = [0, 1, 2, 3, 4].map((i) => {
      const rev = num(v, "rev") * (1 + pct(v, "growth")) ** i, cogs = rev * pct(v, "cogs"), opex = num(v, "opex") * (1 + pct(v, "opexg")) ** i;
      const ebitda = rev - cogs - opex, ebita = ebitda - num(v, "dep"), ebit = ebita - num(v, "amo"), ebt = ebit - num(v, "int");
      const tax = Math.max(0, ebt) * pct(v, "tax");
      return { rev, cogs, gp: rev - cogs, opex, ebitda, ebita, ebit, ebt, tax, net: ebt - tax };
    });
    const r = (label: string, k: keyof (typeof years)[number]) => [label, ...years.map((y) => eur(y[k]))];
    return {
      kpis: [{ label: "Revenue · year 5", value: eur(years[4].rev) }, { label: "EBITDA · year 5", value: eur(years[4].ebitda), sub: pc(years[4].ebitda / years[4].rev) },
        { label: "Net income, 5 years", value: eur(sum(years.map((y) => y.net))), tone: sum(years.map((y) => y.net)) < 0 ? "bad" : "good" }],
      tables: [{ title: "P&L", columns: ["", "Y1", "Y2", "Y3", "Y4", "Y5"], strong: [2, 4, 7, 9], rows: [
        r("Revenue", "rev"), r("COGS", "cogs"), r("Gross profit", "gp"), r("OPEX", "opex"), r("EBITDA", "ebitda"), r("EBITA", "ebita"), r("EBIT", "ebit"), r("EBT", "ebt"), r("Taxes", "tax"), r("Net income", "net"),
        ["EBITDA margin", ...years.map((y) => pc(y.ebitda / y.rev))],
      ] }],
    };
  },
};

export function runwayMonths(cash: number, inflow: number, outflow: number) {
  const burn = outflow - inflow;
  return { burn, months: burn > 0 ? cash / burn : Infinity };
}
export const runway: CalcTool = {
  id: "runway", fn: "fin", title: "Runway and burn", source: "[FINANCE] Runway management · [CASHFLOW] Cash runaway",
  summary: "Net burn, runway in months and the go / no-go line against your target runway.",
  inputs: [
    { key: "cash", label: "Cash on hand", kind: "money", default: 250000 }, { key: "in", label: "Monthly inflows", kind: "money", default: 20000 },
    { key: "out", label: "Monthly outflows (gross burn)", kind: "money", default: 35000 }, { key: "target", label: "Target runway (months)", kind: "int", default: 18 },
  ],
  run: (v) => {
    const { burn, months } = runwayMonths(num(v, "cash"), num(v, "in"), num(v, "out"));
    const ok = months >= num(v, "target");
    return {
      kpis: [
        { label: "Gross burn / month", value: eur(num(v, "out")) }, { label: "Net burn / month", value: eur(burn), tone: burn > 0 ? "watch" : "good" },
        { label: "Runway", value: Number.isFinite(months) ? `${fx(months)} months` : "Cash positive", tone: ok ? "good" : "bad" },
        { label: "Decision", value: ok ? "GO · green" : "NO-GO · red", sub: `target ${num(v, "target")} months`, tone: ok ? "good" : "bad" },
      ],
      notes: ["Runway = cash on hand ÷ net burn (outflows − inflows). Below the target the plan turns red: cut burn or raise before committing."],
    };
  },
};

export const depreciation: CalcTool = {
  id: "depreciation", fn: "fin", title: "Depreciation plan", source: "[CASH OUT] 5Y Costs Map · Depreciation plans",
  summary: "Straight-line depreciation schedule with book value and the tax saving each year.",
  inputs: [
    { key: "cost", label: "Asset cost", kind: "money", default: 48000 }, { key: "salvage", label: "Salvage value", kind: "money", default: 8000 },
    { key: "life", label: "Useful life (years)", kind: "int", default: 5 }, { key: "start", label: "First year", kind: "int", default: 2026 }, { key: "tax", label: "Tax rate", kind: "percent", default: 24 },
  ],
  run: (v) => {
    const life = Math.max(1, Math.round(num(v, "life"))), dep = (num(v, "cost") - num(v, "salvage")) / life;
    const rows = Array.from({ length: life }, (_, i) => [String(num(v, "start") + i), eur(dep), eur(dep * (i + 1)), eur(num(v, "cost") - dep * (i + 1)), eur(dep * pct(v, "tax"))]);
    return { kpis: [{ label: "Depreciation / year", value: eur(dep) }, { label: "Total tax saving", value: eur(dep * life * pct(v, "tax")) }],
      tables: [{ title: "Schedule", columns: ["Year", "Depreciation", "Accumulated", "Book value", "Tax saving"], rows }] };
  },
};

export const revenueStreams: CalcTool = {
  id: "revenue-streams", fn: "fin", title: "Revenue streams", source: "[CASH IN] Revenue Streams",
  summary: "Price list per revenue stream with VAT, and the yearly revenue each one brings.",
  inputs: [{ key: "lines", label: "Streams", kind: "lines", columns: [
    { key: "label", label: "Stream", kind: "text" }, { key: "price", label: "Price", kind: "money" }, { key: "units", label: "Units / year", kind: "int" }, { key: "vat", label: "VAT %", kind: "percent" },
  ], default: [
    { label: "REV01 · Project", price: 10000, units: 4, vat: 22 }, { label: "REV02 · Retainer (month)", price: 2500, units: 12, vat: 22 },
    { label: "REV03 · Hourly", price: 90, units: 400, vat: 22 }, { label: "REV04 · Subscription (month)", price: 49, units: 600, vat: 22 },
    { label: "REV05 · Workshop", price: 1500, units: 6, vat: 22 }, { label: "REV06 · Licensing", price: 5000, units: 2, vat: 22 },
  ] }],
  run: (v) => {
    const ls = lines(v, "lines");
    const rows = ls.map((l) => {
      const net = ln(l, "price") * ln(l, "units"), vat = net * ln(l, "vat") / 100;
      return [String(l.label), eur(ln(l, "price")), eur(ln(l, "price") * (1 + ln(l, "vat") / 100)), eur(net), eur(vat), eur(net + vat)];
    });
    const net = sum(ls.map((l) => ln(l, "price") * ln(l, "units")));
    return { kpis: [{ label: "Revenue / year (net)", value: eur(net) }, { label: "Streams", value: String(ls.length) }],
      tables: [{ title: "Streams", columns: ["Stream", "Price", "Price + VAT", "Net / year", "VAT", "Gross / year"], rows }] };
  },
};

export const preSales: CalcTool = {
  id: "pre-sales", fn: "fin", title: "Pre-sales target", source: "[CASH IN][0] Pre Sales Strategy",
  summary: "Pre-sales funnel by client tier: quantity × price = target, before launch.",
  inputs: [{ key: "lines", label: "Tiers", kind: "lines", columns: [{ key: "label", label: "Tier", kind: "text" }, { key: "qty", label: "Quantity", kind: "int" }, { key: "price", label: "Price", kind: "money" }], default: [
    { label: "Early adopters", qty: 50, price: 490 }, { label: "White paper", qty: 200, price: 49 }, { label: "Pre-alpha", qty: 100, price: 990 }, { label: "Alpha launch", qty: 300, price: 1490 },
  ] }],
  run: (v) => {
    const ls = lines(v, "lines"), total = sum(ls.map((l) => ln(l, "qty") * ln(l, "price")));
    return { kpis: [{ label: "Pre-sales target", value: eur(total) }, { label: "Units", value: fx(sum(ls.map((l) => ln(l, "qty"))), 0) }],
      tables: [{ title: "Tiers", columns: ["Tier", "Qty", "Price", "Target", "Share"], rows: ls.map((l) => [String(l.label), fx(ln(l, "qty"), 0), eur(ln(l, "price")), eur(ln(l, "qty") * ln(l, "price")), pc(total ? ln(l, "qty") * ln(l, "price") / total : 0)]) }] };
  },
};

export const bootstrap24m: CalcTool = {
  id: "bootstrap-24m", fn: "fin", title: "24-month bootstrap plan", source: "[CASH IN][1] 24MBootstrap Strategy",
  summary: "Capital raised and spent against target, revenue and liquidity, quarter by quarter over 24 months.",
  inputs: [{ key: "lines", label: "Quarters", kind: "lines", columns: [
    { key: "label", label: "Period", kind: "text" }, { key: "raiseT", label: "Raise target", kind: "money" }, { key: "raiseA", label: "Raised", kind: "money" },
    { key: "spendT", label: "Spend target", kind: "money" }, { key: "spendA", label: "Spent", kind: "money" }, { key: "rev", label: "Revenue", kind: "money" },
  ], default: [
    { label: "Q1 · FFF", raiseT: 50000, raiseA: 40000, spendT: 30000, spendA: 28000, rev: 0 }, { label: "Q2", raiseT: 0, raiseA: 0, spendT: 30000, spendA: 33000, rev: 5000 },
    { label: "Q3 · pre-seed", raiseT: 150000, raiseA: 120000, spendT: 45000, spendA: 41000, rev: 12000 }, { label: "Q4", raiseT: 0, raiseA: 0, spendT: 50000, spendA: 52000, rev: 20000 },
    { label: "Q5", raiseT: 0, raiseA: 0, spendT: 55000, spendA: 0, rev: 0 }, { label: "Q6 · seed", raiseT: 500000, raiseA: 0, spendT: 70000, spendA: 0, rev: 0 },
    { label: "Q7", raiseT: 0, raiseA: 0, spendT: 90000, spendA: 0, rev: 0 }, { label: "Q8", raiseT: 0, raiseA: 0, spendT: 100000, spendA: 0, rev: 0 },
  ] }],
  run: (v) => {
    let liq = 0;
    const rows = lines(v, "lines").map((l) => {
      liq += ln(l, "raiseA") + ln(l, "rev") - ln(l, "spendA");
      const d = (a: number, t: number) => (t ? pc(a / t - 1, 0) : "—");
      return [String(l.label), eur(ln(l, "raiseA")), d(ln(l, "raiseA"), ln(l, "raiseT")), eur(ln(l, "spendA")), d(ln(l, "spendA"), ln(l, "spendT")), eur(ln(l, "rev")), eur(liq)];
    });
    return { kpis: [{ label: "Liquidity at last actual", value: eur(liq), tone: liq < 0 ? "bad" : "good" }],
      tables: [{ title: "Plan vs actual", columns: ["Period", "Raised", "vs target", "Spent", "vs target", "Revenue", "Liquidity"], rows }] };
  },
};

export function npv(rate: number, flows: number[]) { return flows.reduce((s, cf, t) => s + cf / (1 + rate) ** t, 0); }
export function irr(flows: number[]) {
  let lo = -0.99, hi = 10;
  if (npv(lo, flows) * npv(hi, flows) > 0) return NaN;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (npv(lo, flows) * npv(mid, flows) <= 0) hi = mid; else lo = mid; }
  return (lo + hi) / 2;
}
export const dcf: CalcTool = {
  id: "dcf", fn: "fin", title: "DCF, NPV, IRR and payback", source: "[CASHFLOW] Cashflow mapping All-in",
  summary: "Discounted cash flows with a terminal value: present values, enterprise value, NPV, IRR and payback year.",
  inputs: [
    { key: "inv", label: "Initial investment", kind: "money", default: 500000 }, { key: "rate", label: "Discount rate", kind: "percent", default: 10 },
    { key: "g", label: "Terminal growth", kind: "percent", default: 2 },
    { key: "cf", label: "Cash flows", kind: "lines", columns: [{ key: "label", label: "Year", kind: "text" }, { key: "cf", label: "Cash flow", kind: "money" }], default: [
      { label: "Y1", cf: 100000 }, { label: "Y2", cf: 150000 }, { label: "Y3", cf: 200000 }, { label: "Y4", cf: 250000 }, { label: "Y5", cf: 300000 }] },
  ],
  run: (v) => {
    const r = pct(v, "rate"), g = pct(v, "g"), cfs = lines(v, "cf").map((l) => ln(l, "cf"));
    const pv = cfs.map((c, i) => c / (1 + r) ** (i + 1));
    const last = cfs[cfs.length - 1] ?? 0, tv = r > g ? last * (1 + g) / (r - g) : NaN, pvtv = tv / (1 + r) ** cfs.length;
    const flows = [-num(v, "inv"), ...cfs];
    let cum = -num(v, "inv"), pay = -1;
    cfs.forEach((c, i) => { cum += c; if (pay < 0 && cum >= 0) pay = i + 1; });
    return {
      kpis: [
        { label: "NPV (explicit years)", value: eur(npv(r, flows)), tone: npv(r, flows) >= 0 ? "good" : "bad" }, { label: "IRR", value: pc(irr(flows)) },
        { label: "Enterprise value (incl. terminal)", value: eur(sum(pv) + pvtv) }, { label: "Payback", value: pay > 0 ? `Year ${pay}` : "Beyond horizon" },
      ],
      tables: [{ title: "Present values", columns: ["Year", "Cash flow", "Discount factor", "Present value"], rows: [
        ...cfs.map((c, i) => [String(lines(v, "cf")[i].label), eur(c), fx(1 / (1 + r) ** (i + 1), 3), eur(pv[i])]),
        ["Terminal value", eur(tv), fx(1 / (1 + r) ** cfs.length, 3), eur(pvtv)],
      ] }],
    };
  },
};

export const corporateFinance: CalcTool = {
  id: "corporate-finance", fn: "fin", title: "WACC, EVA, LTV:CAC and EV", source: "[FINANCE] Accounting",
  summary: "Cost of capital, economic value added, unit economics and enterprise value in one place.",
  inputs: [
    { key: "e", label: "Equity value", kind: "money", default: 2000000 }, { key: "d", label: "Debt", kind: "money", default: 800000 },
    { key: "re", label: "Cost of equity", kind: "percent", default: 12 }, { key: "rd", label: "Cost of debt", kind: "percent", default: 5 }, { key: "t", label: "Tax rate", kind: "percent", default: 24 },
    { key: "nopat", label: "NOPAT", kind: "money", default: 300000 }, { key: "cap", label: "Invested capital", kind: "money", default: 2500000 },
    { key: "arpu", label: "Revenue / customer / month", kind: "money", default: 120 }, { key: "gm", label: "Gross margin", kind: "percent", default: 70 },
    { key: "churn", label: "Monthly churn", kind: "percent", default: 3 }, { key: "cac", label: "CAC", kind: "money", default: 900 }, { key: "cash", label: "Cash", kind: "money", default: 300000 },
  ],
  run: (v) => {
    const E = num(v, "e"), D = num(v, "d"), V = E + D;
    const wacc = V ? (E / V) * pct(v, "re") + (D / V) * pct(v, "rd") * (1 - pct(v, "t")) : 0;
    const eva = num(v, "nopat") - wacc * num(v, "cap");
    const unit = num(v, "arpu") * pct(v, "gm"), ltv = pct(v, "churn") ? unit / pct(v, "churn") : Infinity;
    const ratio = num(v, "cac") ? ltv / num(v, "cac") : Infinity;
    return { kpis: [
      { label: "WACC", value: pc(wacc, 2) }, { label: "EVA", value: eur(eva), tone: eva >= 0 ? "good" : "bad" },
      { label: "LTV : CAC", value: `${fx(ratio)} : 1`, sub: `LTV ${eur(ltv)} · payback ${fx(unit ? num(v, "cac") / unit : 0)} months`, tone: ratio >= 3 ? "good" : "watch" },
      { label: "Enterprise value", value: eur(E + D - num(v, "cash")) },
    ], notes: ["WACC = E/V·Re + D/V·Rd·(1−t) · EVA = NOPAT − WACC × capital · LTV = monthly gross profit per customer ÷ churn · EV = equity + debt − cash."] };
  },
};

export const berkus: CalcTool = {
  id: "berkus", fn: "fin", title: "Berkus valuation", source: "[Valuation] Berkus valuation method",
  summary: "Pre-revenue valuation: up to €500k for each of five risk-reducing elements.",
  inputs: [
    { key: "idea", label: "Sound idea (basic value, product risk)", kind: "money", default: 400000 },
    { key: "proto", label: "Prototype (technology risk)", kind: "money", default: 300000 },
    { key: "team", label: "Quality management team (execution risk)", kind: "money", default: 350000 },
    { key: "rel", label: "Strategic relationships (market risk)", kind: "money", default: 150000 },
    { key: "sales", label: "Product rollout or sales (production risk)", kind: "money", default: 100000 },
  ],
  run: (v) => {
    const ks = ["idea", "proto", "team", "rel", "sales"], capped = ks.map((k) => Math.min(500000, Math.max(0, num(v, k))));
    return { kpis: [{ label: "Pre-money valuation", value: eur(sum(capped)), sub: "max €2.5M" }],
      notes: capped.some((c, i) => c !== num(v, ks[i])) ? ["Each element is capped at €500,000."] : [] };
  },
};

export const turnover: CalcTool = {
  id: "turnover", fn: "fin", title: "Turnover value", source: "[TURNOVER] Determinate Turnover Value",
  summary: "Units × price per product or service, less VAT and discounts, monthly and yearly.",
  inputs: [{ key: "lines", label: "Products and services", kind: "lines", columns: [
    { key: "label", label: "Item", kind: "text" }, { key: "units", label: "Units / month", kind: "int" }, { key: "price", label: "Price incl. VAT", kind: "money" },
    { key: "vat", label: "VAT %", kind: "percent" }, { key: "disc", label: "Discount %", kind: "percent" },
  ], default: [
    { label: "Product A", units: 120, price: 49, vat: 22, disc: 5 }, { label: "Product B", units: 40, price: 199, vat: 22, disc: 0 }, { label: "Product C", units: 15, price: 590, vat: 22, disc: 10 },
    { label: "Service X", units: 8, price: 1200, vat: 22, disc: 0 }, { label: "Service Y", units: 3, price: 4500, vat: 22, disc: 5 },
  ] }],
  run: (v) => {
    const rows = lines(v, "lines").map((l) => {
      const gross = ln(l, "units") * ln(l, "price"), net = gross / (1 + ln(l, "vat") / 100) * (1 - ln(l, "disc") / 100);
      return { label: String(l.label), gross, net };
    });
    const net = sum(rows.map((r) => r.net));
    return { kpis: [{ label: "Net turnover / month", value: eur(net) }, { label: "Net turnover / year", value: eur(net * 12) }],
      tables: [{ title: "Turnover", columns: ["Item", "Gross / month", "Net / month", "Net / year"], rows: rows.map((r) => [r.label, eur(r.gross), eur(r.net), eur(r.net * 12)]) }] };
  },
};

export const threeStatement: CalcTool = {
  id: "three-statement", fn: "fin", title: "Three-statement model", source: "[FINANCE] Financials – Balance Sheets – Cashflow · Holding Structure (CE, SP, Q Cash Flow)",
  summary: "Income statement, cash flow (indirect) and closing cash from one set of figures.",
  inputs: [
    { key: "rev", label: "Revenue", kind: "money", default: 600000 }, { key: "cogs", label: "COGS", kind: "money", default: 220000 }, { key: "opex", label: "OPEX", kind: "money", default: 250000 },
    { key: "da", label: "Depreciation and amortisation", kind: "money", default: 30000 }, { key: "int", label: "Interest", kind: "money", default: 8000 }, { key: "tax", label: "Tax rate", kind: "percent", default: 27.9 },
    { key: "dRec", label: "Increase in receivables", kind: "money", default: 25000 }, { key: "dInv", label: "Increase in inventory", kind: "money", default: 5000 }, { key: "dPay", label: "Increase in payables", kind: "money", default: 12000 },
    { key: "capex", label: "Capex", kind: "money", default: 40000 }, { key: "debtIn", label: "New debt", kind: "money", default: 0 }, { key: "debtOut", label: "Debt repaid", kind: "money", default: 20000 },
    { key: "div", label: "Dividends", kind: "money", default: 0 }, { key: "open", label: "Opening cash", kind: "money", default: 150000 },
  ],
  run: (v) => {
    const ebitda = num(v, "rev") - num(v, "cogs") - num(v, "opex"), ebit = ebitda - num(v, "da"), ebt = ebit - num(v, "int");
    const tax = Math.max(0, ebt) * pct(v, "tax"), ni = ebt - tax;
    const cfo = ni + num(v, "da") - num(v, "dRec") - num(v, "dInv") + num(v, "dPay"), cfi = -num(v, "capex"), cff = num(v, "debtIn") - num(v, "debtOut") - num(v, "div");
    const close = num(v, "open") + cfo + cfi + cff;
    return {
      kpis: [{ label: "Net income", value: eur(ni), tone: ni < 0 ? "bad" : "good" }, { label: "Operating cash flow", value: eur(cfo) }, { label: "Closing cash", value: eur(close), tone: close < 0 ? "bad" : "good" }],
      tables: [
        { title: "Income statement", columns: ["", "€"], strong: [3, 7], rows: [["Revenue", eur(num(v, "rev"))], ["COGS", eur(-num(v, "cogs"))], ["OPEX", eur(-num(v, "opex"))], ["EBITDA", eur(ebitda)], ["D&A", eur(-num(v, "da"))], ["Interest", eur(-num(v, "int"))], ["Taxes", eur(-tax)], ["Net income", eur(ni)]] },
        { title: "Cash flow", columns: ["", "€"], strong: [0, 5, 6, 7, 8], rows: [["Net income", eur(ni)], ["+ D&A", eur(num(v, "da"))], ["− Receivables", eur(-num(v, "dRec"))], ["− Inventory", eur(-num(v, "dInv"))], ["+ Payables", eur(num(v, "dPay"))],
          ["Operating", eur(cfo)], ["Investing", eur(cfi)], ["Financing", eur(cff)], ["Closing cash", eur(close)]] },
      ],
    };
  },
};

// Ownership after successive rounds: each round's investor gets investment ÷ (pre-money + investment).
export function dilution(founders: { name: string; share: number }[], rounds: { name: string; inv: number; pre: number }[]) {
  let holders = founders.map((f) => ({ ...f }));
  const steps = rounds.map((r) => {
    const stake = r.pre + r.inv > 0 ? r.inv / (r.pre + r.inv) : 0;
    holders = [...holders.map((h) => ({ ...h, share: h.share * (1 - stake) })), { name: r.name, share: stake }];
    return { round: r.name, stake, post: r.pre + r.inv, holders: holders.map((h) => ({ ...h })) };
  });
  return steps;
}
export const equitySplit: CalcTool = {
  id: "equity-split", fn: "gov", title: "Equity split and dilution", source: "[Business][G&R] Equity Splitting",
  summary: "Founder split and the dilution of each funding round: investor % = investment ÷ (pre-money + investment).",
  inputs: [
    { key: "founders", label: "Founders", kind: "lines", columns: [{ key: "name", label: "Founder", kind: "text" }, { key: "share", label: "Share %", kind: "percent" }], default: [
      { name: "Founder 1", share: 60 }, { name: "Founder 2", share: 40 }] },
    { key: "rounds", label: "Rounds", kind: "lines", columns: [{ key: "name", label: "Round", kind: "text" }, { key: "inv", label: "Investment", kind: "money" }, { key: "pre", label: "Pre-money", kind: "money" }], default: [
      { name: "Friends & family", inv: 50000, pre: 450000 }, { name: "Seed", inv: 250000, pre: 1500000 }, { name: "Series A", inv: 2000000, pre: 8000000 }] },
  ],
  run: (v) => {
    const founders = lines(v, "founders").map((f) => ({ name: String(f.name), share: ln(f, "share") / 100 }));
    const steps = dilution(founders, lines(v, "rounds").map((r) => ({ name: String(r.name), inv: ln(r, "inv"), pre: ln(r, "pre") })));
    const last = steps[steps.length - 1];
    const fTotal = sum(founders.map((f) => f.share));
    return {
      kpis: [...steps.map((s) => ({ label: `${s.round} stake`, value: pc(s.stake), sub: `post-money ${eur(s.post)}` }))],
      tables: last ? [{ title: "Cap table after each round", columns: ["Holder", ...steps.map((s) => s.round)], rows: last.holders.map((h) => [h.name, ...steps.map((s) => {
        const x = s.holders.find((y) => y.name === h.name);
        return x ? pc(x.share) : "—";
      })]) }] : [],
      notes: Math.abs(fTotal - 1) > 0.001 ? [`Founder shares add to ${pc(fTotal)}, not 100%.`] : [],
    };
  },
};

export const investorScorecard: CalcTool = {
  id: "investor-scorecard", fn: "str", title: "Investor scorecard", source: "[STRATEGY] Strategy Design to EXCEL",
  summary: "Market (TAM / SAM / SOM), traction, the deal and the exit, as an investor reads them.",
  inputs: [
    { key: "tam", label: "TAM", kind: "money", default: 2000000000 }, { key: "sam", label: "SAM", kind: "money", default: 200000000 }, { key: "som", label: "SOM", kind: "money", default: 10000000 },
    { key: "mrr", label: "MRR today", kind: "money", default: 25000 }, { key: "mom", label: "MoM growth", kind: "percent", default: 8 },
    { key: "raise", label: "Raise", kind: "money", default: 1000000 }, { key: "pre", label: "Pre-money", kind: "money", default: 4000000 },
    { key: "mult", label: "Exit multiple (× ARR)", kind: "number", default: 5 }, { key: "years", label: "Years to exit", kind: "int", default: 5 }, { key: "yoy", label: "ARR growth after year 1", kind: "percent", default: 60 },
  ],
  run: (v) => {
    const arr = num(v, "mrr") * 12, arr12 = num(v, "mrr") * (1 + pct(v, "mom")) ** 12 * 12;
    const post = num(v, "pre") + num(v, "raise"), stake = post ? num(v, "raise") / post : 0;
    const arrExit = arr12 * (1 + pct(v, "yoy")) ** Math.max(0, num(v, "years") - 1), exit = arrExit * num(v, "mult");
    return { kpis: [
      { label: "SOM / SAM", value: pc(num(v, "sam") ? num(v, "som") / num(v, "sam") : 0) }, { label: "ARR today → in 12 months", value: `${eur(arr)} → ${eur(arr12)}` },
      { label: "Investor stake", value: pc(stake), sub: `post-money ${eur(post)}` }, { label: "Exit value", value: eur(exit), sub: `investor ${fx(num(v, "raise") ? exit * stake / num(v, "raise") : 0)}× money` },
    ] };
  },
};

export const financeTools = [pricingService, marginCascade, fiveYearPnl, runway, depreciation, revenueStreams, preSales, bootstrap24m, dcf, corporateFinance, berkus, turnover, threeStatement, equitySplit, investorScorecard];
