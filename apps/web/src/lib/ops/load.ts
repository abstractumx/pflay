import "server-only";
import { companyBranches, seedLog } from "@/lib/business";
import { HQ, opsView, processes, seedArchives, seedRuns, stateAt } from "@/lib/matrix";
import { stepsOf } from "@/lib/ops/catalog";
import { approversFor, modeOf, personFor } from "@/lib/ops/modes";

// Who carries what once agents do the work (ADR 0014): for every person, the approvals and human steps a month brings
// them, from each step's mode, each process's cadence and its state at each branch (sample seed). A per-event process is
// counted twice a month. Server only: it reads the steps.
const perMonth = { daily: 22, weekly: 4.3, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12, "per-event": 2 } as const;

export interface PersonLoad { name: string; approve: number; twoPerson: number; human: number }
export interface Load { people: PersonLoad[]; agentSteps: number; steps: number; runs: number }

export function approvalLoad(): Load {
  const view = opsView([...seedLog(), ...seedRuns(), ...seedArchives()].sort((a, b) => a.date.localeCompare(b.date)));
  const byPerson = new Map<string, PersonLoad>();
  const add = (name: string, k: keyof Omit<PersonLoad, "name">, n: number) => {
    const x = byPerson.get(name) ?? { name, approve: 0, twoPerson: 0, human: 0 };
    x[k] += n; byPerson.set(name, x);
  };
  let agentSteps = 0, steps = 0, runs = 0;
  for (const b of companyBranches) {
    for (const p of processes) {
      const s = stateAt(b.id, p.id, view);
      if (s === "N/A" || s === "Gap" || (s === "HQ" && p.central)) continue;
      // A non-central process HQ runs for a branch is HQ's work; a central one is counted once, at HQ.
      const where = s === "HQ" ? HQ : b.id;
      const n = perMonth[p.cadence];
      runs += n;
      for (const st of stepsOf(p.id)) {
        steps += n;
        const mode = modeOf(st);
        if (mode === "agent") agentSteps += n;
        else if (mode === "human") add(personFor(st.role, p.central ? HQ : where, p, view), "human", n);
        else approversFor(st, p, where, view).forEach((a) => add(a, mode === "two-person" ? "twoPerson" : "approve", n));
      }
    }
  }
  const round = (x: number) => Math.round(x * 10) / 10;
  return {
    people: [...byPerson.values()].map((x) => ({ ...x, approve: round(x.approve), twoPerson: round(x.twoPerson), human: round(x.human) }))
      .sort((a, b) => b.approve + b.twoPerson - (a.approve + a.twoPerson)),
    agentSteps: Math.round(agentSteps), steps: Math.round(steps), runs: Math.round(runs),
  };
}
