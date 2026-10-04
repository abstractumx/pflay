"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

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

export function HudBar() {
  const now = useNow();
  const [latency, setLatency] = useState(42);
  useEffect(() => {
    const id = setInterval(() => setLatency(34 + Math.floor(Math.random() * 18)), 1600);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="hud-label sticky top-0 z-30 flex h-9 items-center gap-5 border-b border-separator bg-black/90 px-4 text-label-2 backdrop-blur sm:px-6">
      <span className="flex items-center gap-2 text-live">
        <span className="size-1.5 bg-live blink" aria-hidden /> Link
      </span>
      <span className="num">UTC {now ? hms(now, true) : "--:--:--"}</span>
      <span className="num hidden sm:inline">LCL {now ? hms(now) : "--:--:--"}</span>
      <span className="num hidden lg:inline">45.6306N 008.7281E · MXP T1</span>
      <span className="ml-auto hidden md:inline">6 Src</span>
      <span className="num hidden md:inline">RTT {latency}ms</span>
      <span className="hidden md:inline">Enc AES-256</span>
      <Link href="/trips/emergency" className="-mr-1 ml-auto flex items-center gap-1.5 border border-critical/60 md:ml-0 bg-critical/10 px-2 py-0.5 font-bold text-critical hover:bg-critical/20">
        <span className="size-1.5 bg-critical" aria-hidden /> SOS
      </Link>
    </div>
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
