"use client";

import { useEffect, useMemo, useRef } from "react";
import { agentLabel } from "@/lib/dev/format";
import type { LinkKind, Sphere } from "@/lib/dev/types";

// The Agent Sphere: every agent on a globe, banded from you at the top down the DevOps loop, with arcs for who sent
// work to whom (dispatch), who took an item over from whom (item) and the declared hand-off routes. Drag to turn it,
// click a dot to pick the agent (the same pick as the player cards). Plain 2D canvas: `three` stays in the business
// sphere map (ADR 0016). Still under reduced motion.

const LABELLED = 10, ARC_STEPS = 24, LIFT = 0.18, POLE = 1.2, RING_STEPS = 64;
type V3 = [number, number, number];

const lat = (i: number, n: number) => (n < 2 ? 0 : POLE - (i / (n - 1)) * 2 * POLE);
const unit = (la: number, lo: number): V3 => [Math.cos(la) * Math.cos(lo), -Math.sin(la), Math.cos(la) * Math.sin(lo)];

function arc(a: V3, b: V3): V3[] {
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const w = Math.acos(dot);
  return Array.from({ length: ARC_STEPS + 1 }, (_, i) => {
    const t = i / ARC_STEPS;
    const wa = w < 1e-3 ? 1 - t : Math.sin((1 - t) * w) / Math.sin(w);
    const wb = w < 1e-3 ? t : Math.sin(t * w) / Math.sin(w);
    const lift = 1 + LIFT * Math.sin(Math.PI * t) * (0.4 + w / Math.PI);
    return [0, 1, 2].map((k) => (a[k] * wa + b[k] * wb) * lift) as V3;
  });
}

function buildModel(s: Sphere) {
  const pos = new Map<string, V3>();
  s.bands.forEach((band, bi) => {
    const members = s.nodes.filter((n) => n.band === band.id);
    members.forEach((n, i) => pos.set(n.id, unit(lat(bi, s.bands.length), (i / members.length) * Math.PI * 2 + bi * 0.9)));
  });
  const maxAct = Math.max(1, ...s.nodes.map((n) => n.runs + n.sent));
  const maxRuns = Math.max(1, ...s.links.map((l) => l.runs));
  const nodes = s.nodes.filter((n) => pos.has(n.id)).map((n) => ({ ...n, label: n.band === "you" ? n.label : agentLabel(n.label), pos: pos.get(n.id)!, size: 3 + 6 * Math.sqrt((n.runs + n.sent) / maxAct) }));
  const labelled = new Set([...nodes].sort((a, b) => b.runs + b.sent - (a.runs + a.sent)).slice(0, LABELLED).map((n) => n.id));
  const links = s.links.filter((l) => pos.has(l.from) && pos.has(l.to)).map((l) => ({ ...l, arc: arc(pos.get(l.from)!, pos.get(l.to)!), weight: l.runs ? 0.8 + (2.4 * Math.log1p(l.runs)) / Math.log1p(maxRuns) : 0.6 }));
  const rings = s.bands.map((b, i) => ({ label: b.label, points: Array.from({ length: RING_STEPS + 1 }, (_, k) => unit(lat(i, s.bands.length), (k / RING_STEPS) * Math.PI * 2)) }));
  return { nodes, links, rings, labelled };
}

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888";
const KIND_COLOR: Record<LinkKind, string> = { dispatch: "--live", item: "--on-time", declared: "--label-3" };

