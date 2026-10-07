import { eur, fx, num, pc, pct, str, type CalcTool } from "@/lib/ops/tools/types";

// Italian tax and labour calculators (Tax & Legal, HR). Rates are editable sample values from the owner's guides,
// to verify each year with the accountant. Not tax advice.

// Progressive tax over brackets [{ upTo, rate }], the last one open-ended.
export function progressive(income: number, brackets: { upTo: number; rate: number }[]) {
  let tax = 0, prev = 0;
  for (const b of brackets) {
    if (income <= prev) break;
    tax += (Math.min(income, b.upTo) - prev) * b.rate;
    prev = b.upTo;
  }
  return tax;
}
const irpefBrackets = (v: Parameters<CalcTool["run"]>[0]) => [
  { upTo: num(v, "b1"), rate: pct(v, "r1") }, { upTo: num(v, "b2"), rate: pct(v, "r2") }, { upTo: Infinity, rate: pct(v, "r3") },
];

export function flatRate(turnover: number, coeff: number, inps: number, sub: number) {
  const taxable = turnover * coeff, contrib = taxable * inps, tax = Math.max(0, taxable - contrib) * sub;
  return { taxable, contrib, tax };
}

export const flatVsOrdinary: CalcTool = {
  id: "flat-vs-ordinary", fn: "tax", title: "Flat-rate vs ordinary regime", source: "[Partita IVA] Quanto fatturare per guadagnare 5000 euro al mese · Creazione Srl Unipersonale",
  summary: "Net income under the flat-rate regime (forfettario) and the ordinary IRPEF regime, and the turnover needed to net a monthly target.",
  disclaimer: "tax",
  inputs: [
    { key: "turnover", label: "Turnover / year", kind: "money", default: 60000 }, { key: "costs", label: "Actual costs / year", kind: "money", default: 10000 },
    { key: "coeff", label: "Profitability coefficient (ATECO)", kind: "percent", default: 78, hint: "Professionals 78%, traders 40%, artisans 67%" },
    { key: "sub", label: "Flat-rate substitute tax", kind: "select", default: "15", options: [{ value: "5", label: "5% · first 5 years" }, { value: "15", label: "15%" }] },
    { key: "inps", label: "INPS rate (separate scheme)", kind: "percent", default: 26.07 },
    { key: "b1", label: "IRPEF bracket 1 up to", kind: "money", default: 28000 }, { key: "r1", label: "Rate 1", kind: "percent", default: 23 },
    { key: "b2", label: "IRPEF bracket 2 up to", kind: "money", default: 50000 }, { key: "r2", label: "Rate 2", kind: "percent", default: 35 }, { key: "r3", label: "Rate above", kind: "percent", default: 43 },
    { key: "target", label: "Target net / month", kind: "money", default: 5000 },
  ],
  run: (v) => {
    const T = num(v, "turnover"), C = num(v, "costs"), sub = Number(str(v, "sub")) / 100;
    const flat = flatRate(T, pct(v, "coeff"), pct(v, "inps"), sub), netFlat = T - C - flat.contrib - flat.tax;
    const income = Math.max(0, T - C), contribO = income * pct(v, "inps"), irpef = progressive(Math.max(0, income - contribO), irpefBrackets(v)), netOrd = T - C - contribO - irpef;
    // Turnover needed under the flat-rate regime to reach the monthly target (bisection).
    const target = num(v, "target") * 12;
    let lo = 0, hi = 10_000_000;
    for (let i = 0; i < 80; i++) {
      const mid = (lo + hi) / 2, f = flatRate(mid, pct(v, "coeff"), pct(v, "inps"), sub);
      if (mid - C - f.contrib - f.tax < target) lo = mid; else hi = mid;
    }
    return {
      kpis: [
        { label: "Net · flat-rate", value: eur(netFlat), sub: `${eur(netFlat / 12)} / month`, tone: netFlat >= netOrd ? "good" : undefined },
        { label: "Net · ordinary", value: eur(netOrd), sub: `${eur(netOrd / 12)} / month`, tone: netOrd > netFlat ? "good" : undefined },
        { label: `Turnover to net ${eur(num(v, "target"))} / month`, value: eur(hi), sub: "flat-rate regime" },
      ],
      tables: [{ title: "Comparison", columns: ["", "Flat-rate", "Ordinary"], rows: [
        ["Turnover", eur(T), eur(T)], ["Taxable income", eur(flat.taxable), eur(income)], ["INPS", eur(flat.contrib), eur(contribO)],
        ["Tax", eur(flat.tax), eur(irpef)], ["Costs paid", eur(C), eur(C)], ["Net", eur(netFlat), eur(netOrd)], ["Tax + INPS on turnover", pc((flat.contrib + flat.tax) / T), pc((contribO + irpef) / T)],
      ] }],
      notes: ["Flat-rate: taxable = turnover × coefficient; INPS is deducted before the substitute tax; actual costs are not deductible. Ordinary: IRPEF brackets on income less INPS; regional and municipal surcharges not included. Access caps (€85k turnover) apply."],
    };
  },
};

