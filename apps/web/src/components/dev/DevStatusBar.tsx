"use client";

import { fmtCount, fmtPct, fmtSpan, fmtUsd, toneColor } from "@/lib/dev/format";
import { TONE_ICON } from "./parts";
import type { DevBoard, Parcel, Tone } from "@/lib/dev/types";
import { useDevBoard } from "@/lib/dev/useDevBoard";

// The bar on every Development page: the item being built now on its track, then where development stands, from the
// same payload as the pages (one poll for all of them).

const TRACK = ["plan", "code", "test", "review", "release", "ship", "operate"] as const;
const IN_FLIGHT = ["code", "test", "review", "release"];
const newest = (ps: Parcel[]) => [...ps].sort((a, b) => (b.lastActivity ?? "").localeCompare(a.lastActivity ?? ""))[0];

// The item in flight with the newest move, else the newest shipped one, else the first waiting on the board.
function current(d: DevBoard) {
  const parcels = d.pipeline.stages.filter((s) => (TRACK as readonly string[]).includes(s.id)).flatMap((s) => s.parcels);
  const flight = parcels.filter((p) => IN_FLIGHT.includes(p.stage));
  const parcel = newest(flight) ?? newest(parcels.filter((p) => p.stage === "ship" || p.stage === "operate")) ?? parcels[0];
  return { parcel, at: parcel ? TRACK.indexOf(parcel.stage as (typeof TRACK)[number]) : -1, more: Math.max(flight.length - 1, 0) };
}

// Status is never color alone: the tone's icon (check, alert, octagon) leads the value, and `word` names the state
// where it matters ("1 blocked", "high").
function Kpi({ label, value, tone, word, help }: { label: string; value: string; tone?: Tone; word?: string; help: string }) {
  const Icon = tone ? TONE_ICON[tone] : null;
  return (
    <div className="shrink-0" title={help}>
      <dt className="text-label-3">{label}</dt>
      <dd className="num flex items-center gap-1 text-[11px] normal-case tracking-normal text-label">
        {Icon && <Icon size={10} aria-hidden style={{ color: toneColor[tone!] }} />}
        <span style={tone && tone !== "neutral" ? { color: toneColor[tone] } : undefined}>{value}</span>
        {word && <span className="text-[10px]" style={{ color: tone ? toneColor[tone] : undefined }}>{word}</span>}
      </dd>
    </div>
  );
}
const loadWord = (t: Tone | undefined) => (t === "error" ? "critical" : t === "warning" ? "high" : undefined);

export default function DevStatusBar() {
  const { data, error } = useDevBoard();
  if (!data) {
    return <div className="hud-label mb-6 border border-line px-3 py-2 text-label-3">{error ? `Development status unavailable: ${error}` : "Development status loading…"}</div>;
  }
  const { parcel, at, more } = current(data);
  const c = data.pipeline.counts;
  const t = data.devops.totals;
  const s = data.board.summary;
  const host = data.host;
  const load = (p: number | null): Tone | undefined => (p === null ? undefined : p >= 95 ? "error" : p >= 80 ? "warning" : "good");
  return (
    <div aria-label="Development status" className="hud-label sticky top-9 z-20 -mx-4 mb-6 flex flex-col gap-2 border-b border-separator bg-black/90 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 2xl:flex-row 2xl:items-center 2xl:gap-5">
      <div className="flex min-w-0 items-center gap-2" title={parcel ? `${parcel.id} ${parcel.title}: ${parcel.detail}` : ""}>
        <span className="text-label-3">Item</span>
        <strong className="num shrink-0 whitespace-nowrap text-live">{parcel?.id ?? "—"}{more ? ` +${more}` : ""}</strong>
        <span className="min-w-0 max-w-[260px] truncate normal-case tracking-normal text-label-2">{parcel?.title ?? "nothing on the line"}</span>
        <span role="progressbar" aria-label="Item stage" aria-valuemin={0} aria-valuemax={TRACK.length} aria-valuenow={at + 1} className="flex shrink-0 gap-[2px]">
          {TRACK.map((stage, i) => (
            <span key={stage} title={stage} className="h-2 w-3" style={{ background: i < at || (i === at && stage === "operate") ? "var(--on-time)" : i === at ? "var(--watch)" : "var(--separator)" }} />
          ))}
        </span>
        {at >= 0 && <span className="shrink-0 text-label-2">{TRACK[at]} {at + 1}/{TRACK.length}</span>}
      </div>
      <dl className="flex min-w-0 flex-wrap gap-x-4 gap-y-1.5">
        <Kpi label="In flight" value={String(c.inFlight)} tone={c.inFlight ? "warning" : "good"} help="Items in code, test, review or release." />
        <Kpi label="Shipped" value={String(c.shipped)} tone="good" help={`Items committed on main in the last ${data.pipeline.shippedSince}.`} />
        <Kpi label="Push" value={String(c.waitingPush)} tone={c.waitingPush ? "warning" : "good"} help={`Items committed on main that wait for the owner's push to GitHub (${data.repo.ahead} commits ahead of ${data.repo.upstream ?? "upstream"}).`} />
        <Kpi label="Agents on" value={`${t.spawned}/${t.agents}`} tone={t.spawned ? "warning" : undefined} help="Agents with a run working right now, out of every agent." />
        <Kpi label={`Tasks ${data.windowDays}d`} value={`${t.finished} · ${fmtPct(t.successRate)}`} tone={t.successRate === null || t.successRate >= 0.9 ? "good" : "warning"} help="Agent runs finished in the window, and the share of ended runs that finished rather than stalled." />
        <Kpi label="Median task" value={fmtSpan(t.medianS)} help="Elapsed time of a finished agent run, median over the window." />
        <Kpi label={`Agent time`} value={fmtSpan(t.agentTimeS)} help="Elapsed time of every agent run in the window, running and stalled ones included." />
        <Kpi label={`Cost ${data.windowDays}d`} value={fmtUsd(data.budget.totalUsd)} help={`Tokens of every agent run and your own sessions in the window at ${data.prices}: an estimate, not a bill. Itemised in Budget.`} />
        <Kpi label="Code" value={`+${fmtCount(t.linesAdded)}/−${fmtCount(t.linesDeleted)}`} help={`Lines added and deleted by ${t.commits} item commits the agents made in their own runs.`} />
        <Kpi label="Board" value={`${s.counts.done}/${s.total}`} tone={s.counts.blocked ? "error" : undefined} word={s.counts.blocked ? `${s.counts.blocked} blocked` : undefined} help={`Items done on the PMO board, out of all of them; ${s.counts.blocked} blocked.`} />
        <Kpi label="CPU" value={host.cpuPercent === null ? "—" : `${Math.round(host.cpuPercent)}%`} tone={load(host.cpuPercent)} word={loadWord(load(host.cpuPercent))} help={`Host CPU since the previous read, ${host.cpuCount} cores; load ${host.loadAvg.join(" / ")} (1, 5, 15 min).`} />
        <Kpi label="RAM" value={`${Math.round(host.memory.percent)}%`} tone={load(host.memory.percent)} word={loadWord(load(host.memory.percent))} help={`${((host.memory.totalBytes - host.memory.freeBytes) / 2 ** 30).toFixed(1)} of ${(host.memory.totalBytes / 2 ** 30).toFixed(1)} GB in use.`} />
        <Kpi label="API" value={data.backend.ok ? `${data.backend.ms} ms` : "down"} tone={data.backend.ok ? "good" : "error"} help={`PFLAY backend at ${data.backend.url}: ${data.backend.detail}.`} />
      </dl>
    </div>
  );
}
