"use client";

import { useMemo, useState } from "react";
import { fmtDay } from "@/lib/dev/format";
import type { Calendar, CalendarEvent, Quarter } from "@/lib/dev/types";

// The development calendar: each quarter's days laid in week columns that run down, then up, so consecutive days
// always touch and the days so far form one body whose head is today. A day is colored by what went through it:
// commits on main, items released (shaded by how many), and a mark for its most important event.

const CELL = 13, GAP = 4, PITCH = CELL + GAP, MONTH_ROW = 14;
const RELEASE_STEPS = [1, 2, 4, 8];
const MARK_ORDER = ["rollback", "golive", "update"] as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_MS = 86_400_000;
const KIND_LABEL: Record<CalendarEvent["kind"], string> = { release: "Released", update: "Update", golive: "Go-live", rollback: "Rollback" };
const RELEASE_FILL = ["", "color-mix(in srgb, var(--on-time) 35%, transparent)", "color-mix(in srgb, var(--on-time) 55%, transparent)", "color-mix(in srgb, var(--on-time) 75%, transparent)", "var(--on-time)"];
const MARK_FILL = { rollback: "var(--critical)", golive: "var(--live)", update: "var(--watch)" };

type State = "future" | "before" | "release" | "dev" | "empty";
interface Cell { date: string; x: number; y: number; state: State; level: number; mark: (typeof MARK_ORDER)[number] | null; today: boolean; commits: number; events: CalendarEvent[] }

const dayMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

function snake(q: Quarter, cal: Calendar) {
  const start = dayMs(q.start);
  const count = Math.round((dayMs(q.end) - start) / DAY_MS) + 1;
  const cells: Cell[] = [];
  for (let i = 0; i < count; i += 1) {
    const date = new Date(start + i * DAY_MS).toISOString().slice(0, 10);
    const col = Math.floor(i / 7), step = i % 7, row = col % 2 === 0 ? step : 6 - step;
    const day = cal.days[date] ?? { commits: 0, events: [] };
    const releases = day.events.filter((e) => e.kind === "release").length;
    const state: State = date > cal.today ? "future" : cal.firstDay && date < cal.firstDay ? "before" : releases ? "release" : day.commits ? "dev" : "empty";
    cells.push({
      date, x: col * PITCH, y: MONTH_ROW + row * PITCH, state,
      level: state === "release" ? RELEASE_STEPS.filter((s) => releases >= s).length : 0,
      mark: MARK_ORDER.find((k) => day.events.some((e) => e.kind === k)) ?? null,
      today: date === cal.today, commits: day.commits, events: day.events,
    });
  }
  const lived = cells.filter((c) => c.state !== "future" && c.state !== "before");
  const centre = (c: Cell) => `${c.x + CELL / 2} ${c.y + CELL / 2}`;
  return {
    cells,
    body: lived.length ? `M ${centre(lived[0])} ${lived.map((c) => `L ${centre(c)}`).join(" ")}` : null,
    months: cells.filter((c, i) => i === 0 || c.date.endsWith("-01")).map((c) => ({ label: MONTHS[Number(c.date.slice(5, 7)) - 1], x: c.x })),
    width: Math.ceil(count / 7) * PITCH - GAP,
    height: MONTH_ROW + 7 * PITCH - GAP,
  };
}

const fill = (c: Cell) =>
  c.state === "release" ? RELEASE_FILL[c.level] : c.state === "dev" ? "color-mix(in srgb, var(--live) 30%, transparent)" : c.state === "future" ? "transparent" : c.state === "before" ? "transparent" : "var(--inset)";

const line = (t: Quarter["totals"]) => `${t.commits} commits · ${t.release} released · ${t.update} updates · ${t.golive} go-lives · ${t.rollback} rollbacks`;

