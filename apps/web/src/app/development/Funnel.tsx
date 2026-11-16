"use client";

import DevCalendar from "@/components/dev/DevCalendar";
import DevWheel, { TrackBoard } from "@/components/dev/DevWheel";
import { Metric, MetricGrid, Section, WithBoard } from "@/components/dev/parts";
import { useNow } from "@/components/hud";
import { fmtSpan, fmtUsd } from "@/lib/dev/format";
import type { DevBoard, DevDay } from "@/lib/dev/types";

// SEC-07.1 Funnel: every work item moving through plan → code → test → review → release → ship → operate, under
// today's agent activity hour by hour and the repository's quarters day by day.

const HOUR_COLOR = { commit: "var(--on-time)", stalled: "var(--critical)", runs: "color-mix(in srgb, var(--live) 60%, transparent)", empty: "var(--inset)" };

function DayClock({ today }: { today: DevDay }) {
  const now = useNow();
  const totals = today.hours.reduce((a, h) => ({ runs: a.runs + h.runs, commits: a.commits + h.commits, stalled: a.stalled + h.stalled }), { runs: 0, commits: 0, stalled: 0 });
  const progress = now ? ((now.getTime() % 86_400_000) / 86_400_000) * 100 : null;
  return (
    <div className="glass p-4">
      <div className="hud-label flex justify-between text-label-3">
        <span>Today · {today.date} UTC</span>
        <span className="num text-label-2">{now ? now.toISOString().slice(11, 19) : "--:--:--"} UTC</span>
      </div>
      <div className="relative mt-3 h-6 bg-inset">
        {progress !== null && <div className="absolute inset-y-0 left-0 bg-white/[0.04]" style={{ width: `${progress}%` }} />}
        <div className="absolute inset-0 grid grid-cols-24 gap-[2px] p-[2px]" style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}>
          {today.hours.map((h) => {
            const kind = h.commits ? "commit" : h.stalled ? "stalled" : h.runs ? "runs" : "empty";
            return <span key={h.hour} title={`${String(h.hour).padStart(2, "0")}:00 UTC · ${h.runs} agent runs · ${h.commits} commits · ${h.stalled} stalled`} style={{ background: HOUR_COLOR[kind], opacity: kind === "empty" ? 0.5 : 1 }} />;
          })}
        </div>
        {progress !== null && <div aria-hidden className="absolute -inset-y-1 w-px bg-live" style={{ left: `${progress}%` }} />}
      </div>
      <div className="mt-1 flex justify-between font-mono text-[9px] text-label-3">{["00:00", "06:00", "12:00", "18:00", "24:00"].map((t) => <span key={t}>{t}</span>)}</div>
      <p className="mt-1 font-mono text-[10px] text-label-3">
        {progress !== null ? `${progress.toFixed(1)}% of the day · ` : ""}{totals.runs} agent runs · {totals.commits} commits · {totals.stalled} stalled
        <span className="ml-3 inline-flex gap-3">
          <span className="inline-flex items-center gap-1"><i className="size-2" style={{ background: HOUR_COLOR.commit }} /> commits</span>
          <span className="inline-flex items-center gap-1"><i className="size-2" style={{ background: HOUR_COLOR.runs }} /> runs only</span>
          <span className="inline-flex items-center gap-1"><i className="size-2" style={{ background: HOUR_COLOR.stalled }} /> a run stalled</span>
        </span>
      </p>
    </div>
  );
}

function FunnelMetrics({ d }: { d: DevBoard }) {
  const s = d.board.summary, c = d.pipeline.counts, f = d.budget.forecast;
  const calendar = f.calendarS === null ? "" : ` · ≈ ${f.calendarS < 86400 ? fmtSpan(f.calendarS) : `${(f.calendarS / 86400).toFixed(1)} days`} at this pace`;
  return (
    <MetricGrid>
      <Metric label="Board perimeter" value={s.perimeter} sub={`${s.toComplete} to complete · ${s.notScheduled} in backlog`} help="Every open item of the PMO board (In progress, Review, Blocked, Next, Backlog): the whole perimeter still to clean up." />
      <Metric label="To complete" value={s.toComplete} tone={s.counts.blocked ? "error" : s.toComplete ? "warning" : "good"} sub={`${s.counts.in_progress} in progress · ${s.counts.review} review · ${s.counts.next} next · ${s.counts.blocked} blocked`} help="Open board items that are scheduled: In progress, Review, Next (agreed order) and Blocked." />
      <Metric label="Not scheduled" value={s.notScheduled} sub="backlog: not in the agreed order yet" help="Backlog items on the board: open, but not planned yet." />
      <Metric label="ETD" value={s.estimateS === null ? "—" : fmtSpan(s.estimateS)} tone={s.unestimated ? "warning" : "neutral"}
        sub={s.estimateS === null ? `not estimated: the board has no Estimate column` : `expected time to develop${calendar}${s.unestimated ? ` · ${s.unestimated} not estimated` : ""}`}
        help="Expected Time to Develop: the sum of the board's Estimate column (45m, 3h, 1.5d) over the open items. Add the column to PMO/pipeline.md to see it; nothing is guessed." />
      <Metric label="EBD" value={fmtUsd(f.expectedUsd)} sub={`expected budget to develop${f.usdPerWorkHour !== null ? ` · ${fmtUsd(f.usdPerWorkHour)} per work hour` : ""}`}
        help={`Expected Budget to Develop: the ETD priced at the window's cost per hour of agent and session work (${d.prices}). An estimate, not a bill.`} />
      <Metric label="In flight" value={c.inFlight} tone={c.inFlight ? "warning" : "good"} sub="items in code, test, review or release" help="Items between Code and Release: In progress or Review on the board, an agent runs on it, or its worktree has changes or unmerged commits." />
      <Metric label="Shipped" value={c.shipped} tone="good" sub={`committed on main in the last ${d.pipeline.shippedSince}`} help="Items with an [AE-###] commit on main in the window: Ship while it waits for the push, Operate once on GitHub." />
      <Metric label="Waiting for push" value={c.waitingPush} tone={c.waitingPush ? "warning" : "good"} sub={`${d.repo.ahead} commits ahead of ${d.repo.upstream ?? "upstream"}`} help="Committed on main but not on GitHub yet. Pushing is the owner's call (CLAUDE.md): CI runs only after the push." />
      <Metric label="Agents running" value={c.agentsRunning} tone={c.agentsRunning ? "warning" : "neutral"} sub={`${d.pipeline.hub.active} of your sessions active`} help="Development agents with a subagent run that has not finished and wrote to its transcript in the last 15 minutes (Claude Code's records under ~/.claude/projects)." />
      <Metric label="Blocked" value={c.blocked} tone={c.blocked ? "error" : "good"} sub="on the board's Blocked table" help="Items the PMO board lists as Blocked." />
    </MetricGrid>
  );
}

export default function Funnel() {
  return (
    <WithBoard>
      {(d, status) => (
        <div className="space-y-8">
          <Section code="07.1" title="Development funnel" eyebrow={status}
            subtitle="Every work item moving through plan → code → test → review → release → ship → operate, with today's agent activity hour by hour and the repository's quarters day by day.">
            <DayClock today={d.today} />
            <DevCalendar calendar={d.calendar} />
            <FunnelMetrics d={d} />
            <DevWheel pipeline={d.pipeline} />
            <TrackBoard pipeline={d.pipeline} />
          </Section>
        </div>
      )}
    </WithBoard>
  );
}
