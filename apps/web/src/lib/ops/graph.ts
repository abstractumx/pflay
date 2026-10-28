import { companyBranches, people } from "@/lib/business";
import { functions, HQ, ownerAt, processes, processOf, stateAt, type OpsView, type ProcState, type Tier } from "@/lib/matrix";
import { subscribers } from "@/lib/ops/design/chain";
import { approversFor, personFor } from "@/lib/ops/modes";
import type { StepMode } from "@/lib/ops/types";

// The sphere map's graph (ADR 0016): processes on an outer shell, one region per function; their dependencies (a run's
// `emits` starts every process `on` it); a small world globe inside with the branches at their real coordinates and
// their people around them; one agent hub above each function's region. Relations to branches, owners and approvers
// are computed for the selected node only, from the live journal. Pure and client-safe: no three.js here.

export type NodeKind = "process" | "branch" | "person" | "agent";
export type Vec3 = [number, number, number];
export interface GNode { id: string; kind: NodeKind; label: string; sub: string; fn?: string; tier?: Tier; branchId?: string; pos: Vec3; size: number }
export type EdgeKind = "depends" | "branch" | "owner" | "approver" | "agent" | "member";
export interface GEdge { s: string; t: string; kind: EdgeKind; state?: ProcState; event?: string }
export interface Graph { nodes: GNode[]; byId: Map<string, GNode>; depends: GEdge[]; regions: { fn: string; label: string; pos: Vec3 }[] }
// The people's steps of each process (from deskSteps on the server), enough to name approvers.
export type PeopleSteps = Record<string, { i: number; title: string; role: string; mode: Exclude<StepMode, "agent"> }[]>;

export const SHELL = 10, CORE = 3.6;
export const tierVar: Record<Tier, string> = { Strategic: "--accent", Core: "--live", Support: "--info", Enabling: "--carbon" };

export const pid = (id: string) => `p:${id}`, bid = (id: string) => `b:${id}`, hid = (name: string) => `h:${name}`, aid = (id: string) => `a:${id}`;

const norm = (v: Vec3): Vec3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const scale = (v: Vec3, k: number): Vec3 => [v[0] * k, v[1] * k, v[2] * k];
const dist2 = (a: Vec3, b: Vec3) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

// Evenly spread points on a unit sphere (golden-angle spiral).
export function fibonacci(n: number): Vec3[] {
  const out: Vec3[] = [], g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), t = g * i;
    out.push([Math.cos(t) * r, y, Math.sin(t) * r]);
  }
  return out;
}

// A point on a sphere of radius r from longitude / latitude in degrees (y up, the prime meridian facing the camera).
export const lonLatToVec = ([lon, lat]: [number, number], r: number): Vec3 => {
  const la = (lat * Math.PI) / 180, lo = (lon * Math.PI) / 180;
  return [r * Math.cos(la) * Math.sin(lo), r * Math.sin(la), r * Math.cos(la) * Math.cos(lo)];
};

// The process layout: one compact region per function. Each function gets a centre; every function in turn takes the
// free points nearest its centre, as many as it has processes.
export function spherePositions(): { pos: Map<string, Vec3>; centres: Map<string, Vec3> } {
  const pts = fibonacci(processes.length), free = new Set(pts.map((_, i) => i));
  const centreList = fibonacci(functions.length);
  const centres = new Map(functions.map((f, i) => [f.id, centreList[i]]));
  const pos = new Map<string, Vec3>();
  for (const f of functions) {
    const mine = processes.filter((p) => p.fn === f.id).sort((a, b) => a.op.localeCompare(b.op) || a.code.localeCompare(b.code));
    const c = centres.get(f.id)!;
    const near = [...free].sort((a, b) => dist2(pts[a], c) - dist2(pts[b], c)).slice(0, mine.length);
    // Within the region, order by distance so related operations sit together.
    near.forEach((i, k) => { pos.set(mine[k].id, scale(pts[i], SHELL)); free.delete(i); });
  }
  return { pos, centres };
}

// Process → process dependencies: every event a process emits, to every process that starts on it.
export function dependencyEdges(): GEdge[] {
  const out: GEdge[] = [];
  for (const p of processes) for (const e of p.emits ?? []) for (const q of subscribers(e)) if (q.id !== p.id) out.push({ s: pid(p.id), t: pid(q.id), kind: "depends", event: e });
  return out;
}

// The same graph object for the same roster, however often the page re-renders: the 3D scene is rebuilt only when
// the graph changes, so a new object on every render would reset the camera and stop the rotation.
const graphCache = new Map<string, Graph>();
export function graphFor(agents: { id: string; fn: string | null }[]): Graph {
  const key = agents.map((a) => `${a.id}:${a.fn}`).join("|");
  let g = graphCache.get(key);
  if (!g) { g = buildGraph(agents); graphCache.set(key, g); }
  return g;
}

