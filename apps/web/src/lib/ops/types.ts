// Business operating model (SEC-06.8+): the company's repeatable operating processes, designed per function
// (lib/ops/design), one or more in every function × operation cell of the matrix. Every process has the same card:
// a trigger (a cadence and/or events), purpose, inputs, outputs, an owner role, an SLA, a metric, KPIs, controls and
// role-assigned steps. Every run of every process goes round the same wheel (lib/ops/wheel.ts): Plan → Schedule →
// Run → Record → Measure → Review → Archive. The owner's imported know-how is agent knowledge
// (agents/knowledge/business), not part of the app. Spec: §5.17.

export type Cadence = "daily" | "weekly" | "monthly" | "quarterly" | "yearly" | "per-event";

// What a process applies to, given what the company sells (the business model).
export type Scope = "both" | "service" | "product";
export type BusinessModel = "both" | "service" | "product";

// Client-safe definition of a designed process (lib/ops/design/processes.ts). Steps live server-side. `on` = events that
// start a run; `emits` = what every run finished done hands on; `raises` = exceptions a run may raise (picked when it
// closes). A run closed with a deviation raises deviation.logged.
export interface ProcessMeta {
  id: string; code: string; title: string; fn: string; op: string; scope: Scope;
  cadence: Cadence; on?: string[]; emits?: string[]; raises?: string[];
  purpose: string; inputs: string[]; outputs: string[];
  owner: string; sla: string; metric: string; kpis: string[]; controls: string[];
  central?: boolean; rd?: boolean;
}

// A step of a designed process: what is done, who does it, what good looks like, and the PFLAY screen it works in.
// `mode` (ADR 0014) says who does it: the function's agent alone, the agent then one named person approves, the agent
// then two people approve (money and signatures), or a person does it (on site, face to face). When it is not set,
// modeOf() in lib/ops/modes.ts decides from the step's words.
export type StepMode = "agent" | "approve" | "two-person" | "human";
export interface ProcessStep { title: string; role: string; detail?: string; href?: string; mode?: StepMode }
