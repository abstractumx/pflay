import { eur, fx, ln, lines, num, pc, pct, str, sum, type CalcTool } from "@/lib/ops/tools/types";

// Marketing & Sales and Technology calculators: ad pricing, 12-month sales plan, P&L statement, sales productivity
// and software estimation (COCOMO, function points, use-case points, three-point).

export const adPricing: CalcTool = {
  id: "ad-pricing", fn: "mks", title: "Ad space pricing", source: "[MARKETING] Pricing for an advertising",
  summary: "Cost-plus price for an advertising space: monthly costs, location value and margin.",
  inputs: [
    { key: "costs", label: "Monthly costs", kind: "lines", columns: [{ key: "label", label: "Cost", kind: "text" }, { key: "amount", label: "€ / month", kind: "money" }], default: [
      { label: "Panel rent", amount: 300 }, { label: "Installation (one-off ÷ 12)", amount: 33 }, { label: "Electricity", amount: 40 }, { label: "Permits", amount: 60 }, { label: "Printing", amount: 150 }, { label: "Admin", amount: 50 }] },
    { key: "value", label: "Location value multiplier", kind: "number", default: 1.2, hint: "Traffic, demographics and location" },
    { key: "margin", label: "Margin", kind: "percent", default: 40 },
  ],
  run: (v) => {
    const cost = sum(lines(v, "costs").map((l) => ln(l, "amount"))), price = cost * num(v, "value") * (1 + pct(v, "margin"));
    return { kpis: [{ label: "Cost / month", value: eur(cost) }, { label: "Price / month", value: eur(price) }, { label: "Price / week", value: eur(price * 12 / 52) }] };
  },
};

export const salesPlan: CalcTool = {
  id: "sales-plan", fn: "mks", title: "12-month sales plan", source: "[Marketing & Sales] 12M Sales Plan",
  summary: "Monthly sales target vs forecast, with the marketing and sales budget and the cost of each euro sold.",
  inputs: [{ key: "lines", label: "Months", kind: "lines", columns: [
    { key: "label", label: "Month", kind: "text" }, { key: "target", label: "Target", kind: "money" }, { key: "forecast", label: "Forecast", kind: "money" },
    { key: "mkt", label: "Marketing budget", kind: "money" }, { key: "sales", label: "Sales budget", kind: "money" },
  ], default: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, i) => ({
    label: m, target: 40000 + i * 4000, forecast: 38000 + i * 4200 - (i % 3) * 2500, mkt: 4000 + (i % 4) * 500, sales: 3000,
  })) }],
  run: (v) => {
    let ct = 0, cf = 0;
    const ls = lines(v, "lines");
    const rows = ls.map((l) => {
      ct += ln(l, "target"); cf += ln(l, "forecast");
      const spend = ln(l, "mkt") + ln(l, "sales");
      return [String(l.label), eur(ln(l, "target")), eur(ln(l, "forecast")), pc(ln(l, "target") ? ln(l, "forecast") / ln(l, "target") - 1 : 0), eur(spend), pc(ln(l, "forecast") ? spend / ln(l, "forecast") : 0), eur(cf - ct)];
    });
    return { kpis: [{ label: "Target / year", value: eur(ct) }, { label: "Forecast / year", value: eur(cf), sub: pc(ct ? cf / ct - 1 : 0), tone: cf >= ct ? "good" : "watch" }],
      tables: [{ title: "Plan", columns: ["Month", "Target", "Forecast", "Variance", "Spend", "Cost of sales", "Cumulative gap"], rows }] };
  },
};

