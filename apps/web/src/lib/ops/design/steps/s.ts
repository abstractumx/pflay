import type { ProcessStep, StepMode } from "@/lib/ops/types";

// Step builder: s("Title", "Role", "What good looks like", "href:/business/plan mode:approve").
// href = the PFLAY screen the step works in (optional); mode = who does it when the rule in lib/ops/modes.ts gets it
// wrong (optional: agent | approve | two-person | human).
export function s(title: string, role: string, detail = "", ref = ""): ProcessStep {
  const href = ref.match(/href:(\S+)/)?.[1];
  const mode = ref.match(/mode:(agent|approve|two-person|human)/)?.[1] as StepMode | undefined;
  return { title, role, ...(detail ? { detail } : {}), ...(href ? { href } : {}), ...(mode ? { mode } : {}) };
}