export default function AgentSphere({ sphere, selected, onSelect }: { sphere: Sphere; selected: string | null; onSelect: (name: string | null) => void }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const model = useMemo(() => buildModel(sphere), [sphere]);
  const live = useRef({ model, selected, onSelect });
  // The animation loop picks changes up by itself; under reduced motion a new pick or payload repaints once.
  const redraw = useRef<() => void>(() => {});
  useEffect(() => {
    live.current = { model, selected, onSelect };
    redraw.current();
  }, [model, selected, onSelect]);

  useEffect(() => {
    const canvas = canvasRef.current, wrap = wrapRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !wrap || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 400, h = 360, yaw = 0.4, pitch = 0.3, raf = 0, drag: { x: number; y: number; yaw: number; pitch: number; moved: boolean } | null = null;
    let hover: string | null = null;
    let shown: { id: string; x: number; y: number; r: number }[] = [];
    const color = { line: css("--line"), label: css("--label"), label2: css("--label-2"), label3: css("--label-3"), watch: css("--watch"), live: css("--live") };

    const project = (p: V3, R: number, cx: number, cy: number) => {
      const x1 = p[0] * Math.cos(yaw) - p[2] * Math.sin(yaw), z1 = p[0] * Math.sin(yaw) + p[2] * Math.cos(yaw);
      const y2 = p[1] * Math.cos(pitch) - z1 * Math.sin(pitch), z2 = p[1] * Math.sin(pitch) + z1 * Math.cos(pitch);
      const s = 3 / (3 - z2);
      return { x: cx + x1 * R * s, y: cy + y2 * R * s, z: z2 };
    };
    const resize = () => {
      w = wrap.clientWidth || w;
      h = Math.min(460, Math.max(300, w * 0.85));
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const draw = () => {
      const { model: m, selected: sel } = live.current;
      const R = Math.min(w, h) * 0.36, cx = w / 2 + 30, cy = h / 2;
      ctx.clearRect(0, 0, w, h);
      ctx.font = "9px ui-monospace, monospace";
      m.rings.forEach((ring) => {
        const pts = ring.points.map((p) => project(p, R, cx, cy));
        ctx.strokeStyle = color.line;
        ctx.lineWidth = 1;
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.stroke();
        const left = pts.reduce((a, b) => (b.x < a.x ? b : a));
        ctx.fillStyle = color.label3;
        ctx.textAlign = "right";
        ctx.fillText(ring.label.toUpperCase(), left.x - 6, left.y + 3);
      });
      m.links.forEach((l) => {
        const focus = !sel || l.from === sel || l.to === sel;
        const pts = l.arc.map((p) => project(p, R, cx, cy));
        ctx.strokeStyle = css(KIND_COLOR[l.kind]);
        ctx.globalAlpha = focus ? (l.kind === "declared" ? 0.45 : 0.85) : 0.08;
        ctx.lineWidth = l.weight;
        ctx.setLineDash(l.kind === "declared" ? [3, 4] : []);
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.stroke();
      });
      ctx.setLineDash([]);
      shown = [];
      const drawn = m.nodes.map((n) => ({ n, p: project(n.pos, R, cx, cy) })).sort((a, b) => a.p.z - b.p.z);
      for (const { n, p } of drawn) {
        const depth = 0.35 + 0.65 * ((p.z + 1) / 2);
        const focus = !sel || n.id === sel || m.links.some((l) => (l.from === sel && l.to === n.id) || (l.to === sel && l.from === n.id));
        ctx.globalAlpha = focus ? depth : 0.15;
        ctx.fillStyle = n.running ? color.watch : n.band === "you" ? color.label : n.runs || n.sent ? color.live : color.label3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, n.size, 0, Math.PI * 2);
        ctx.fill();
        if (n.id === sel || n.id === hover) {
          ctx.globalAlpha = 1;
          ctx.strokeStyle = color.label;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        if (m.labelled.has(n.id) || n.id === sel || n.id === hover || n.band === "you") {
          ctx.globalAlpha = focus ? Math.max(depth, 0.6) : 0.2;
          ctx.fillStyle = n.id === sel ? color.label : color.label2;
          ctx.textAlign = "left";
          ctx.fillText(n.label, p.x + n.size + 3, p.y + 3);
        }
        shown.push({ id: n.id, x: p.x, y: p.y, r: Math.max(6, n.size + 2) });
      }
      ctx.globalAlpha = 1;
    };
    const loop = () => {
      if (!drag) yaw += 0.0025;
      draw();
      raf = requestAnimationFrame(loop);
    };
    const hit = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      return [...shown].reverse().find((n) => (n.x - x) ** 2 + (n.y - y) ** 2 <= n.r ** 2)?.id ?? null;
    };
    const down = (e: PointerEvent) => {
      drag = { x: e.clientX, y: e.clientY, yaw, pitch, moved: false };
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
        yaw = drag.yaw + dx * 0.01;
        pitch = Math.max(-1.2, Math.min(1.2, drag.pitch + dy * 0.01));
      } else {
        hover = hit(e);
        canvas.style.cursor = hover ? "pointer" : "grab";
      }
      if (still) draw();
    };
    const up = (e: PointerEvent) => {
      if (drag && !drag.moved) {
        const id = hit(e);
        if (id !== "you") live.current.onSelect(id && id !== live.current.selected ? id : null);
      }
      drag = null;
      if (still) draw();
    };
    resize();
    redraw.current = () => { if (still) draw(); };
    const ro = new ResizeObserver(() => { resize(); if (still) draw(); });
    ro.observe(wrap);
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    if (still) draw();
    else raf = requestAnimationFrame(loop);
    return () => {
      redraw.current = () => {};
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
    };
  }, []);

  return (
    <div className="glass p-3">
      <p className="hud-label text-label-3">Agent sphere · {sphere.windowDays} days</p>
      <div ref={wrapRef} className="mt-2"><canvas ref={canvasRef} role="img" aria-label={`Agent sphere: ${sphere.nodes.length} agents, ${sphere.links.length} links`} className="block touch-none" /></div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] text-label-3">
        <span className="flex items-center gap-1"><i className="h-px w-4 bg-live" /> sent work</span>
        <span className="flex items-center gap-1"><i className="h-px w-4 bg-on-time" /> took an item over</span>
        <span className="flex items-center gap-1"><i className="h-px w-4 border-t border-dashed border-label-3" /> declared route</span>
        <span className="flex items-center gap-1"><i className="size-2 rounded-full bg-watch" /> running</span>
      </div>
    </div>
  );
}