export const pnlStatement: CalcTool = {
  id: "pnl-statement", fn: "mks", title: "Profit and loss statement", source: "[Marketing & Sales] Profit-and-Loss-Statement",
  summary: "Net revenue, gross profit, operating income and net income for a period.",
  inputs: [
    { key: "r1", label: "Revenue stream 1", kind: "money", default: 180000 }, { key: "r2", label: "Revenue stream 2", kind: "money", default: 60000 }, { key: "ret", label: "Returns and refunds", kind: "money", default: 6000 },
    { key: "cogs", label: "Cost of goods sold", kind: "lines", columns: [{ key: "label", label: "Line", kind: "text" }, { key: "amount", label: "€", kind: "money" }], default: [{ label: "Materials", amount: 50000 }, { label: "Direct labour", amount: 40000 }] },
    { key: "opex", label: "Operating expenses", kind: "lines", columns: [{ key: "label", label: "Line", kind: "text" }, { key: "amount", label: "€", kind: "money" }], default: [
      { label: "Salaries", amount: 60000 }, { label: "Rent", amount: 18000 }, { label: "Marketing", amount: 15000 }, { label: "Utilities", amount: 4000 }, { label: "Other", amount: 6000 }] },
    { key: "tax", label: "Tax rate", kind: "percent", default: 27.9 },
  ],
  run: (v) => {
    const net = num(v, "r1") + num(v, "r2") - num(v, "ret"), cogs = sum(lines(v, "cogs").map((l) => ln(l, "amount"))), gp = net - cogs;
    const opex = sum(lines(v, "opex").map((l) => ln(l, "amount"))), op = gp - opex, tax = Math.max(0, op) * pct(v, "tax"), ni = op - tax;
    return { kpis: [{ label: "Gross profit", value: eur(gp), sub: pc(net ? gp / net : 0) }, { label: "Operating income", value: eur(op) }, { label: "Net income", value: eur(ni), tone: ni < 0 ? "bad" : "good" }],
      tables: [{ title: "Statement", columns: ["", "€"], strong: [0, 2, 4, 6], rows: [["Net revenue", eur(net)], ["Cost of goods sold", eur(-cogs)], ["Gross profit", eur(gp)], ["Operating expenses", eur(-opex)], ["Operating income", eur(op)], ["Taxes", eur(-tax)], ["Net income", eur(ni)]] }] };
  },
};

export const salesProductivity: CalcTool = {
  id: "sales-productivity", fn: "mks", title: "Sales productivity", source: "[Sales] Pianificazione Budget Vendite · Sales Productivity",
  summary: "Average deal size, win rate, sales cycle and revenue per rep.",
  inputs: [
    { key: "revenue", label: "Revenue closed", kind: "money", default: 360000 }, { key: "won", label: "Deals won", kind: "int", default: 24 }, { key: "opps", label: "Opportunities", kind: "int", default: 80 },
    { key: "cycle", label: "Total days from first contact to close (all won deals)", kind: "int", default: 1080 }, { key: "reps", label: "Sales reps", kind: "int", default: 3 },
  ],
  run: (v) => ({ kpis: [
    { label: "Average deal", value: eur(num(v, "won") ? num(v, "revenue") / num(v, "won") : 0) }, { label: "Win rate", value: pc(num(v, "opps") ? num(v, "won") / num(v, "opps") : 0) },
    { label: "Sales cycle", value: `${fx(num(v, "won") ? num(v, "cycle") / num(v, "won") : 0, 0)} days` }, { label: "Revenue per rep", value: eur(num(v, "reps") ? num(v, "revenue") / num(v, "reps") : 0) },
  ] }),
};

