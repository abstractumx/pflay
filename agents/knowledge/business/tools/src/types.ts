// Business tools: calculators and models imported from the owner's workbooks. A calculator declares its inputs and a
// pure `run` that turns values into KPIs and tables; ToolRunner (components/ops/ToolRunner.tsx) renders any of them.
// Rates and defaults are sample values to verify, never advice.

export type NumKind = "money" | "percent" | "number" | "int";
export interface NumInput { key: string; label: string; kind: NumKind; default: number; step?: number; hint?: string }
export interface SelectInput { key: string; label: string; kind: "select"; default: string; options: { value: string; label: string }[]; hint?: string }
export interface LineColumn { key: string; label: string; kind: "text" | NumKind }
export type Line = Record<string, string | number>;
export interface LinesInput { key: string; label: string; kind: "lines"; columns: LineColumn[]; default: Line[]; hint?: string }
export type Input = NumInput | SelectInput | LinesInput;

export type Values = Record<string, number | string | Line[]>;

export interface Kpi { label: string; value: string; sub?: string; tone?: "good" | "watch" | "bad" }
export interface Table { title: string; columns: string[]; rows: string[][]; strong?: number[] }
export interface Output { kpis?: Kpi[]; tables?: Table[]; notes?: string[] }

export type Disclaimer = "tax" | "legal" | "finance";

interface Base { id: string; fn: string; title: string; summary: string; source: string; disclaimer?: Disclaimer }
export interface CalcTool extends Base { inputs: Input[]; run: (v: Values) => Output }
export interface CustomTool extends Base { custom: true }
export type Tool = CalcTool | CustomTool;

export const isCalc = (t: Tool): t is CalcTool => "run" in t;

// Value readers.
export const num = (v: Values, k: string) => Number(v[k]) || 0;
export const pct = (v: Values, k: string) => (Number(v[k]) || 0) / 100;
export const str = (v: Values, k: string) => String(v[k] ?? "");
export const lines = (v: Values, k: string) => (Array.isArray(v[k]) ? (v[k] as Line[]) : []);
export const ln = (l: Line, k: string) => Number(l[k]) || 0;

// Formatting.
const eur0 = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" });
export const eur = (n: number, cents = false) => (Number.isFinite(n) ? (cents ? eur2 : eur0).format(n) : "—");
export const pc = (n: number, d = 1) => (Number.isFinite(n) ? `${(n * 100).toFixed(d)}%` : "—");
export const fx = (n: number, d = 1) => (Number.isFinite(n) ? n.toLocaleString("en-IE", { maximumFractionDigits: d, minimumFractionDigits: d }) : "—");
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
