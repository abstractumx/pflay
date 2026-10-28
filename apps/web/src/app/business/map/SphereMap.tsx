"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CORE, SHELL, tierVar, type GEdge, type GNode, type Graph } from "@/lib/ops/graph";
import { functions, type ProcState } from "@/lib/matrix";

// The sphere itself (ADR 0016): three.js, client only (loaded with next/dynamic, ssr: false). Processes on the outer
// shell coloured by function tier, dependency arcs over the surface, a small world globe inside with the branches and
// their people, agent hubs above their regions. Hover lights a node's neighbours and dims the rest; click selects;
// the camera flies to a selection. Everything visual is driven from refs, so React re-renders only the panel.

export interface SphereProps {
  graph: Graph;
  relations: GEdge[];
  selected: string | null;
  hidden: Set<string> | null; // process nodes filtered out (dimmed)
  late: Set<string>;
  running: Set<string>;
  fly: { id: string; n: number } | null;
  rotate: boolean; // auto-rotate on (the page turns it off by default under prefers-reduced-motion)
  onSelect: (id: string | null) => void;
  onHover: (id: string | null) => void;
}

const cssColor = (v: string) => new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue(v).trim() || "#5ac8fa");
const stateVar: Record<ProcState, string> = { Running: "--on-time", HQ: "--info", Partial: "--watch", Gap: "--critical", "N/A": "--label-3" };
const relVar = { owner: "--live", approver: "--watch", agent: "--label", member: "--label" } as const;

function glowTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,0.55)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function ringTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!; g.strokeStyle = "white"; g.lineWidth = 5; g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.stroke();
  return new THREE.CanvasTexture(c);
}
// Circles of latitude and meridians on a sphere of radius r, as line segments.
function graticule(r: number, step = 30) {
  const pts: number[] = [];
  const seg = 72;
  for (let lat = -90 + step; lat < 90; lat += step) {
    const y = r * Math.sin((lat * Math.PI) / 180), rr = r * Math.cos((lat * Math.PI) / 180);
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
      pts.push(rr * Math.cos(a), y, rr * Math.sin(a), rr * Math.cos(b), y, rr * Math.sin(b));
    }
  }
  for (let lon = 0; lon < 180; lon += step) {
    const lo = (lon * Math.PI) / 180;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
      pts.push(r * Math.cos(a) * Math.sin(lo), r * Math.sin(a), r * Math.cos(a) * Math.cos(lo), r * Math.cos(b) * Math.sin(lo), r * Math.sin(b), r * Math.cos(b) * Math.cos(lo));
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return geo;
}
// A dependency arc: a quadratic Bézier between two shell points, bowed outward.
function arc(a: THREE.Vector3, b: THREE.Vector3, segs = 14) {
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const lift = SHELL * (1.08 + 0.18 * (a.distanceTo(b) / (2 * SHELL)));
  const ctrl = (mid.lengthSq() < 1e-6 ? new THREE.Vector3(0, 1, 0) : mid.clone().normalize()).multiplyScalar(lift);
  const curve = new THREE.QuadraticBezierCurve3(a, ctrl, b);
  return curve.getPoints(segs);
}

