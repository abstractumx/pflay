import { financeTools } from "@/lib/ops/tools/finance";
import { salesTools } from "@/lib/ops/tools/sales";
import { taxTools } from "@/lib/ops/tools/tax";
import type { CustomTool, Tool } from "@/lib/ops/tools/types";

// Every Business tool. Calculators render through ToolRunner; custom tools have their own component
// (components/ops/tools/*) and get their data from the server page.
const custom: CustomTool[] = [
  { id: "incorporation-kit", fn: "gov", custom: true, title: "Incorporation kit (single-member SRL)", disclaimer: "legal",
    source: "[Governance][Atti] 3of3 Registro Parametri, Opzioni e Clausole · Allegati 0–5",
    summary: "One register of parameters and structural options fills the bylaws, the deed and annexes; checks coherence, estimates costs and tracks the 34 duties." },
  { id: "scorecard-valuation", fn: "fin", custom: true, title: "Scorecard pre-money valuation", disclaimer: "finance",
    source: "[GOVERNANCE] Startup & Business Valuations",
    summary: "Weighted factors (team, market, product, sales, financials, culture, other) against the average startup, with the question bank behind each score." },
  { id: "startup-plan", fn: "str", custom: true, title: "Innovative startup plan", source: "[GOVERNANCE] Startup Plan Template (draft)",
    summary: "Requirements for the innovative-startup register, the day rate behind your prices and five-year expected revenue." },
  { id: "qualification", fn: "mks", custom: true, title: "Lead qualification scorecard", source: "[Sales] 4 Sales Frameworks · BANT, CHAMP, ANUM, FAINT, MEDDIC, SPIN",
    summary: "Score a lead with the framework of your choice; the result tells you to pursue, nurture or drop it." },
  { id: "risk-score", fn: "rsk", custom: true, title: "Risk heat map", source: "[FUNCTIONS] Matrix View · INTERNAL3a RISKMAN",
    summary: "Operational risks scored by frequency × severity on a 5 × 5 grid, with their mitigation." },
  { id: "deductible-expenses", fn: "tax", custom: true, title: "Deductible expenses and VAT", disclaimer: "tax",
    source: "[TAX] Elenco Spese Detraibili e Deducibili Srl · Deduzioni e Detrazioni",
    summary: "Per expense category: the deductible share, the VAT you can recover and the real net cost." },
];

export const tools: Tool[] = [...financeTools, ...taxTools, ...salesTools, ...custom];
export const toolOf = (id: string) => tools.find((t) => t.id === id);
export const toolsOf = (fn: string) => tools.filter((t) => t.fn === fn);
export { isCalc } from "@/lib/ops/tools/types";