const cocomo: Record<string, { a: number; b: number; c: number; d: number }> = {
  organic: { a: 3.2, b: 1.05, c: 2.5, d: 0.38 }, semi: { a: 3.0, b: 1.12, c: 2.5, d: 0.35 }, embedded: { a: 2.8, b: 1.2, c: 2.5, d: 0.32 },
};
export function cocomoEstimate(kloc: number, mode: string, eaf: number) {
  const k = cocomo[mode] ?? cocomo.organic, effort = k.a * kloc ** k.b * eaf, time = k.c * effort ** k.d;
  return { effort, time, team: time ? effort / time : 0 };
}
export const softwareEstimate: CalcTool = {
  id: "software-estimate", fn: "tec", title: "Software estimation", source: "[IT Research] Software and IT Valuation",
  summary: "Intermediate COCOMO with cost drivers, function points, use-case points and a three-point estimate.",
  inputs: [
    { key: "kloc", label: "Size (thousand lines of code)", kind: "number", default: 20 },
    { key: "mode", label: "Project type", kind: "select", default: "organic", options: [{ value: "organic", label: "Organic · small team, familiar" }, { value: "semi", label: "Semi-detached" }, { value: "embedded", label: "Embedded · tight constraints" }] },
    { key: "rely", label: "Required reliability", kind: "select", default: "1", options: [{ value: "0.75", label: "Very low 0.75" }, { value: "0.88", label: "Low 0.88" }, { value: "1", label: "Nominal 1.00" }, { value: "1.15", label: "High 1.15" }, { value: "1.4", label: "Very high 1.40" }] },
    { key: "cplx", label: "Product complexity", kind: "select", default: "1", options: [{ value: "0.7", label: "Very low 0.70" }, { value: "0.85", label: "Low 0.85" }, { value: "1", label: "Nominal 1.00" }, { value: "1.15", label: "High 1.15" }, { value: "1.3", label: "Very high 1.30" }, { value: "1.65", label: "Extra high 1.65" }] },
    { key: "acap", label: "Analyst capability", kind: "select", default: "1", options: [{ value: "1.46", label: "Very low 1.46" }, { value: "1.19", label: "Low 1.19" }, { value: "1", label: "Nominal 1.00" }, { value: "0.86", label: "High 0.86" }, { value: "0.71", label: "Very high 0.71" }] },
    { key: "tool", label: "Use of software tools", kind: "select", default: "1", options: [{ value: "1.24", label: "Very low 1.24" }, { value: "1.1", label: "Low 1.10" }, { value: "1", label: "Nominal 1.00" }, { value: "0.91", label: "High 0.91" }, { value: "0.83", label: "Very high 0.83" }] },
    { key: "rate", label: "Cost / person-month", kind: "money", default: 6500 },
    { key: "ufp", label: "Unadjusted function points", kind: "int", default: 120 }, { key: "gsc", label: "Sum of 14 general system characteristics (0–70)", kind: "int", default: 35 },
    { key: "uucw", label: "Use-case weight", kind: "int", default: 150 }, { key: "uaw", label: "Actor weight", kind: "int", default: 12 }, { key: "tcf", label: "Technical factor", kind: "number", default: 1 }, { key: "ecf", label: "Environmental factor", kind: "number", default: 0.9 },
    { key: "hucp", label: "Hours per use-case point", kind: "int", default: 20 },
    { key: "o", label: "Optimistic (days)", kind: "number", default: 40 }, { key: "m", label: "Most likely (days)", kind: "number", default: 60 }, { key: "p", label: "Pessimistic (days)", kind: "number", default: 110 },
  ],
  run: (v) => {
    const eaf = ["rely", "cplx", "acap", "tool"].reduce((x, k) => x * (Number(str(v, k)) || 1), 1);
    const c = cocomoEstimate(num(v, "kloc"), str(v, "mode"), eaf);
    const fp = num(v, "ufp") * (0.65 + 0.01 * num(v, "gsc")), ucp = (num(v, "uucw") + num(v, "uaw")) * num(v, "tcf") * num(v, "ecf");
    const te = (num(v, "o") + 4 * num(v, "m") + num(v, "p")) / 6, sd = (num(v, "p") - num(v, "o")) / 6;
    return {
      kpis: [
        { label: "COCOMO effort", value: `${fx(c.effort)} person-months`, sub: `EAF ${fx(eaf, 2)} · ${eur(c.effort * num(v, "rate"))}` },
        { label: "Schedule", value: `${fx(c.time)} months`, sub: `team ≈ ${fx(c.team)}` },
        { label: "Function points", value: fx(fp, 0) }, { label: "Use-case points", value: fx(ucp, 0), sub: `${fx(ucp * num(v, "hucp"), 0)} hours` },
        { label: "Three-point estimate", value: `${fx(te)} days`, sub: `± ${fx(sd)} (1σ)` },
      ],
      notes: ["Effort = a × KLOC^b × EAF; schedule = 2.5 × effort^d. FP = UFP × (0.65 + 0.01 × ΣGSC). UCP = (UUCW + UAW) × TCF × ECF. PERT = (O + 4M + P) ÷ 6."],
    };
  },
};

export const salesTools = [adPricing, salesPlan, pnlStatement, salesProductivity, softwareEstimate];