export default function SphereMap({ graph, relations, selected, hidden, late, running, fly, rotate, onSelect, onHover }: SphereProps) {
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  // The latest props, read by the render loop without re-creating the scene.
  const live = useRef({ relations, selected, hidden, late, running, rotate, onSelect, onHover });
  const api = useRef<{ paint: () => void; flyTo: (id: string) => void } | null>(null);

  useEffect(() => {
    live.current = { relations, selected, hidden, late, running, rotate, onSelect, onHover };
    api.current?.paint();
  }, [relations, selected, hidden, late, running, rotate, onSelect, onHover]);

  useEffect(() => { if (fly) api.current?.flyTo(fly.id); }, [fly]);

  useEffect(() => {
    const el = host.current!, labelLayer = labels.current!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    camera.position.set(0, 7, 38);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;
    controls.minDistance = 8; controls.maxDistance = 70;
    controls.autoRotateSpeed = 0.45;

    const c = {
      line: cssColor("--label"), live: cssColor("--live"), label: cssColor("--label"), carbon: cssColor("--carbon"), inset: cssColor("--inset"),
      tier: Object.fromEntries(Object.entries(tierVar).map(([k, v]) => [k, cssColor(v)])) as Record<string, THREE.Color>,
      state: Object.fromEntries(Object.entries(stateVar).map(([k, v]) => [k, cssColor(v)])) as Record<ProcState, THREE.Color>,
      rel: Object.fromEntries(Object.entries(relVar).map(([k, v]) => [k, cssColor(v)])) as Record<keyof typeof relVar, THREE.Color>,
      late: cssColor("--critical"),
    };

    // Guides: the outer shell's graticule and the inner globe.
    const disposables: { dispose: () => void }[] = [];
    const shellGeo = graticule(SHELL), shellMat = new THREE.LineBasicMaterial({ color: c.line, transparent: true, opacity: 0.05 });
    scene.add(new THREE.LineSegments(shellGeo, shellMat)); disposables.push(shellGeo, shellMat);
    const coreGeo = new THREE.SphereGeometry(CORE * 0.985, 48, 32), coreMat = new THREE.MeshBasicMaterial({ color: c.inset, transparent: true, opacity: 0.92 });
    scene.add(new THREE.Mesh(coreGeo, coreMat)); disposables.push(coreGeo, coreMat);
    const coreGrid = graticule(CORE, 20), coreGridMat = new THREE.LineBasicMaterial({ color: c.live, transparent: true, opacity: 0.18 });
    scene.add(new THREE.LineSegments(coreGrid, coreGridMat)); disposables.push(coreGrid, coreGridMat);

    // Nodes: a solid core sphere plus an additive glow sprite; late processes get a ring.
    const glow = glowTexture(), ring = ringTexture(); disposables.push(glow, ring);
    const ball = new THREE.SphereGeometry(1, 16, 12); disposables.push(ball);
    // Colour: the function's tier, a lighter or darker shade per function within the tier.
    const shade = new Map(functions.map((f) => [f.id, functions.filter((x) => x.tier === f.tier).indexOf(f)]));
    const baseColor = (n: GNode) => {
      if (n.kind === "branch") return c.live.clone();
      if (n.kind === "person") return c.label.clone().multiplyScalar(0.85);
      const col = (c.tier[n.tier ?? "Core"] ?? c.live).clone().offsetHSL(0, 0, (((shade.get(n.fn!) ?? 0) % 3) - 1) * 0.08);
      return n.kind === "agent" ? col.offsetHSL(0, 0, 0.12) : col;
    };

    interface Item { n: GNode; mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; halo: THREE.Sprite; haloMat: THREE.SpriteMaterial; ring?: THREE.Sprite; base: THREE.Color; v: THREE.Vector3 }
    const items: Item[] = [];
    for (const n of graph.nodes) {
      const base = baseColor(n);
      const mat = new THREE.MeshBasicMaterial({ color: base.clone(), transparent: true });
      const mesh = new THREE.Mesh(ball, mat);
      const v = new THREE.Vector3(...n.pos);
      mesh.position.copy(v); mesh.scale.setScalar(n.size); mesh.userData.id = n.id;
      const haloMat = new THREE.SpriteMaterial({ map: glow, color: base.clone(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 });
      const halo = new THREE.Sprite(haloMat); halo.position.copy(v); halo.scale.setScalar(n.size * 5);
      scene.add(mesh, halo);
      let r: THREE.Sprite | undefined;
      if (n.kind === "process") {
        r = new THREE.Sprite(new THREE.SpriteMaterial({ map: ring, color: c.late, transparent: true, depthWrite: false }));
        r.position.copy(v); r.scale.setScalar(n.size * 3.4); r.visible = false; scene.add(r);
      }
      items.push({ n, mesh, mat, halo, haloMat, ring: r, base, v });
    }
    const itemById = new Map(items.map((x) => [x.n.id, x]));
    const meshes = items.map((x) => x.mesh);

    // Dependency arcs: one LineSegments buffer with per-vertex colours (painted below).
    const depPts: number[] = [], depMeta: { s: string; t: string; from: number; count: number }[] = [];
    for (const e of graph.depends) {
      const a = itemById.get(e.s)!.v, b = itemById.get(e.t)!.v, pts = arc(a, b);
      const from = depPts.length / 3;
      for (let i = 0; i < pts.length - 1; i++) depPts.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
      depMeta.push({ s: e.s, t: e.t, from, count: (pts.length - 1) * 2 });
    }
    const depGeo = new THREE.BufferGeometry();
    depGeo.setAttribute("position", new THREE.Float32BufferAttribute(depPts, 3));
    const depCol = new Float32Array(depPts.length); depGeo.setAttribute("color", new THREE.BufferAttribute(depCol, 3));
    const depMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    scene.add(new THREE.LineSegments(depGeo, depMat)); disposables.push(depGeo, depMat);

    // Relation lines for the selection, rebuilt on change.
    const relGeo = new THREE.BufferGeometry(), relMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false });
    const relLines = new THREE.LineSegments(relGeo, relMat); scene.add(relLines); disposables.push(relGeo, relMat);

    // Labels: HTML, projected each frame.
    const labelEls = new Map<string, HTMLSpanElement>();
    const regionEls = graph.regions.map((r) => {
      const s = document.createElement("span");
      s.className = "hud-label pointer-events-none absolute left-0 top-0 whitespace-nowrap text-label-3"; s.textContent = r.label;
      labelLayer.appendChild(s); return { s, v: new THREE.Vector3(...r.pos) };
    });

    let hovered: string | null = null;
    const neighbours = (id: string | null) => {
      const set = new Set<string>();
      if (!id) return set;
      set.add(id);
      for (const e of graph.depends) { if (e.s === id) set.add(e.t); if (e.t === id) set.add(e.s); }
      for (const e of live.current.relations) { if (e.s === id) set.add(e.t); if (e.t === id) set.add(e.s); }
      return set;
    };

    const paint = () => {
      const { selected: sel, hidden: hid, late: lt, relations: rels } = live.current;
      const focusId = hovered ?? sel;
      const near = neighbours(focusId);
      for (const it of items) {
        const off = !!hid && it.n.kind === "process" && hid.has(it.n.id);
        const lit = !focusId || near.has(it.n.id);
        const k = off ? 0.08 : lit ? 1 : 0.18;
        it.mat.color.copy(it.base).multiplyScalar(k);
        it.haloMat.color.copy(it.base); it.haloMat.opacity = off ? 0 : lit ? (it.n.id === sel || it.n.id === hovered ? 1 : 0.6) : 0.08;
        it.mesh.scale.setScalar(it.n.size * (it.n.id === sel ? 1.8 : it.n.id === hovered ? 1.5 : off ? 0.6 : 1));
        if (it.ring) it.ring.visible = !off && lt.has(it.n.id) && (lit || !focusId);
      }
      // Dependencies: bright along the focus's edges, faint otherwise; dim at the source, bright at the target.
      for (const d of depMeta) {
        const touch = !!focusId && (d.s === focusId || d.t === focusId);
        const off = !!hid && (hid.has(d.s) || hid.has(d.t));
        const base = itemById.get(d.s)!.base;
        const k = off ? 0 : touch ? 1 : focusId ? 0.03 : 0.16;
        for (let i = 0; i < d.count; i++) {
          const t = Math.floor(i / 2) / (d.count / 2), f = k * (0.35 + 0.65 * t), o = (d.from + i) * 3;
          depCol[o] = base.r * f; depCol[o + 1] = base.g * f; depCol[o + 2] = base.b * f;
        }
      }
      depGeo.attributes.color.needsUpdate = true;
      // Relations of the selection (or the hovered node's, while hovering it).
      const pts: number[] = [], cols: number[] = [];
      for (const e of rels) {
        const a = itemById.get(e.s), b = itemById.get(e.t);
        if (!a || !b) continue;
        const col = e.kind === "branch" ? c.state[e.state ?? "Running"] : e.kind === "depends" ? c.live : c.rel[e.kind as keyof typeof relVar] ?? c.label;
        pts.push(a.v.x, a.v.y, a.v.z, b.v.x, b.v.y, b.v.z);
        cols.push(col.r * 0.5, col.g * 0.5, col.b * 0.5, col.r, col.g, col.b);
      }
      relGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      relGeo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
      // Labels: the focus, its neighbours (up to 40) and the selection.
      const want = new Set<string>([...near].slice(0, 40));
      if (sel) want.add(sel);
      for (const [id, s] of labelEls) if (!want.has(id)) { s.remove(); labelEls.delete(id); }
      for (const id of want) {
        if (labelEls.has(id)) continue;
        const n = graph.byId.get(id);
        if (!n) continue;
        const s = document.createElement("span");
        s.className = `pointer-events-none absolute left-0 top-0 whitespace-nowrap font-mono text-[10.5px] ${id === sel || id === hovered ? "text-live" : "text-label-2"}`;
        s.textContent = n.kind === "process" ? `${n.label} · ${n.sub}` : n.label;
        labelLayer.appendChild(s); labelEls.set(id, s);
      }
      for (const [id, s] of labelEls) s.className = s.className.replace(/text-(live|label-2)/, id === sel || id === hovered ? "text-live" : "text-label-2");
    };

    // Camera fly-to: keep the distance, turn to face the node.
    let flight: { from: THREE.Vector3; to: THREE.Vector3; t0: number } | null = null;
    const flyTo = (id: string) => {
      const it = itemById.get(id);
      if (!it) return;
      const dist = Math.max(camera.position.length(), it.n.kind === "process" || it.n.kind === "agent" ? 32 : 22);
      const dir = it.v.clone().normalize();
      flight = { from: camera.position.clone(), to: dir.multiplyScalar(dist), t0: performance.now() };
    };
    api.current = { paint, flyTo };

    // Pointer: hover by raycast, click (no drag) selects, empty click clears.
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    let moved = false, down: { x: number; y: number } | null = null, pointerDirty = false;
    const onMove = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      pointerDirty = true;
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) moved = true;
    };
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; moved = false; };
    const onUp = () => { if (down && !moved) live.current.onSelect(hovered); down = null; };
    const onLeave = () => { if (hovered) { hovered = null; live.current.onHover(null); paint(); } };
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointerleave", onLeave);

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h, false); renderer.domElement.style.width = "100%"; renderer.domElement.style.height = "100%";
      camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    const proj = new THREE.Vector3(), camDir = new THREE.Vector3();
    const clock = new THREE.Clock();
    let raf = 0;
    const place = (s: HTMLElement, v: THREE.Vector3, shell: boolean) => {
      proj.copy(v).project(camera);
      const w = el.clientWidth, h = el.clientHeight;
      const facing = !shell || v.clone().normalize().dot(camDir) > -0.1;
      s.style.transform = `translate(${Math.round((proj.x * 0.5 + 0.5) * w + 8)}px, ${Math.round((-proj.y * 0.5 + 0.5) * h - 6)}px)`;
      s.style.opacity = proj.z < 1 && facing ? "1" : "0";
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (flight) {
        const t = Math.min(1, (now - flight.t0) / 750), e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        camera.position.copy(flight.from).lerp(flight.to, e).setLength(flight.from.length() + (flight.to.length() - flight.from.length()) * e);
        if (t >= 1) flight = null;
      }
      // Turn unless switched off, the pointer is on a node, or the user is dragging; slower while something is selected.
      // OrbitControls turns autoRotateSpeed / 60 of a revolution per second when given the elapsed time (1 = one turn a
      // minute); without it, it turns a fixed step per frame, which crawls when the browser draws slowly.
      controls.autoRotate = live.current.rotate && !hovered && !down;
      controls.autoRotateSpeed = live.current.selected ? 0.35 : 1;
      controls.update(clock.getDelta());
      el.dataset.azimuth = controls.getAzimuthalAngle().toFixed(3); // read by the browser test of the rotation
      if (pointerDirty) {
        pointerDirty = false;
        ray.setFromCamera(ndc, camera);
        const hit = ray.intersectObjects(meshes, false).find((h) => { const id = h.object.userData.id as string; return !(live.current.hidden?.has(id)); });
        const id = (hit?.object.userData.id as string | undefined) ?? null;
        if (id !== hovered) { hovered = id; renderer.domElement.style.cursor = id ? "pointer" : "grab"; live.current.onHover(id); paint(); }
      }
      // Open runs pulse.
      const pulse = 0.5 + 0.5 * Math.sin(now / 320);
      for (const it of items) if (it.n.kind === "process" && live.current.running.has(it.n.id) && !reduce) it.halo.scale.setScalar(it.n.size * (5 + 3 * pulse));
      camDir.copy(camera.position).normalize();
      for (const r of regionEls) place(r.s, r.v, true);
      for (const [id, s] of labelEls) { const it = itemById.get(id); if (it) place(s, it.v, it.n.kind === "process" || it.n.kind === "agent"); }
      renderer.render(scene, camera);
    };
    paint();
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("pointerleave", onLeave);
      for (const it of items) { it.mat.dispose(); it.haloMat.dispose(); it.ring?.material.dispose(); }
      disposables.forEach((d) => d.dispose());
      renderer.dispose(); renderer.domElement.remove();
      labelLayer.replaceChildren();
      api.current = null;
    };
  }, [graph]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={host} className="absolute inset-0 cursor-grab" aria-label="Sphere map of processes, branches and people" role="img" />
      <div ref={labels} className="pointer-events-none absolute inset-0" aria-hidden />
    </div>
  );
}