export default function DevCalendar({ calendar }: { calendar: Calendar }) {
  const [hover, setHover] = useState<{ cell: Cell; x: number; y: number } | null>(null);
  const snakes = useMemo(() => calendar.quarters.map((q) => ({ q, s: snake(q, calendar) })), [calendar]);
  const cells = useMemo(() => new Map(snakes.flatMap(({ s }) => s.cells.map((c) => [c.date, c]))), [snakes]);
  const cur = calendar.quarters[calendar.quarters.length - 1];
  const elapsed = Math.round((dayMs(calendar.today) - dayMs(cur.start)) / DAY_MS) + 1;
  const length = Math.round((dayMs(cur.end) - dayMs(cur.start)) / DAY_MS) + 1;
  return (
    <div className="glass p-4">
      <div className="hud-label flex flex-wrap justify-between gap-2 text-label-3">
        <span>Development calendar · UTC</span>
        <span className="text-label-2">{cur.label} · day {elapsed} of {length} · {length - elapsed} days to go</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-6" onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const el = (e.target as Element).closest?.("[data-date]") as HTMLElement | SVGElement | null;
          const cell = el ? cells.get(el.getAttribute("data-date") ?? "") : undefined;
          setHover(cell ? { cell, x: e.clientX, y: e.clientY } : null);
        }}>
        {snakes.map(({ q, s }) => (
          <figure key={q.id} className="space-y-1.5">
            <figcaption className="font-mono text-[10px] text-label-3"><strong className="text-label">{q.label}</strong> · {line(q.totals)}</figcaption>
            <svg width={s.width} height={s.height} viewBox={`0 0 ${s.width} ${s.height}`} role="img" aria-label={`${q.label}: ${line(q.totals)}`} className="overflow-visible">
              {s.months.map((m) => <text key={m.label} x={m.x} y={10} className="fill-[var(--label-3)] font-mono text-[9px] uppercase">{m.label}</text>)}
              {s.body && <path d={s.body} fill="none" stroke="color-mix(in srgb, var(--live) 40%, transparent)" strokeWidth={2} strokeLinejoin="round" />}
              {s.cells.map((c) => (
                <rect key={c.date} data-date={c.date} x={c.x} y={c.y} width={CELL} height={CELL} rx={2} fill={fill(c)}
                  stroke={c.today ? "var(--label)" : c.state === "future" ? "var(--separator)" : "none"} strokeWidth={c.today ? 1.5 : 1} />
              ))}
              {s.cells.filter((c) => c.mark).map((c) => <circle key={`m-${c.date}`} cx={c.x + CELL / 2} cy={c.y + CELL / 2} r={3.2} fill={MARK_FILL[c.mark!]} pointerEvents="none" />)}
            </svg>
          </figure>
        ))}
      </div>
      {hover && (
        <div role="tooltip" className="pointer-events-none fixed z-50 max-w-xs space-y-0.5 border border-line bg-elevated px-2.5 py-2 font-mono text-[10px] text-label-2" style={{ left: hover.x + 12, top: hover.y + 12 }}>
          <strong className="block text-label">{fmtDay(hover.cell.date)}</strong>
          {hover.cell.state === "future" ? <span className="block">to come</span> : hover.cell.state === "before" ? <span className="block">before the repository</span> : <span className="block">{hover.cell.commits} commits on main</span>}
          {hover.cell.events.slice(0, 6).map((e, i) => <span key={i} className="block">{KIND_LABEL[e.kind]} {e.at.slice(11, 16)} UTC · {e.label}</span>)}
          {hover.cell.events.length > 6 && <span className="block">+{hover.cell.events.length - 6} more</span>}
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] text-label-3">
        <span className="flex items-center gap-1.5"><i className="size-2.5" style={{ background: "color-mix(in srgb, var(--live) 30%, transparent)" }} /> commits, nothing released</span>
        <span className="flex items-center gap-1.5">{RELEASE_FILL.slice(1).map((f) => <i key={f} className="size-2.5" style={{ background: f }} />)} items released 1 … 8+</span>
        <span className="flex items-center gap-1.5"><i className="size-2 rounded-full" style={{ background: MARK_FILL.update }} /> update: dependencies, schema, API contract</span>
        <span className="flex items-center gap-1.5"><i className="size-2 rounded-full" style={{ background: MARK_FILL.golive }} /> go-live: pushed to GitHub, CI runs</span>
        <span className="flex items-center gap-1.5"><i className="size-2 rounded-full" style={{ background: MARK_FILL.rollback }} /> rollback</span>
        <span className="flex items-center gap-1.5"><i className="size-2.5 border border-label" /> today</span>
        <span className="flex items-center gap-1.5"><i className="size-2.5 border border-separator" /> to come</span>
      </div>
      {calendar.errors.length > 0 && <p className="mt-2 font-mono text-[10px] text-critical">{calendar.errors.join(" · ")}</p>}
    </div>
  );
}
