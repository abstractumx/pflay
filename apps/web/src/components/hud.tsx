"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { icons } from "@/components/icons";
import LensSwitch from "@/components/LensSwitch";
import { statusMeta } from "@/components/ui";
import { trip } from "@/lib/data";
import { useLiveCards } from "@/lib/live";
import { sched } from "@/lib/schedule";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&/<>";

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Decodes from random glyphs into the new value whenever `text` changes.
export function ScrambleText({ text, className }: { text: string; className?: string }) {
  const [shown, setShown] = useState(text);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (prefersReducedMotion()) {
      const t = setTimeout(() => setShown(text), 0);
      return () => clearTimeout(t);
    }
    let frame = 0;
    const total = 14;
    const id = setInterval(() => {
      frame += 1;
      const settled = Math.floor((frame / total) * text.length);
      setShown(
        text
          .split("")
          .map((ch, i) => (i < settled || ch === " " ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
          .join(""),
      );
      if (frame >= total) {
        clearInterval(id);
        setShown(text);
      }
    }, 45);
    return () => clearInterval(id);
  }, [text]);

  return <span className={className} aria-label={text}>{shown}</span>;
}

// Ticks every second, client-only so the server render stays stable.
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const update = () => setNow(new Date());
    const first = setTimeout(update, 0);
    const id = setInterval(update, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [intervalMs]);
  return now;
}