export function withholdingInvoice(fee: number, contribRate: number, vatRate: number, wRate: number) {
  const contrib = fee * contribRate, vat = (fee + contrib) * vatRate, total = fee + contrib + vat, withheld = fee * wRate;
  return { contrib, vat, total, withheld, net: total - withheld };
}
export const withholding: CalcTool = {
  id: "withholding", fn: "tax", title: "Withholding tax on an invoice", source: "[Partita IVA] Ritenuta d’acconto · Fattura · Guida alla compilazione",
  summary: "A professional's invoice: pension contribution or INPS surcharge, VAT, withholding and the net the client pays.",
  disclaimer: "tax",
  inputs: [
    { key: "fee", label: "Fee (taxable)", kind: "money", default: 1000 },
    { key: "contrib", label: "Contribution", kind: "select", default: "2", options: [{ value: "0", label: "None" }, { value: "2", label: "Professional fund 2%" }, { value: "4", label: "INPS surcharge 4% / fund 4%" }, { value: "5", label: "Professional fund 5%" }] },
    { key: "vat", label: "VAT", kind: "percent", default: 22 },
    { key: "w", label: "Withholding", kind: "select", default: "20", options: [{ value: "0", label: "None (flat-rate or private client)" }, { value: "20", label: "20% · resident" }, { value: "30", label: "30% · non-resident" }] },
  ],
  run: (v) => {
    const r = withholdingInvoice(num(v, "fee"), Number(str(v, "contrib")) / 100, pct(v, "vat"), Number(str(v, "w")) / 100);
    return {
      kpis: [{ label: "Invoice total", value: eur(r.total, true) }, { label: "Withholding", value: eur(r.withheld, true) }, { label: "Net to pay", value: eur(r.net, true) }],
      tables: [{ title: "Invoice", columns: ["Line", "€"], strong: [3, 5], rows: [["Fee", eur(num(v, "fee"), true)], ["Contribution", eur(r.contrib, true)], ["VAT", eur(r.vat, true)], ["Invoice total", eur(r.total, true)], ["− Withholding (on the fee)", eur(-r.withheld, true)], ["Net to pay", eur(r.net, true)]] }],
      notes: ["The client pays the withholding to the tax office (F24, by the 16th of the next month) and issues the certification (CU)."],
    };
  },
};

export function employeeCost(monthly: number, months: number, contrib: number, overhead: number, days: number, hours: number) {
  const ral = monthly * months, contributions = ral * contrib, tfr = ral / 13.5, company = ral + contributions + tfr;
  const full = company * (1 + overhead), hourly = days * hours ? full / (days * hours) : 0;
  return { ral, contributions, tfr, company, full, hourly };
}
export const employeeCostTool: CalcTool = {
  id: "employee-cost", fn: "hro", title: "Employer cost of an employee", source: "[Partita IVA] Definizione costo del Personale · [HR] Onboarding Costo del personale dipendente",
  summary: "From monthly gross pay to yearly gross (RAL), contributions, severance (TFR), full company cost and cost per hour.",
  disclaimer: "tax",
  inputs: [
    { key: "monthly", label: "Gross pay / month", kind: "money", default: 2000 }, { key: "months", label: "Monthly payments", kind: "select", default: "14", options: [{ value: "13", label: "13" }, { value: "14", label: "14" }] },
    { key: "contrib", label: "Employer contributions (INPS + INAIL)", kind: "percent", default: 31 }, { key: "overhead", label: "Structure overhead", kind: "percent", default: 35 },
    { key: "days", label: "Days worked / year", kind: "int", default: 200 }, { key: "hours", label: "Hours / day", kind: "number", default: 8 },
  ],
  run: (v) => {
    const r = employeeCost(num(v, "monthly"), Number(str(v, "months")), pct(v, "contrib"), pct(v, "overhead"), num(v, "days"), num(v, "hours"));
    return {
      kpis: [{ label: "RAL (gross / year)", value: eur(r.ral) }, { label: "Company cost", value: eur(r.company), sub: `${fx(r.company / r.ral, 2)}× RAL` }, { label: "Cost per hour", value: eur(r.hourly, true), sub: "incl. structure" }],
      tables: [{ title: "Breakdown", columns: ["", "€ / year"], strong: [3, 4], rows: [["A · RAL", eur(r.ral)], ["Contributions", eur(r.contributions)], ["TFR (RAL ÷ 13.5)", eur(r.tfr)], ["B · company cost", eur(r.company)], ["C · with structure", eur(r.full)]] }],
      notes: ["Shortcut from the guide: B ≈ A × 1.4, C ≈ B × 1.33–1.35, D = C ÷ hours worked. TFR is also revalued each year (1.5% + 75% of inflation)."],
    };
  },
};

