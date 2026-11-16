"use client";

import { Metric, MetricGrid, Section, Table, TonePill, WithBoard } from "@/components/dev/parts";
import { fmtCount, fmtSpan, fmtUsd } from "@/lib/dev/format";
import type { BudgetRow, BudgetStatus, Tone } from "@/lib/dev/types";

// SEC-07.7 Budget: what each work item cost to build over the window — its commits on main, the time agents and
// your sessions worked on it, and their tokens at Claude API list prices. The total is the status bar's Cost.

const ROWS_SHOWN = 15;
const STATUS: Record<BudgetStatus, [Tone, string]> = { live: ["good", "pushed"], awaiting_push: ["warning", "awaiting push"], in_progress: ["neutral", "in progress"] };

function Row({ r }: { r: BudgetRow }) {
  const [tone, label] = STATUS[r.status];
  return (
    <tr title={r.announcement ?? undefined}>
      <td className="whitespace-nowrap text-label">{r.id}</td>
      <td className="max-w-[380px] text-label-2">{r.description || r.title || "—"}</td>
      <td><TonePill tone={tone}>{label}</TonePill></td>
      <td className="num">{r.commits || "—"}</td>
      <td className="num">{r.linesAdded || r.linesDeleted ? `+${fmtCount(r.linesAdded)}/−${fmtCount(r.linesDeleted)}` : "—"}</td>
      <td className="num">{r.runs || "—"}</td>
      <td className="num">{r.sessions || "—"}</td>
      <td className="num">{r.workS ? fmtSpan(r.workS) : "—"}</td>
      <td className="num text-label">{fmtUsd(r.costUsd)}</td>
    </tr>
  );
}

const HEAD = ["Item", "What was done", "Status", "Commits", "Lines", "Agent runs", "Sessions", "Working time", "Cost"];

export default function Budget() {
  return (
    <WithBoard>
      {(d) => {
        const b = d.budget, f = b.forecast;
        const older = b.rows.slice(ROWS_SHOWN);
        return (
          <Section code="07.7" title="Budget development" eyebrow={`${b.windowDays} days · ${d.prices}`}
            subtitle="What each item cost to build: its commits on main, the time agents and your sessions worked on it and their tokens at Claude API list prices. An estimate, not a bill.">
            <MetricGrid cols={5}>
              <Metric label={`Cost ${b.windowDays}d`} value={fmtUsd(b.totalUsd)} sub={`runs ${fmtUsd(b.runsUsd)} + sessions ${fmtUsd(b.sessionsUsd)}`} help="Every agent run and every segment of your own sessions in the window, priced per API response at list prices." />
              <Metric label="Per work hour" value={fmtUsd(f.usdPerWorkHour)} sub="over the work that has a price" help="The window's cost over the hours of priced agent and session work (pauses over 10 minutes are not work)." />
              <Metric label="Work per day" value={fmtSpan(f.workSPerDay)} sub="agents side by side included" help="Agent run time plus session working time, divided by the window's days." />
              <Metric label="EBD" value={fmtUsd(f.expectedUsd)} tone="neutral" sub={f.estimateS === null ? "needs an Estimate column on the board" : `for ${fmtSpan(f.estimateS)} of open work`} help="Expected Budget to Develop: the board's estimated open work priced at the cost per work hour." />
              <Metric label="Not tied to an item" value={fmtUsd(b.unattributed.costUsd)} tone={b.unattributed.costUsd > b.totalUsd / 2 ? "warning" : "neutral"} sub={`${b.unattributed.runs} runs · ${b.unattributed.sessions} sessions · ${fmtSpan(b.unattributed.workS)}`}
                help="Work with no AE-### in its task and no item commit closing it. Name the item in an agent's task (e.g. 'Review AE-027 …') and commit as [AE-###] to tie it." />
            </MetricGrid>
            <Table head={HEAD}>
              {b.rows.slice(0, ROWS_SHOWN).map((r) => <Row key={r.id} r={r} />)}
              <tr className="bg-white/[0.015]">
                <td colSpan={5} className="text-label-3">Not tied to an item · {b.unattributed.runs} runs · {b.unattributed.sessions} sessions</td>
                <td className="num">{b.unattributed.runs || "—"}</td>
                <td className="num">{b.unattributed.sessions || "—"}</td>
                <td className="num">{fmtSpan(b.unattributed.workS)}</td>
                <td className="num">{fmtUsd(b.unattributed.costUsd)}</td>
              </tr>
              <tr className="bg-white/[0.03]">
                <td colSpan={5} className="hud-label text-label">Total · {b.windowDays} days · {b.rows.length} items</td>
                <td colSpan={3} className="text-label-2">agent runs {fmtUsd(b.runsUsd)} + sessions {fmtUsd(b.sessionsUsd)}</td>
                <td className="num text-live">{fmtUsd(b.totalUsd)}</td>
              </tr>
            </Table>
            {older.length > 0 && (
              <details className="font-mono text-[11px] text-label-2">
                <summary className="cursor-pointer py-1">Older items ({older.length})</summary>
                <Table head={HEAD}>{older.map((r) => <Row key={r.id} r={r} />)}</Table>
              </details>
            )}
          </Section>
        );
      }}
    </WithBoard>
  );
}
