"use client";

import { AlertCircle, CheckCircle2, CircleDashed, OctagonX } from "lucide-react";
import { SectionLabel } from "@/components/ui";
import { toneColor } from "@/lib/dev/format";
import type { Tone } from "@/lib/dev/types";
import { useDevBoard } from "@/lib/dev/useDevBoard";
import type { DevBoard } from "@/lib/dev/types";

// Building blocks of the Development sector (SEC-07), in the HUD theme: tiles, tone pills (always icon + label,
// never color alone), tables, and the gate every page renders its data through.

export const TONE_ICON = { good: CheckCircle2, warning: AlertCircle, error: OctagonX, neutral: CircleDashed } as const;

export function TonePill({ tone, children, title }: { tone: Tone; children: React.ReactNode; title?: string }) {
  const color = toneColor[tone];
  const Icon = TONE_ICON[tone];
  return (
    <span title={title} className="hud-label inline-flex shrink-0 items-center gap-1 whitespace-nowrap border px-1.5 py-0.5 text-[10px]!"
      style={{ color: tone === "neutral" ? "var(--label-2)" : color, borderColor: `color-mix(in srgb, ${color} 45%, transparent)`, background: `color-mix(in srgb, ${color} 8%, transparent)` }}>
      <Icon size={10} aria-hidden />
      {children}
    </span>
  );
}

export function Metric({ label, value, sub, tone, help }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: Tone; help?: string }) {
  return (
    <div className="glass min-w-0 p-3" title={help}>
      <p className="hud-label truncate text-label-3">{label}</p>
      <p className="num mt-1.5 truncate text-xl font-medium" style={tone && tone !== "neutral" ? { color: toneColor[tone] } : undefined}>{value}</p>
      {sub !== undefined && <p className="mt-1 line-clamp-2 font-mono text-[10px] uppercase tracking-wider text-label-3">{sub}</p>}
    </div>
  );
}

export function MetricGrid({ children, cols = 5 }: { children: React.ReactNode; cols?: 3 | 4 | 5 }) {
  const lg = { 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5" }[cols];
  return <div className={`grid grid-cols-2 gap-2 sm:grid-cols-3 ${lg}`}>{children}</div>;
}

export function Section({ code, title, eyebrow, subtitle, children, id }: { code?: string; title: string; eyebrow?: string; subtitle?: string; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-3">
      <SectionLabel code={code}>{title}{eyebrow && <span className="ml-2 normal-case tracking-normal text-label-3">· {eyebrow}</span>}</SectionLabel>
      {subtitle && <p className="max-w-3xl font-mono text-[11px] leading-relaxed text-label-2">{subtitle}</p>}
      {children}
    </section>
  );
}

export function Table({ head, children, compact }: { head: string[]; children: React.ReactNode; compact?: boolean }) {
  return (
    <div className={`overflow-x-auto border border-line ${compact ? "max-h-[420px] overflow-y-auto" : ""}`}>
      <table className="w-full min-w-[640px] border-collapse text-left font-mono text-[11px]">
        <thead className="sticky top-0 bg-elevated">
          <tr>{head.map((h) => <th key={h} className="hud-label whitespace-nowrap border-b border-line px-2.5 py-2 font-normal text-label-3">{h}</th>)}</tr>
        </thead>
        <tbody className="[&_td]:border-b [&_td]:border-separator [&_td]:px-2.5 [&_td]:py-1.5 [&_td]:align-top [&_tr:hover]:bg-white/[0.02]">{children}</tbody>
      </table>
    </div>
  );
}

export function Muted({ children }: { children: React.ReactNode }) {
  return <p className="font-mono text-[11px] text-label-3">{children}</p>;
}

// Plan cells keep `code` spans; everything else is plain text.
export function RichText({ text }: { text: string }) {
  return <>{text.split("`").map((part, i) => (i % 2 ? <code key={i} className="text-live">{part}</code> : part))}</>;
}

// Every page renders its data through this: a notice while loading, when the API is off or failing.
export function WithBoard({ children }: { children: (data: DevBoard, status: string) => React.ReactNode }) {
  const { data, error, at } = useDevBoard();
  if (!data) {
    return (
      <div className="glass p-4 font-mono text-xs text-label-2">
        {error ? (
          <>
            <p className="text-critical">Development board unavailable: {error}</p>
            <p className="mt-2 text-label-3">It reads this checkout, the PMO board and Claude Code&apos;s records in ~/.claude, so it runs under <code className="text-live">npm run dev</code> only (or with PFLAY_DEVBOARD=1).</p>
          </>
        ) : (
          <p className="blink">Reading git, the PMO board and the agents&apos; records…</p>
        )}
      </div>
    );
  }
  const status = error ? `stale · ${error}` : `live · updated ${at ? new Date(at).toISOString().slice(11, 19) : "—"} UTC`;
  return <>{children(data, status)}</>;
}
