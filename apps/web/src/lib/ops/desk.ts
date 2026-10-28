import "server-only";
import { designedProcesses } from "@/lib/ops/design/processes";
import { stepsOf } from "@/lib/ops/catalog";
import { modeOf } from "@/lib/ops/modes";
import type { StepMode } from "@/lib/ops/types";

// What the desk needs from the steps (ADR 0014), and nothing more: the steps a person does or approves, per process
// (about one in five), and how many steps each process leaves to its agent. Server only; the client gets this slice.
export interface PeopleStep { i: number; title: string; role: string; mode: Exclude<StepMode, "agent"> }
export interface DeskSteps { people: Record<string, PeopleStep[]>; agentSteps: Record<string, number>; total: Record<string, number> }

export function deskSteps(): DeskSteps {
  const people: Record<string, PeopleStep[]> = {}, agentSteps: Record<string, number> = {}, total: Record<string, number> = {};
  for (const p of designedProcesses) {
    const steps = stepsOf(p.id);
    total[p.id] = steps.length;
    agentSteps[p.id] = steps.filter((s) => modeOf(s) === "agent").length;
    people[p.id] = steps.flatMap((s, i) => { const mode = modeOf(s); return mode === "agent" ? [] : [{ i, title: s.title, role: s.role, mode }]; });
  }
  return { people, agentSteps, total };
}
