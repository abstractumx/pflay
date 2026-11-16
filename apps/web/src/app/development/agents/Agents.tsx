"use client";

import Link from "next/link";
import { Metric, MetricGrid, Muted, Section, Table, TonePill, WithBoard } from "@/components/dev/parts";
import { useNow } from "@/components/hud";
import { agentLabel, fmtAgo } from "@/lib/dev/format";

// SEC-07.3 Agents at work: the git worktrees where agents build items right now, and the team that builds PFLAY.

const STATE_TONE = { WORKING: "warning", READY: "good", IDLE: "neutral" } as const;

export default function Agents() {
  const now = useNow()?.getTime() ?? 0;
  return (
    <WithBoard>
      {(d, status) => {
        const count = (s: string) => d.worktrees.filter((w) => w.state === s).length;
        const teams = [...new Set(d.agents.map((a) => a.teamLabel))];
        return (
          <Section code="07.3" title="Agents at work" eyebrow={status} subtitle="The git worktrees where agents build items right now, and the team of agents that builds and runs PFLAY.">
            <MetricGrid cols={4}>
              <Metric label="Agents" value={d.agents.length} sub={`${teams.map((t) => `${d.agents.filter((a) => a.teamLabel === t).length} ${t.toLowerCase()}`).join(" · ")}`}
                help="Project agents (.claude/agents, roster in agents/roster.json), your user-level agents (~/.claude/agents) and the Claude Code built-ins that ran in the window." />
              <Metric label="Memory on" value={d.agents.filter((a) => a.memory).length} sub={(() => { const n = d.agents.reduce((s, a) => s + a.notes.length, 0); return `${n} note${n === 1 ? "" : "s"} saved`; })()} help="Agents with `memory: project`: they keep notes in .claude/agent-memory/<agent>/ between runs." />
              <Metric label="Items in flight" value={count("WORKING")} tone={count("WORKING") ? "warning" : "good"} sub="worktrees with uncommitted changes" help="Each agent started with worktree isolation works in its own git worktree. WORKING: changes not committed yet." />
              <Metric label="Ready to merge" value={count("READY")} sub="commits main does not have yet" help="Worktrees whose branch has commits that are not on main, compared by patch (a cherry-picked commit counts as merged)." />
            </MetricGrid>
            <p className="hud-label pt-2 text-label-3">Items in flight · worktrees</p>
            {d.worktrees.length ? (
              <Table head={["Worktree", "State", "Item", "Area", "Changed files", "Commits to merge", "Last activity"]}>
                {d.worktrees.map((w) => (
                  <tr key={w.path}>
                    <td title={`${w.path} · ${w.branch}`} className="text-label">{w.name}{w.locked ? " · locked" : ""}</td>
                    <td><TonePill tone={STATE_TONE[w.state]}>{w.state}</TonePill></td>
                    <td>{w.item ?? "—"}</td>
                    <td>{w.areas.join(", ") || "—"}</td>
                    <td className="num">{w.changedFiles}</td>
                    <td className="num">{w.commitsUnmerged}</td>
                    <td title={w.lastActivity ?? ""}>{now ? fmtAgo(w.lastActivity, now) : "—"}</td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Muted>No agent worktrees right now: the agents work in the main checkout ({d.repo.branch}, {d.repo.dirty} uncommitted files).</Muted>
            )}
            <p className="hud-label pt-2 text-label-3">Team · {d.agents.length}</p>
            <Table head={["Agent", "Team", "Role", "Stage", "Edits code", "Model", "Memory", "Notes", `Runs ${d.windowDays}d`, "Last run"]}>
              {d.agents.map((a) => {
                const w = d.work[a.name];
                return (
                  <tr key={a.name}>
                    <td className="whitespace-nowrap"><Link href={`/development/devops#agent=${encodeURIComponent(a.name)}`} className="text-label hover:text-live">{agentLabel(a.name)}</Link></td>
                    <td className="text-label-2">{a.teamLabel}</td>
                    <td className="max-w-[360px] text-label-2" title={a.summary}>{a.title}</td>
                    <td className="text-label-3">{a.stage}</td>
                    <td>{a.editsCode ? "yes" : "no"}</td>
                    <td className="text-label-3">{a.model}</td>
                    <td><TonePill tone={a.memory ? "good" : "neutral"}>{a.memory ?? "off"}</TonePill></td>
                    <td className="num">{a.notes.length}</td>
                    <td className="num">{w?.stats.runs ?? 0}</td>
                    <td className="whitespace-nowrap text-label-3">{now && w?.lastActivity ? fmtAgo(w.lastActivity, now) : "—"}</td>
                  </tr>
                );
              })}
            </Table>
          </Section>
        );
      }}
    </WithBoard>
  );
}
