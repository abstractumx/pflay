import type { Tone } from "./types";

// Name, number and time formats of the Development sector. Durations read as durations, never as a time of day.

// Agent names as shown, all kebab-case: Claude Code's built-ins come capitalised (Explore, Plan).
export const agentLabel = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/[\s_]+/g, "-").toLowerCase();

// 4:05, 1:02:09
export function fmtClock(seconds: number | null) {
  if (seconds === null || seconds < 0) return "—";
  const s = Math.floor(seconds), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

// 45s, 12m, 3h05m, 4d 06h
export function fmtSpan(seconds: number | null | undefined) {
  if (seconds === null || seconds === undefined) return "—";
  const m = Math.round(seconds / 60);
  if (m < 1) return `${Math.round(seconds)}s`;
  if (m < 60) return `${m}m`;
  if (m < 48 * 60) return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}m`;
  return `${Math.floor(m / 1440)}d ${String(Math.floor((m % 1440) / 60)).padStart(2, "0")}h`;
}

// 42m 05s, 4h 15m, 2d 04h — a live clock's reading.
export function fmtElapsed(seconds: number) {
  const s = Math.floor(seconds), pad = (n: number) => String(n).padStart(2, "0");
  if (s < 3600) return `${Math.floor(s / 60)}m ${pad(s % 60)}s`;
  if (s < 2 * 86400) return `${Math.floor(s / 3600)}h ${pad(Math.floor((s % 3600) / 60))}m`;
  return `${Math.floor(s / 86400)}d ${pad(Math.floor((s % 86400) / 3600))}h`;
}

export function fmtCount(n: number | null | undefined) {
  if (n === null || n === undefined) return "—";
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e4) return `${Math.round(n / 1e3)}k`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return String(n);
}

export const fmtUsd = (v: number | null | undefined) => (v === null || v === undefined ? "—" : v >= 100 ? `$${Math.round(v).toLocaleString("en-US")}` : `$${v.toFixed(2)}`);
export const fmtPct = (r: number | null | undefined) => (r === null || r === undefined ? "—" : `${Math.round(r * 100)}%`);

// HH:MM UTC today; another day gets its weekday, another week its date.
export function fmtWhen(iso: string | null, now: number) {
  if (!iso) return "—";
  const d = new Date(iso);
  const hm = d.toISOString().slice(11, 16);
  const days = (now - d.getTime()) / 86_400_000;
  if (d.toISOString().slice(0, 10) === new Date(now).toISOString().slice(0, 10)) return hm;
  const opts: Intl.DateTimeFormatOptions = days < 6 ? { weekday: "short", timeZone: "UTC" } : { day: "numeric", month: "short", timeZone: "UTC" };
  return `${d.toLocaleDateString("en-GB", opts)} ${hm}`;
}

export function fmtAgo(iso: string | null, now: number) {
  if (!iso) return "—";
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export const fmtDay = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export const toneColor: Record<Tone, string> = { good: "var(--on-time)", warning: "var(--watch)", error: "var(--critical)", neutral: "var(--label-3)" };
// Shown next to a tone wherever color would otherwise carry it alone.
export const toneLabel: Record<Tone, string> = { good: "done", warning: "in progress", error: "blocked", neutral: "open" };
