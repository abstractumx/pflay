"use client";

import { Metric, MetricGrid, Muted, Section, Table, WithBoard } from "@/components/dev/parts";
import { useNow } from "@/components/hud";
import { agentLabel, fmtAgo } from "@/lib/dev/format";

// SEC-07.6 Agent memory: the notes each agent saved to remember between runs (.claude/agent-memory/<agent>/), so it
// does not relearn the same lessons. How to work only: never personal data or company records (agents/CHARTER.md).

export default function Memory() {
  const now = useNow()?.getTime() ?? 0;
  return (
    <WithBoard>
      {(d) => {
        const notes = d.agents.flatMap((a) => a.notes.map((n) => ({ agent: a.name, updatedAt: a.memoryUpdatedAt, ...n })));
        const waiting = d.agents.filter((a) => a.memory && !a.notes.length);
        const newest = d.agents.filter((a) => a.notes.length).map((a) => a.memoryUpdatedAt).filter((v): v is string => !!v).sort().pop() ?? null;
        return (
          <Section code="07.6" title="Agent memory" eyebrow={d.memoryRoot} subtitle="Notes each agent saved to remember between runs, so it does not relearn the same lessons. Claude Code loads an agent's MEMORY.md index at the start of every run.">
            <MetricGrid cols={4}>
              <Metric label="Notes" value={notes.length} tone={notes.length ? "good" : "neutral"} sub={(() => { const n = new Set(notes.map((x) => x.agent)).size; return n === 1 ? "1 agent has saved one" : `${n} agents have saved one`; })()} />
              <Metric label="Memory on" value={d.agents.filter((a) => a.memory).length} sub={`of ${d.agents.length} agents`} help="Agents whose definition sets `memory: project` (agents/check.mjs checks every project agent has it)." />
              <Metric label="Waiting" value={waiting.length} sub="memory on, nothing saved yet" />
              <Metric label="Last note" value={now && newest ? fmtAgo(newest, now) : "—"} sub={newest ? newest.slice(0, 10) : "no note yet"} />
            </MetricGrid>
            {notes.length ? (
              <Table head={["Agent", "Note", "What it holds", "File"]}>
                {notes.map((n) => (
                  <tr key={`${n.agent}-${n.file}`}>
                    <td className="whitespace-nowrap text-label">{agentLabel(n.agent)}</td>
                    <td className="text-label">{n.title}</td>
                    <td className="max-w-[420px] text-label-2">{n.hook || "—"}</td>
                    <td><code className="text-label-3">{d.memoryRoot}/{n.agent}/{n.file}</code></td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Muted>No agent has saved a memory note yet.</Muted>
            )}
            {waiting.length > 0 && <Muted>Memory on, nothing saved yet: {waiting.map((a) => agentLabel(a.name)).join(", ")}.</Muted>}
          </Section>
        );
      }}
    </WithBoard>
  );
}
