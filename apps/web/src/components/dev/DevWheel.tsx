"use client";

import Link from "next/link";
import { useNow } from "@/components/hud";
import { agentLabel, fmtAgo, fmtElapsed, fmtSpan, fmtWhen } from "@/lib/dev/format";
import type { DevEvent, FunnelStage, Parcel, Pipeline, WheelAgent } from "@/lib/dev/types";
import { Table, TonePill } from "./parts";

// The Development Funnel as a wheel: the dev loop on top (Plan → Code → Test → Review, left to right), the ops loop
// below (Release → Ship → Operate → Monitor, right to left), Coach on the way back to Plan. Your sessions and the
// line's timing sit inside the ring. Each phase shows its median time; each item when it entered its phase (UTC) and
// how long it has been there, live while it is still in it; hover an item for every phase it went through. An agent
// opens its card in DevOps players.

const DEV_LOOP = ["plan", "code", "test", "review"];
const OPS_LOOP = ["release", "ship", "operate", "monitor"];
const TIMED = ["code", "test", "review", "release", "ship"];
const NO_ITEMS = ["monitor", "coach"];
const SHOWN = 6;

// `now` is 0 until the client clock starts (server render and first frame): no clock is shown then.
const since = (iso: string | null, now: number) => (iso && now ? Math.max(0, (now - Date.parse(iso)) / 1000) : null);
const tone = (s: FunnelStage) => (s.agents.some((a) => a.state === "RUNNING") ? "running" : s.parcels.length ? "items" : "");
const phaseLines = (p: Parcel, now: number) =>
  p.phases.map((f) => `${f.stage.toUpperCase().padEnd(8)}${fmtWhen(f.start, now)} → ${f.end ? fmtWhen(f.end, now) : "now"} · ${fmtSpan(f.end ? (Date.parse(f.end) - Date.parse(f.start)) / 1000 : since(f.start, now))}`);

function AgentChip({ a, now }: { a: WheelAgent; now: number }) {
  const running = a.state === "RUNNING";
  const color = running ? "var(--watch)" : a.stalled ? "var(--critical)" : "var(--label-3)";
  return (
    <Link href={`/development/devops#agent=${encodeURIComponent(a.name)}`} title={`${agentLabel(a.name)} · ${a.team} · ${running ? a.task : a.stalled ? "its last run stopped before finishing" : "ready"}`}
      className="inline-flex items-center gap-1.5 border border-line px-1.5 py-0.5 font-mono text-[10px] text-label-2 hover:border-live hover:text-label">
      <i aria-hidden className={`size-1.5 ${running ? "motion-safe:animate-pulse" : ""}`} style={{ background: color }} />
      {agentLabel(a.name)}
      {/* The state in words, never the lamp's color alone; an idle (ready) agent shows its name only. */}
      {running && <time className="num text-watch">running{since(a.since, now) !== null ? ` ${fmtElapsed(since(a.since, now)!)}` : ""}</time>}
      {!running && a.stalled && <span className="text-critical">stalled</span>}
      {!running && !a.stalled && <span className="sr-only">idle</span>}
    </Link>
  );
}

