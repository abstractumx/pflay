import Link from "next/link";
import { AlertCircle, CheckCircle2, ChevronLeft, Clock, Info, OctagonX } from "lucide-react";
import type { Status } from "@/lib/data";
import { euro, percent } from "@/lib/format";

export const statusMeta: Record<Status, { label: string; color: string; Icon: typeof Info }> = {
  onTime: { label: "Nominal", color: "var(--on-time)", Icon: CheckCircle2 },
  watch: { label: "Watch", color: "var(--watch)", Icon: AlertCircle },
  delayed: { label: "Delayed", color: "var(--delayed)", Icon: Clock },
  critical: { label: "Critical", color: "var(--critical)", Icon: OctagonX },
  info: { label: "Update", color: "var(--info)", Icon: Info },
};

// Status is always label + icon, never color alone.
export function StatusPill({ status, text }: { status: Status; text?: string }) {
  const { label, color, Icon } = statusMeta[status];
  return (
    <span
      className="hud-label inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5"
      style={{ color, borderColor: `color-mix(in srgb, ${color} 45%, transparent)`, background: `color-mix(in srgb, ${color} 9%, transparent)` }}
    >
      <Icon size={11} aria-hidden />
      {text ?? label}
    </span>
  );
}

export function Card({ live, className = "", children }: { live?: boolean; className?: string; children: React.ReactNode }) {
  return <div className={`glass p-4 ${live ? "live" : ""} ${className}`}>{children}</div>;
}

export function SectionLabel({ children, code }: { children: React.ReactNode; code?: string }) {
  return (
    <h2 className="hud-label flex items-center gap-3 text-label-2">
      <span className="text-live">{"//"}</span>
      {code && <span className="text-label-3">{code}</span>}
      <span>{children}</span>
      <span aria-hidden className="h-px flex-1 bg-separator" />
    </h2>
  );
}

export function PageHeader({ title, subtitle, code, back }: {
  title: string; subtitle?: string; code?: string; back?: { href: string; label: string };
}) {
  return (
    <header className="mb-6 space-y-1.5 pt-2">
      {back && (
        <Link href={back.href} className="hud-label mb-2 inline-flex items-center gap-1 text-live hover:opacity-80">
          <ChevronLeft size={13} aria-hidden />
          {back.label}
        </Link>
      )}
      {code && <p className="hud-label text-label-3">{code}</p>}
      <h1 className="font-display text-4xl font-semibold uppercase tracking-[0.06em]">{title}</h1>
      {subtitle && <p className="font-mono text-xs uppercase tracking-wider text-label-2">{subtitle}</p>}
    </header>
  );
}

// Segmented bar, like an ammo or signal gauge.
export function SegmentMeter({ value, segments = 20, color = "var(--live)", label }: {
  value: number; segments?: number; color?: string; label: string;
}) {
  const lit = Math.round(value * segments);
  return (
    <div className="flex gap-[2px]" role="meter" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      {Array.from({ length: segments }, (_, i) => (
        <span key={i} className="h-2.5 flex-1"
          style={{ background: i < lit ? color : "var(--separator)", opacity: i < lit ? 0.5 + (0.5 * i) / segments : 1 }} />
      ))}
    </div>
  );
}

export function CostMeter({ estimate, segments }: { estimate: number; segments: { name: string; value: number; color: string }[] }) {
  const actual = segments.reduce((sum, s) => sum + s.value, 0);
  const variance = (actual - estimate) / estimate;
  const status: Status = Math.abs(variance) < 0.05 ? "onTime" : Math.abs(variance) < 0.15 ? "watch" : "delayed";
  const total = Math.max(actual, estimate);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="num text-3xl font-medium">{euro(actual)}</span>
        <span className="font-mono text-xs uppercase text-label-2">/ {euro(estimate)} est.</span>
        <span className="ml-auto"><StatusPill status={status} text={percent(variance)} /></span>
      </div>
      <div className="relative flex h-2 gap-[2px] bg-inset" role="img"
        aria-label={`Spent ${euro(actual)} against an estimate of ${euro(estimate)}`}>
        {segments.map((s) => (
          <div key={s.name} style={{ width: `${(s.value / total) * 100}%`, background: s.color }}
            className="origin-left motion-safe:animate-[fill_0.8s_ease-out]" />
        ))}
        <div className="absolute -inset-y-1 w-px bg-label" style={{ left: `${(estimate / total) * 100}%` }} />
      </div>
      <div className="flex justify-between font-mono text-[10px] uppercase text-label-3">
        <span>0</span>
        <span>est {euro(estimate)}</span>
        <span>{euro(total)}</span>
      </div>
    </div>
  );
}