const pad = (n: number) => String(n).padStart(2, "0");
export const hms = (d: Date, utc = false) =>
  utc
    ? `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`
    : `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

// Top strip on every page: the trip's live status, then link telemetry and SOS.
export function HudBar() {
  const cards = useLiveCards();
  const [latency, setLatency] = useState(42);
  useEffect(() => {
    const id = setInterval(() => setLatency(34 + Math.floor(Math.random() * 18)), 1600);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="hud-label sticky top-0 z-30 flex h-9 items-center gap-5 border-b border-separator bg-black/90 px-4 text-label-2 backdrop-blur sm:px-6">
      <ul aria-label="Live status" className="flex min-w-0 flex-1 items-center gap-4 overflow-x-auto [scrollbar-width:none]">
        {cards.map((c) => {
          const Icon = icons[c.icon];
          const { label, color, Icon: StatusIcon } = statusMeta[c.status];
          return (
            <li key={c.id} className="shrink-0">
              <Link href="/trips" title={`${c.title} · ${c.impact} · SRC ${c.source}`} className="flex items-center gap-1.5 hover:text-label">
                <Icon size={12} aria-hidden className={c.live ? "text-live" : ""} />
                <span className="sr-only 2xl:not-sr-only">{c.title}</span>
                <span className="num text-label"><ScrambleText text={c.primary} /></span>
                <StatusIcon size={11} aria-hidden style={{ color }} />
                <span className="sr-only">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="shrink-0 md:hidden"><LensSwitch compact /></div>
      <span className="hidden 2xl:inline">6 Src</span>
      <span className="num hidden 2xl:inline">RTT {latency}ms</span>
      <span className="hidden 2xl:inline">Enc AES-256</span>
      <BoardingTimer />
      <Link href="/trips/emergency" className="-mr-1 flex shrink-0 items-center gap-1.5 border border-critical/60 bg-critical/10 px-2 py-0.5 font-bold text-critical hover:bg-critical/20">
        <span className="size-1.5 bg-critical" aria-hidden /> SOS
      </Link>
    </div>
  );
}

// Time to boarding, next to SOS on every page. The clock starts on the client (sample data: boarding is
// `trip.boardingInMinutes` after load), so server and browser render the same "-:--:--" first.
function BoardingTimer() {
  const now = useNow();
  const [boardingAt, setBoardingAt] = useState<number | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setBoardingAt(Date.now() + trip.boardingInMinutes * 60_000), 0);
    return () => clearTimeout(t);
  }, []);
  const ms = now && boardingAt ? Math.max(0, boardingAt - now.getTime()) : null;
  const hh = ms === null ? "-" : String(Math.floor(ms / 3_600_000));
  const mm = ms === null ? "--" : String(Math.floor((ms % 3_600_000) / 60_000)).padStart(2, "0");
  const ss = ms === null ? "--" : String(Math.floor((ms % 60_000) / 1000)).padStart(2, "0");
  return (
    <Link href="/trips" title={`Boarding · gate close ${sched.gateClose} · departure ${sched.departure} local`}
      className="flex shrink-0 items-center gap-2 border border-live/40 px-2 py-0.5 hover:bg-live/10">
      <span className="text-label-3">T−<span className="hidden sm:inline"> Board</span></span>
      <span className="num font-semibold text-live" aria-label={`Boarding in ${hh} hours ${mm} minutes ${ss} seconds`}>{hh}:{mm}:{ss}</span>
      <span className="num hidden text-label-3 xl:inline">GC {sched.gateClose} · Dep {sched.departure}</span>
    </Link>
  );
}

// Radar scope: rings, crosshair, rotating sweep and blips.
export function Scope({ targets, size = 220 }: {
  targets: { label: string; detail: string; bearing: number; range: number; color?: string }[];
  size?: number;
}) {
  const c = size / 2;
  const r = c - 8;
  // Rounded so server and browser trig produce identical markup.
  const f = (n: number) => Math.round(n * 100) / 100;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[260px]" role="img"
      aria-label={targets.map((t) => `${t.label}, ${t.detail}`).join("; ")}>
      <defs>
        <radialGradient id="sweep-grad">
          <stop offset="0%" stopColor="var(--live)" stopOpacity="0" />
          <stop offset="100%" stopColor="var(--live)" stopOpacity="0.35" />
        </radialGradient>
      </defs>
      {[1, 0.66, 0.33].map((k) => (
        <circle key={k} cx={c} cy={c} r={r * k} fill="none" stroke="var(--line)" />
      ))}
      <line x1={c} y1={8} x2={c} y2={size - 8} stroke="var(--line)" />
      <line x1={8} y1={c} x2={size - 8} y2={c} stroke="var(--line)" />
      {Array.from({ length: 36 }, (_, i) => {
        const a = (i * 10 * Math.PI) / 180;
        const inner = i % 9 === 0 ? r - 9 : r - 4;
        return (
          <line key={i} x1={f(c + Math.sin(a) * inner)} y1={f(c - Math.cos(a) * inner)} x2={f(c + Math.sin(a) * r)} y2={f(c - Math.cos(a) * r)}
            stroke="var(--bracket)" strokeWidth={i % 9 === 0 ? 1.2 : 0.6} />
        );
      })}
      <g className="motion-safe:animate-[sweep_4s_linear_infinite]" style={{ transformOrigin: `${c}px ${c}px` }}>
        <path d={`M${c} ${c} L${c} ${c - r} A${r} ${r} 0 0 1 ${f(c + r * Math.sin(Math.PI / 5))} ${f(c - r * Math.cos(Math.PI / 5))} Z`}
          fill="url(#sweep-grad)" />
        <line x1={c} y1={c} x2={c} y2={c - r} stroke="var(--live)" strokeOpacity="0.8" />
      </g>
      {targets.map((t) => {
        const a = (t.bearing * Math.PI) / 180;
        const x = f(c + Math.sin(a) * r * t.range);
        const y = f(c - Math.cos(a) * r * t.range);
        const color = t.color ?? "var(--live)";
        // Labels sit on the side facing the centre so they never clip.
        const left = x > c;
        const lx = left ? x - 9 : x + 9;
        const anchor = left ? "end" : "start";
        return (
          <g key={t.label}>
            <circle cx={x} cy={y} r={7} fill="none" stroke={color} strokeOpacity="0.5"
              className="motion-safe:animate-[ping-soft_2s_ease-out_infinite]" style={{ transformOrigin: `${x}px ${y}px` }} />
            <rect x={x - 3} y={y - 3} width={6} height={6} fill={color} />
            <text x={lx} y={y - 4} textAnchor={anchor} fill={color} fontSize="9" fontFamily="var(--font-mono)">{t.label}</text>
            <text x={lx} y={y + 7} textAnchor={anchor} fill="var(--label-2)" fontSize="7.5" fontFamily="var(--font-mono)">{t.detail}</text>
          </g>
        );
      })}
      <circle cx={c} cy={c} r={3} fill="var(--label)" />
      <text x={c} y={14} textAnchor="middle" fill="var(--label-2)" fontSize="8" fontFamily="var(--font-mono)">N</text>
    </svg>
  );
}