export function irpefAdvance(due: number) {
  if (due < 51.65) return { first: 0, second: 0, mode: "No advance" };
  if (due < 257.52) return { first: 0, second: due, mode: "Single payment in November" };
  return { first: due * 0.4, second: due * 0.6, mode: "40% in June, 60% in November" };
}
export const irpefAdvanceTool: CalcTool = {
  id: "irpef-advance", fn: "tax", title: "IRPEF advance payments", source: "[Governace] Holding Structure · TAX",
  summary: "Advances due on next year's income tax from this year's balance: 40% in June, 60% in November.",
  disclaimer: "tax",
  inputs: [{ key: "due", label: "Tax due this year (basis)", kind: "money", default: 4000 }, { key: "year", label: "Year", kind: "int", default: 2026 }],
  run: (v) => {
    const r = irpefAdvance(num(v, "due")), y = num(v, "year");
    return { kpis: [{ label: "Rule", value: r.mode }, { label: `First · 30 Jun ${y}`, value: eur(r.first, true) }, { label: `Second · 30 Nov ${y}`, value: eur(r.second, true) }],
      notes: ["Historical method: 100% of the basis. Below €51.65 no advance; below €257.52 one payment in November. The first instalment can be split in monthly payments."] };
  },
};

export const inpsQuarterly: CalcTool = {
  id: "inps-quarterly", fn: "tax", title: "INPS quarterly contributions", source: "[Governace] Holding Structure · INPS",
  summary: "Traders and artisans: fixed quarterly contributions on the minimum income, plus the percentage due above it.",
  disclaimer: "tax",
  inputs: [
    { key: "income", label: "Business income / year", kind: "money", default: 40000 }, { key: "min", label: "Minimum income (minimale)", kind: "money", default: 18415 },
    { key: "rate", label: "Contribution rate", kind: "percent", default: 24.48, hint: "Traders 24.48%, artisans 24% (verify yearly)" }, { key: "year", label: "Year", kind: "int", default: 2026 },
  ],
  run: (v) => {
    const fixedYear = num(v, "min") * pct(v, "rate"), q = fixedYear / 4, excess = Math.max(0, num(v, "income") - num(v, "min")) * pct(v, "rate");
    const y = num(v, "year");
    return { kpis: [{ label: "Fixed / quarter", value: eur(q, true) }, { label: "Above the minimum", value: eur(excess, true), sub: "paid with income tax (balance and advances)" }, { label: "Total / year", value: eur(fixedYear + excess) }],
      tables: [{ title: "Fixed instalments", columns: ["Due", "Amount"], rows: [[`16 May ${y}`, eur(q, true)], [`20 Aug ${y}`, eur(q, true)], [`16 Nov ${y}`, eur(q, true)], [`16 Feb ${y + 1}`, eur(q, true)]] }] };
  },
};

export const landIncome: CalcTool = {
  id: "land-income", fn: "tax", title: "Land income", source: "[TAX] Redditi Domenicali · Calcolo",
  summary: "Cadastral land and agricultural income: tariff × area, revalued for the tax return.",
  disclaimer: "tax",
  inputs: [
    { key: "dom", label: "Land income tariff (€ / ha)", kind: "money", default: 120 }, { key: "agr", label: "Agricultural income tariff (€ / ha)", kind: "money", default: 80 },
    { key: "ha", label: "Area (ha)", kind: "number", default: 2.5 }, { key: "rd", label: "Revaluation · land", kind: "percent", default: 80 }, { key: "ra", label: "Revaluation · agricultural", kind: "percent", default: 70 },
  ],
  run: (v) => {
    const d = num(v, "dom") * num(v, "ha"), a = num(v, "agr") * num(v, "ha");
    return { kpis: [{ label: "Land income (revalued)", value: eur(d * (1 + pct(v, "rd")), true) }, { label: "Agricultural income (revalued)", value: eur(a * (1 + pct(v, "ra")), true) }],
      notes: ["Steps: classify the land, find the cadastral tariff, multiply by the area, revalue. Exemptions apply to direct farmers and agricultural entrepreneurs."] };
  },
};

export const taxTools = [flatVsOrdinary, withholding, employeeCostTool, irpefAdvanceTool, inpsQuarterly, landIncome];
