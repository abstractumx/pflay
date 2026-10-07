import "server-only";
import type { ProcessStep } from "@/lib/ops/types";
import { functions } from "@/lib/matrix";
import { designedProcesses } from "@/lib/ops/design/processes";
import { processSteps } from "@/lib/ops/design/steps";

// Server-side access to the designed processes and their steps. Pages pass only the slices they need to client
// components. The owner's imported know-how is agent knowledge (agents/knowledge/business), not part of the app.

export const processById = (id: string) => designedProcesses.find((p) => p.id === id);
export const stepsOf = (id: string): ProcessStep[] => (processSteps as Record<string, ProcessStep[]>)[id] ?? [];
export const stepCounts = (): Record<string, number> => Object.fromEntries(designedProcesses.map((p) => [p.id, stepsOf(p.id).length]));

export interface StepLink { href: string; label: string }

// The Aether screen a step works in, if any.
export function stepLink(s: ProcessStep): StepLink | null {
  if (!s.href) return null;
  const proc = s.href.match(/^\/business\/processes\/([\w-]+)/);
  if (proc) { const p = processById(proc[1]); return { href: s.href, label: p ? `${p.code} ${p.title}` : "Process" }; }
  const names: Record<string, string> = {
    "/trips": "Command Center", "/trips/cost": "Trip cost", "/trips/archive": "Trip archive", "/trips/emergency": "Emergency line",
    "/trips/incidents": "Incident log", "/trips/journey": "Journey timeline", "/insights/atlas": "Travel Atlas", "/explore": "Explore", "/business/plan": "Quarter planner", "/business/budget": "Budget",
    "/business/contracts": "Contracts", "/business/assets": "Assets", "/business/matrix": "Operating matrix", "/business/operations": "Operations journal",
    "/business/branches": "Branches", "/business/functions": "Functions", "/business/team": "Team", "/business/journey": "Business journey",
  };
  return { href: s.href, label: names[s.href] ?? s.href };
}

export function functionCounts() {
  return functions.map((f) => ({ ...f, processes: designedProcesses.filter((p) => p.fn === f.id).length }));
}