function PhaseCard({ s, step, now }: { s: FunnelStage; step: number; now: number }) {
  const agents = [...s.agents].sort((a, b) => Number(b.state === "RUNNING") - Number(a.state === "RUNNING"));
  const shown = s.parcels.slice(0, SHOWN);
  const t = tone(s);
  return (
    <section className={`glass flex min-w-0 flex-col gap-2 p-3 ${t === "items" ? "live" : ""}`} style={t === "running" ? ({ "--b": "var(--watch)", borderColor: "color-mix(in srgb, var(--watch) 40%, transparent)" } as React.CSSProperties) : undefined}>
      <header className="flex items-center gap-2">
        <span className="num text-[10px] text-label-3">{String(step).padStart(2, "0")}</span>
        <strong className="font-display text-sm font-semibold uppercase tracking-[0.16em]">{s.label}</strong>
        {!NO_ITEMS.includes(s.id) && <span title="Items in this phase" className="num border border-line px-1 text-[10px] text-label-2">{s.parcels.length}</span>}
        {TIMED.includes(s.id) && <span title={`Median time in ${s.label} over the ${s.timed} items that left it`} className="num ml-auto text-[10px] text-label-3">med {fmtSpan(s.medianS)}</span>}
      </header>
      {agents.length > 0 && <div className="flex flex-wrap gap-1">{agents.map((a) => <AgentChip key={a.name} a={a} now={now} />)}</div>}
      {shown.length > 0 ? (
        <ol className="space-y-1">
          {shown.map((p) => {
            const el = since(p.enteredAt, now);
            return (
              <li key={p.id} title={[`${p.id} · ${p.title}`, ...phaseLines(p, now), p.detail].join("\n")}
                className="grid grid-cols-[auto_1fr_auto] items-baseline gap-x-2 border-l-2 pl-2 font-mono text-[10px]" style={{ borderColor: p.blocked ? "var(--critical)" : p.agents.length ? "var(--watch)" : "var(--line)" }}>
                <b className="text-label">{p.id}</b>
                <span className="truncate text-label-2">{p.title}</span>
                <span className="num text-right text-label-3">{el !== null ? fmtElapsed(el) : p.enteredAt ? "—" : p.blocked ? "blocked" : "next up"}</span>
              </li>
            );
          })}
          {s.parcels.length > SHOWN && <li className="font-mono text-[10px] text-label-3">+{s.parcels.length - SHOWN} more</li>}
        </ol>
      ) : s.id === "coach" ? (
        <small className="font-mono text-[10px] text-label-3" title="The newest note an agent saved to its memory (.claude/agent-memory): the lessons carried to the next cycle">{s.lastRoundAt ? `last memory note ${fmtWhen(s.lastRoundAt, now)} UTC` : "no memory note yet"}</small>
      ) : NO_ITEMS.includes(s.id) ? (
        agents.length ? null : <small className="font-mono text-[10px] text-label-3">no helper ran in the window</small>
      ) : (
        <small className="font-mono text-[10px] text-label-3">no items</small>
      )}
    </section>
  );
}

