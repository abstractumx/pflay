"use client";

import { Metric, MetricGrid, Muted, RichText, Section, Table, TonePill, WithBoard } from "@/components/dev/parts";
import { useNow } from "@/components/hud";
import { fmtAgo, fmtSpan } from "@/lib/dev/format";
import type { BoardSync, BoardTable, DevBoard } from "@/lib/dev/types";

// SEC-07.4 Project board: PMO/pipeline.md read live — the summary against the rows, every table, and how far the
// board and the status log lag the commits on the branch.

const DAY = 86_400_000;

function SyncLine({ sync, now }: { sync: BoardSync; now: number }) {
  if (sync.error) return <Muted>Board vs git: {sync.error}.</Muted>;
  const lag = sync.unrecorded.length + sync.noLogEntry.length;
  return (
    <div className="glass space-y-1.5 p-3 font-mono text-[11px] text-label-2">
      <p className="flex flex-wrap items-center gap-2">
        <TonePill tone={lag ? "warning" : "good"}>{lag ? `${lag} commit item${lag > 1 ? "s" : ""} not recorded` : "in line with git"}</TonePill>
        <span>branch item {sync.headItem ?? "—"} ({sync.headSha ?? "—"}) · board last committed in {sync.boardSha ?? "—"} ({now ? fmtAgo(sync.boardAt, now) : "—"})</span>
        {sync.boardDirty && <TonePill tone="warning">board being edited</TonePill>}
        {sync.logDirty && <TonePill tone="warning">status log being edited</TonePill>}
      </p>
      {sync.unrecorded.length > 0 && <p>Committed but not on the board: {sync.unrecorded.join(", ")} — pflay-pmo records them.</p>}
      {sync.noLogEntry.length > 0 && <p>Committed without a status-log entry: {sync.noLogEntry.join(", ")}.</p>}
      {sync.untagged.length > 0 && (
        <p>
          <TonePill tone="warning">{sync.untagged.length} untagged</TonePill>{" "}
          Commits since the PMO started with no item id: {sync.untagged.map((c) => `${c.sha} "${c.subject}"`).join(", ")}. Every implementation commits as <code className="text-live">[AE-###] …</code>.
        </p>
      )}
    </div>
  );
}

function BoardTableView({ t }: { t: BoardTable }) {
  if (!t.rows.length) return <Muted>{t.title}: none.</Muted>;
  return (
    <Table head={t.columns}>
      {t.rows.map((r, i) => (
        <tr key={`${t.key}-${i}`}>
          {r.cells.map((c, j) => (
            <td key={j} className={j === 0 ? "whitespace-nowrap" : j === 1 ? "min-w-[260px] max-w-[520px] text-label" : "text-label-2"}>
              {j === 0 ? <TonePill tone={r.state}>{c}</TonePill> : <RichText text={c} />}
            </td>
          ))}
        </tr>
      ))}
    </Table>
  );
}

function Summary({ d, now }: { d: DevBoard; now: number }) {
  const s = d.board.summary;
  const age = s.asOf && now ? Math.floor((now - Date.parse(`${s.asOf}T00:00:00Z`)) / DAY) : null;
  return (
    <MetricGrid cols={5}>
      <Metric label="As of" value={s.asOf ?? "—"} tone={age !== null && age > 14 ? "warning" : "neutral"} sub={`${age === null ? "" : `${age} days old · `}last reviewed ${s.lastReviewed ?? "—"}`} help="The date on the board's Summary line. The pflay-pmo-update skill moves it with every implementation." />
      <Metric label="Board" value={`${s.counts.done}/${s.total} done`} tone={s.counts.done === s.total ? "good" : "neutral"} sub={`${s.perimeter} open`} help="Items done, out of every item on the board." />
      <Metric label="To complete" value={s.toComplete} tone={s.toComplete ? "warning" : "good"} sub={`${s.counts.in_progress} in progress · ${s.counts.review} review · ${s.counts.next} next`} help="In progress, Review, Next (agreed order) and Blocked." />
      <Metric label="Blocked" value={s.counts.blocked} tone={s.counts.blocked ? "error" : "good"} sub={`${s.counts.backlog} in backlog`} help="Items on the Blocked table; the Backlog is open but not scheduled." />
      <Metric label="Time to finish" value={s.estimateS === null ? "—" : fmtSpan(s.estimateS)} tone={s.unestimated ? "warning" : "neutral"} sub={s.estimateS === null ? "no Estimate column on the board" : `${s.unestimated} items not estimated`} help="Sum of the board's Estimate column over the open items, when the board has one. Nothing is guessed." />
    </MetricGrid>
  );
}

export default function Board() {
  const now = useNow()?.getTime() ?? 0;
  return (
    <WithBoard>
      {(d) => (
        <Section code="07.4" title="Project board" eyebrow={`${d.board.source} · kept by ${d.board.owner}`}
          subtitle="The delivery board read live: items moving Backlog → Next → In progress → Review → Done (or Blocked), checked against the commits on the branch and the status log.">
          <SyncLine sync={d.sync} now={now} />
          {d.board.error ? <Muted>{d.board.error}</Muted> : <Summary d={d} now={now} />}
          {d.board.summary.mismatch.length > 0 && <p className="font-mono text-[11px] text-watch">The Summary line disagrees with the rows: {d.board.summary.mismatch.join(" · ")}.</p>}
          {d.board.missing.length > 0 && <p className="font-mono text-[11px] text-watch">Not found on the board: {d.board.missing.join(", ")} — a heading the page reads was renamed.</p>}
          {d.board.tables.filter((t) => t.key !== "done").map((t) => (
            <div key={t.key} className="space-y-1.5">
              <p className="hud-label text-label-3">{t.title} · {t.rows.length}</p>
              <BoardTableView t={t} />
            </div>
          ))}
          {d.board.tables.filter((t) => t.key === "done").map((t) => (
            <details key={t.key} open className="space-y-1.5">
              <summary className="hud-label cursor-pointer text-label-3">Done · {t.rows.length} (newest last, as the board keeps them)</summary>
              <BoardTableView t={t} />
            </details>
          ))}
        </Section>
      )}
    </WithBoard>
  );
}