export function buildGraph(agents: { id: string; fn: string | null }[]): Graph {
  const { pos, centres } = spherePositions();
  const depends = dependencyEdges();
  const degree = new Map<string, number>();
  for (const e of depends) { degree.set(e.s, (degree.get(e.s) ?? 0) + 1); degree.set(e.t, (degree.get(e.t) ?? 0) + 1); }
  const nodes: GNode[] = [];
  for (const p of processes) {
    const f = functions.find((x) => x.id === p.fn)!;
    nodes.push({ id: pid(p.id), kind: "process", label: p.code, sub: p.title, fn: p.fn, tier: f.tier, pos: pos.get(p.id)!,
      size: 0.13 + Math.min(0.17, (degree.get(pid(p.id)) ?? 0) * 0.025) });
  }
  for (const b of companyBranches) {
    const c = lonLatToVec(b.lonLat, CORE);
    nodes.push({ id: bid(b.id), kind: "branch", label: b.city, sub: `${b.status} · ${b.headcount} people`, branchId: b.id, pos: c, size: 0.32 });
    // People orbit their branch, just outside the globe.
    const mine = people.filter((x) => x.branchId === b.id);
    mine.forEach((x, k) => {
      const n = norm(c), up: Vec3 = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const t1 = norm([up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]]);
      const t2: Vec3 = [n[1] * t1[2] - n[2] * t1[1], n[2] * t1[0] - n[0] * t1[2], n[0] * t1[1] - n[1] * t1[0]];
      const a = (2 * Math.PI * k) / Math.max(1, mine.length), r = 0.75;
      const p: Vec3 = [c[0] + n[0] * 0.9 + (t1[0] * Math.cos(a) + t2[0] * Math.sin(a)) * r, c[1] + n[1] * 0.9 + (t1[1] * Math.cos(a) + t2[1] * Math.sin(a)) * r,
        c[2] + n[2] * 0.9 + (t1[2] * Math.cos(a) + t2[2] * Math.sin(a)) * r];
      nodes.push({ id: hid(x.name), kind: "person", label: x.name, sub: x.role, branchId: b.id, pos: p, size: 0.17 });
    });
  }
  for (const a of agents) {
    if (!a.fn) continue;
    const f = functions.find((x) => x.id === a.fn);
    if (!f) continue;
    nodes.push({ id: aid(a.id), kind: "agent", label: a.id, sub: `${f.name} agent`, fn: f.id, tier: f.tier, pos: scale(centres.get(f.id)!, SHELL * 1.32), size: 0.26 });
  }
  const regions = functions.map((f) => ({ fn: f.id, label: f.name, pos: scale(centres.get(f.id)!, SHELL * 1.12) }));
  return { nodes, byId: new Map(nodes.map((n) => [n.id, n])), depends, regions };
}

// The relations drawn for one selected node, from the live journal: a process to the branches that run it (by state),
// its owners and approvers, and its agent; a branch to its people and the processes it runs itself; a person to what
// they own or approve; an agent to its function's processes.
export function relationsOf(id: string | null, view: OpsView, steps: PeopleSteps, agents: { id: string; fn: string | null }[]): GEdge[] {
  if (!id) return [];
  const [kind, key] = [id.slice(0, 1), id.slice(2)];
  const out: GEdge[] = [];
  if (kind === "p") {
    const p = processOf(key), who = new Set<string>(), approve = new Set<string>();
    for (const b of companyBranches) {
      const s = stateAt(b.id, p.id, view);
      if (s === "N/A") continue;
      out.push({ s: id, t: bid(b.id), kind: "branch", state: s });
      if (s === "Gap") continue;
      who.add(ownerAt(b.id, p, s, view));
      for (const st of steps[p.id] ?? []) {
        const names = st.mode === "human" ? [personFor(st.role, p.central ? HQ : b.id, p, view)] : approversFor(st, p, b.id, view);
        names.forEach((n) => approve.add(n));
      }
    }
    who.forEach((n) => out.push({ s: id, t: hid(n), kind: "owner" }));
    approve.forEach((n) => { if (!who.has(n)) out.push({ s: id, t: hid(n), kind: "approver" }); });
    const ag = agents.find((a) => a.fn === p.fn);
    if (ag) out.push({ s: id, t: aid(ag.id), kind: "agent" });
  } else if (kind === "b") {
    people.filter((x) => x.branchId === key).forEach((x) => out.push({ s: id, t: hid(x.name), kind: "member" }));
    for (const p of processes) {
      const s = stateAt(key, p.id, view);
      if (s === "Running" || s === "Partial" || s === "Gap") out.push({ s: id, t: pid(p.id), kind: "branch", state: s });
    }
  } else if (kind === "h") {
    const me = people.find((x) => x.name === key);
    if (me) out.push({ s: id, t: bid(me.branchId), kind: "member" });
    for (const p of processes) {
      let owns = false, approves = false;
      for (const b of companyBranches) {
        const s = stateAt(b.id, p.id, view);
        if (s === "N/A" || s === "Gap") continue;
        if (ownerAt(b.id, p, s, view) === key) owns = true;
        if (!approves) approves = (steps[p.id] ?? []).some((st) => (st.mode === "human" ? [personFor(st.role, p.central ? HQ : b.id, p, view)] : approversFor(st, p, b.id, view)).includes(key));
      }
      if (owns) out.push({ s: id, t: pid(p.id), kind: "owner" });
      else if (approves) out.push({ s: id, t: pid(p.id), kind: "approver" });
    }
  } else if (kind === "a") {
    const ag = agents.find((a) => a.id === key);
    if (ag?.fn) processes.filter((p) => p.fn === ag.fn).forEach((p) => out.push({ s: id, t: pid(p.id), kind: "agent" }));
  }
  return out;
}
