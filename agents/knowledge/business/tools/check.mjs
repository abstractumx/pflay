// Golden checks for the Business tools: worked examples from the owner's guides and workbooks.
// Run: node agents/knowledge/business/tools/check.mjs (uses jiti from apps/web to load TypeScript; the old app alias
// `@/lib/ops/tools` maps to ./src).
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const { createJiti } = createRequire(path.join(here, "../../../../apps/web/package.json"))("jiti");
const jiti = createJiti(import.meta.url, { alias: { "@/lib/ops/tools": path.join(here, "src") } });
const fin = await jiti.import(path.join(here, "src/finance.ts"));
const tax = await jiti.import(path.join(here, "src/tax.ts"));
const sales = await jiti.import(path.join(here, "src/sales.ts"));

let failed = 0;
const near = (a, b, tol = 0.005) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const check = (name, got, want, tol) => {
  const ok = near(got, want, tol);
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${got}${ok ? "" : ` (want ${want})`}`);
};

// Equity Splitting guide: 250K invested at 1.5M pre-money → 14.3%.
check("seed stake 250k / (1.5M + 250k)", fin.dilution([{ name: "F", share: 1 }], [{ name: "Seed", inv: 250000, pre: 1500000 }])[0].stake, 0.142857, 0.001);
// Fattura guide: €1,000 fee, 2% fund, VAT 22% on 1,020 = 224.40, withholding 20% = 200 → net 1,044.40.
const w = tax.withholdingInvoice(1000, 0.02, 0.22, 0.2);
check("invoice VAT", w.vat, 224.4); check("invoice withholding", w.withheld, 200); check("invoice net to pay", w.net, 1044.4);
// Creazione Srl guide: tax on €30k profit = €7,720 ordinary (brackets of the time) vs €1,500 flat-rate at 5%.
check("IRPEF on 30k (old brackets)", tax.progressive(30000, [{ upTo: 15000, rate: 0.23 }, { upTo: 28000, rate: 0.27 }, { upTo: 55000, rate: 0.38 }, { upTo: 75000, rate: 0.41 }, { upTo: Infinity, rate: 0.43 }]), 7720);
check("flat-rate 5% on 30k", tax.flatRate(30000, 1, 0, 0.05).tax, 1500);
// Runway management: runway = cash ÷ net burn.
check("runway months", fin.runwayMonths(250000, 20000, 35000).months, 16.6667);
// DCF notebook: NPV at the IRR is zero.
check("NPV of [-100, 110] at 10%", fin.npv(0.1, [-100, 110]), 0, 0.0001);
check("IRR of [-100, 110]", fin.irr([-100, 110]), 0.1, 0.001);
// Costo del personale: RAL = gross × 14, TFR = RAL ÷ 13.5.
const e = tax.employeeCost(2000, 14, 0.31, 0.35, 200, 8);
check("RAL", e.ral, 28000); check("TFR", e.tfr, 2074.07);
// IRPEF advances: 40 / 60 split above €257.52.
check("first advance on 4,000", tax.irpefAdvance(4000).first, 1600); check("single advance on 200", tax.irpefAdvance(200).second, 200);
// Software and IT Valuation: intermediate COCOMO, organic, 20 KLOC, nominal drivers.
check("COCOMO effort", sales.cocomoEstimate(20, "organic", 1).effort, 3.2 * 20 ** 1.05);
// Pricing per Service: minimum rate = cost base ÷ billable hours.
const pr = fin.pricingService.run({ target: 100000, days: 125, hours: 8, markup: 33, vat: 22, proposal: 120, lines: [{ block: "M2", label: "x", annual: 52500, ded: 0, vat: 0, rec: 0 }] });
check("pricing min rate / hour", Number(pr.kpis[1].value.replace(/[^\d.]/g, "")), 152.5);

console.log(failed ? `\n${failed} check(s) failed` : "\nAll tool checks pass");
process.exit(failed ? 1 : 0);