function Hub({ p, now }: { p: Pipeline; now: number }) {
  const timed = p.stages.filter((s) => TIMED.includes(s.id));
  const total = timed.reduce((a, s) => a + (s.medianS ?? 0), 0);
  return (
    <div className="grid gap-4 p-4 md:grid-cols-[1fr_1fr_1.6fr]">
      <div className="space-y-1">
        <p className="hud-label text-label-3">Main session · You</p>
        <p className="flex items-center gap-2 font-mono text-xs">
          <i aria-hidden className={`size-2 ${p.hub.active ? "motion-safe:animate-pulse" : ""}`} style={{ background: p.hub.active ? "var(--watch)" : "var(--label-3)" }} />
          {p.hub.active ? `${p.hub.active} session${p.hub.active > 1 ? "s" : ""} active` : "standby"}
        </p>
        <p className="font-mono text-[10px] text-label-3">{p.hub.sessions} sessions in the window · last {fmtAgo(p.hub.lastAt, now)}{p.hub.model ? ` · ${p.hub.model.replace(/^claude-/, "")}` : ""}</p>
      </div>
      <div className="space-y-1">
        <p className="hud-label text-label-3">Lead time</p>
        <p className="num text-2xl text-live">{fmtSpan(p.leadTime.medianS)}</p>
        <p className="font-mono text-[10px] text-label-3">median first work → commit · {p.leadTime.items} items in the last {p.shippedSince}</p>
      </div>
      <div className="space-y-1.5">
        <p className="hud-label text-label-3">Median time per phase</p>
        <div className="flex h-6 gap-[2px]">
          {timed.map((s) => (
            <span key={s.id} title={`${s.label}: median ${fmtSpan(s.medianS)} over ${s.timed} items`} className="flex min-w-0 items-center justify-center overflow-hidden border border-line px-1 font-mono text-[9px] text-label-2"
              style={{ flexGrow: total ? Math.max(0.15, (s.medianS ?? 0) / total) : 1, background: s.medianS ? "color-mix(in srgb, var(--live) 12%, transparent)" : "transparent" }}>
              <span className="truncate">{s.label} <b className="text-label">{fmtSpan(s.medianS)}</b></span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function DevWheel({ pipeline }: { pipeline: Pipeline }) {
  const now = useNow()?.getTime() ?? 0;
  const byId = new Map(pipeline.stages.map((s, i) => [s.id, { s, step: i + 1 }]));
  const card = (id: string) => {
    const x = byId.get(id as FunnelStage["id"]);
    return x ? <PhaseCard key={id} s={x.s} step={x.step} now={now} /> : null;
  };
  return (
    <div role="group" aria-label="Development Funnel: the CI/CD loop with every item's phase timings" className="space-y-2">
      <p className="hud-label text-label-3">Dev loop → </p>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{DEV_LOOP.map(card)}</div>
      <div className="glass relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px overflow-hidden">
          {[0, 1, 2].map((i) => <i key={i} className="devflow-dot absolute top-0 h-px w-16 bg-gradient-to-r from-transparent via-live to-transparent" style={{ animationDelay: `${i * -2}s` }} />)}
        </div>
        <Hub p={pipeline} now={now} />
      </div>
      <p className="hud-label text-right text-label-3"> ← Ops loop</p>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{[...OPS_LOOP].reverse().map(card)}</div>
      <div className="grid gap-2 xl:grid-cols-4"><div>{card("coach")}</div><p className="self-center font-mono text-[10px] text-label-3 xl:col-span-3">↺ Coach closes the loop back to Plan: the notes the agents keep in memory are what the next cycle starts from.</p></div>
    </div>
  );
}

const IN_LINE = ["plan", "code", "test", "review", "release", "ship"];
const EVENT_TONE: Record<DevEvent["kind"], "good" | "warning" | "error" | "neutral"> = {
  "RUN.ACTIVE": "warning", "RUN.DONE": "good", "RUN.STALLED": "error", COMMIT: "good", PUSHED: "good", STATUS: "neutral",
};

function Rows({ rows, now }: { rows: { p: Parcel; s: FunnelStage }[]; now: number }) {
  return (
    <>
      {rows.map(({ p, s }) => (
        <tr key={p.id} className={p.agents.length ? "bg-watch/[0.04]" : undefined}>
          <td className="whitespace-nowrap text-label">{p.id}</td>
          <td className="max-w-[260px] text-label-2">{p.title}</td>
          <td><TonePill tone={p.blocked ? "error" : s.id === "ship" || s.id === "operate" ? "good" : s.id === "plan" ? "neutral" : "warning"}>{p.blocked ? "blocked" : s.label}</TonePill></td>
          <td className="text-label-2">{p.agents.map(agentLabel).join(", ") || "—"}</td>
          <td className="text-label-3">{p.worktree ?? "—"}</td>
          <td className="whitespace-nowrap text-label-3" title={p.lastActivity ?? ""}>{fmtAgo(p.lastActivity, now)}</td>
          <td className="max-w-[320px] text-label-3">{p.detail}</td>
        </tr>
      ))}
    </>
  );
}

const HEAD = ["Item", "Designation", "Stage", "Engaged by", "Worktree", "Last moved", "Detail"];

export function TrackBoard({ pipeline }: { pipeline: Pipeline }) {
  const now = useNow()?.getTime() ?? 0;
  const rows = pipeline.stages.flatMap((s) => s.parcels.map((p) => ({ p, s })));
  const line = rows.filter((r) => IN_LINE.includes(r.s.id));
  const live = rows.filter((r) => r.s.id === "operate");
  return (
    <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
      <div className="min-w-0 space-y-2">
        <p className="hud-label text-label-3">Track table · {line.length} on the line</p>
        <Table head={HEAD}><Rows rows={line} now={now} /></Table>
        {live.length > 0 && (
          <details className="font-mono text-[11px] text-label-2">
            <summary className="cursor-pointer py-1">{live.length} pushed and live (last {pipeline.shippedSince})</summary>
            <Table head={HEAD}><Rows rows={live} now={now} /></Table>
          </details>
        )}
      </div>
      <div className="min-w-0 space-y-2">
        <p className="hud-label text-label-3">Event log</p>
        <ol className="glass max-h-[420px] space-y-1.5 overflow-y-auto p-3">
          {pipeline.events.map((e, i) => (
            <li key={`${e.at}-${i}`} className="grid grid-cols-[auto_auto_1fr] items-baseline gap-2 font-mono text-[10px]">
              <time dateTime={e.at} className="num text-label-3">{now ? fmtWhen(e.at, now) : e.at.slice(11, 16)}</time>
              <TonePill tone={EVENT_TONE[e.kind]}>{e.kind}</TonePill>
              <span className="min-w-0 text-label-2">{e.agent && <b className="text-label">{agentLabel(e.agent)} </b>}{e.text}</span>
            </li>
          ))}
          {!pipeline.events.length && <li className="font-mono text-[10px] text-label-3">Nothing happened in the window.</li>}
        </ol>
      </div>
    </div>
  );
}
