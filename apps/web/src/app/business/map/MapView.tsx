"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Bot, Building2, Search, User, Workflow, X } from "lucide-react";
import { SectionLabel, StatusPill } from "@/components/ui";
import { branchOf, companyBranches, people } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import type { BizAgent } from "@/lib/agents";
import { cadenceLabel, coverage, functionOf, functions, operationOf, procGlyph, processes, processOf, runInfo, stateAt, triageQueue, ownerAt } from "@/lib/matrix";
import { labelOf } from "@/lib/ops/design/chain";
import { aid, bid, graphFor, hid, pid, relationsOf, type GEdge, type PeopleSteps } from "@/lib/ops/graph";
import { modeLabel } from "@/lib/ops/modes";
import { haptic } from "@/lib/haptics";

// The sphere map page (SEC-06.13, ADR 0016): filters and search above, the 3D sphere, and a panel for the selected
// process, branch, person or agent. The scene loads in the browser only. Deep links: #node=<process id>,
// #branch=<id>, #person=<name>, #agent=<id>.
const SphereMap = dynamic(() => import("./SphereMap"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center hud-label text-label-3">Loading the sphere…</div>,
});

const sel = "border border-line bg-black px-2 py-1.5 font-mono text-sm outline-none focus:border-live";
const chip = (on: boolean) => `hud-label border px-2.5 py-1.5 ${on ? "border-live bg-live/15 text-live" : "border-line text-label-2 hover:text-label"}`;

export default function MapView({ steps, agents }: { steps: PeopleSteps; agents: BizAgent[] }) {
  const { ops, me } = useBusiness();
  const graph = graphFor(agents);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [fly, setFly] = useState<{ id: string; n: number } | null>(null);
  const [fn, setFn] = useState("all");
  const [branch, setBranch] = useState("all");
  const [mine, setMine] = useState(false);
  const [onlyLate, setOnlyLate] = useState(false);
  const [q, setQ] = useState("");
  // Auto-rotate: on, unless the system asks for reduced motion; the button overrides either way.
  const [rotate, setRotate] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => { if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setRotate(false); }, 0);
    return () => clearTimeout(t);
  }, []);

  const focus = useCallback((id: string | null, flyThere = true) => {
    setSelected(id);
    if (id && flyThere) setFly((f) => ({ id, n: (f?.n ?? 0) + 1 }));
    history.replaceState(null, "", id ? `#${id.startsWith("p:") ? "node" : id.startsWith("b:") ? "branch" : id.startsWith("h:") ? "person" : "agent"}=${encodeURIComponent(id.slice(2))}` : window.location.pathname);
  }, []);

  // Deep links.
  useEffect(() => {
    const t = setTimeout(() => {
      const h = new URLSearchParams(window.location.hash.slice(1));
      const node = h.get("node"), b = h.get("branch"), p = h.get("person"), a = h.get("agent");
      const id = node && processes.some((x) => x.id === node) ? pid(node) : b && companyBranches.some((x) => x.id === b) ? bid(b) : p && people.some((x) => x.name === p) ? hid(p) : a ? aid(a) : null;
      if (id && graph.byId.has(id)) focus(id);
    }, 300);
    return () => clearTimeout(t);
  }, [graph, focus]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") focus(null, false); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [focus]);

  const relations = useMemo(() => relationsOf(selected, ops, steps, agents), [selected, ops, steps, agents]);
  const late = useMemo(() => new Set(triageQueue(ops).map((x) => pid(x.p.id))), [ops]);
  const running = useMemo(() => new Set([...ops.open.values()].filter((o) => o.procId).map((o) => pid(o.procId!))), [ops]);
  const myProcs = useMemo(() => new Set(relationsOf(hid(me), ops, steps, agents).filter((e) => e.t.startsWith("p:")).map((e) => e.t)), [me, ops, steps, agents]);
  const branchProcs = useMemo(() => branch === "all" ? null : new Set(relationsOf(bid(branch), ops, steps, agents).filter((e) => e.t.startsWith("p:")).map((e) => e.t)), [branch, ops, steps, agents]);
  const hidden = useMemo(() => {
    if (fn === "all" && branch === "all" && !mine && !onlyLate) return null;
    return new Set(processes.map((p) => pid(p.id)).filter((id) => {
      const p = processOf(id.slice(2));
      return (fn !== "all" && p.fn !== fn) || (branchProcs && !branchProcs.has(id)) || (mine && !myProcs.has(id)) || (onlyLate && !late.has(id));
    }));
  }, [fn, branch, mine, onlyLate, branchProcs, myProcs, late]);
  const shown = processes.length - (hidden?.size ?? 0);

  const matches = q.trim().length < 2 ? [] : graph.nodes.filter((n) => `${n.label} ${n.sub}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8);
  const info = hovered && hovered !== selected ? graph.byId.get(hovered) : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search size={13} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-label-3" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a process, branch, person" aria-label="Search the map"
            onKeyDown={(e) => { if (e.key === "Enter" && matches[0]) { focus(matches[0].id); setQ(""); } }} className={`${sel} w-64 pl-7`} />
          {matches.length > 0 && (
            <ul className="glass absolute left-0 top-full z-20 mt-1 w-80 divide-y divide-separator">
              {matches.map((n) => (
                <li key={n.id}><button onClick={() => { focus(n.id); setQ(""); }} className="block w-full truncate px-3 py-1.5 text-left text-sm hover:bg-white/[0.04]">
                  <span className="num mr-2 text-label-3">{n.kind}</span>{n.label}{n.kind === "process" ? ` · ${n.sub}` : ""}</button></li>
              ))}
            </ul>
          )}
        </div>
        <select value={fn} onChange={(e) => { haptic("selection"); setFn(e.target.value); }} aria-label="Function" className={sel}>
          <option value="all">All functions</option>{functions.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
        <select value={branch} onChange={(e) => { haptic("selection"); setBranch(e.target.value); }} aria-label="Branch" className={sel}>
          <option value="all">All branches</option>{companyBranches.map((b) => <option key={b.id} value={b.id}>{b.city}</option>)}
        </select>
        <button aria-pressed={mine} onClick={() => { haptic("selection"); setMine(!mine); }} className={chip(mine)}>Only {me === "You" ? "my" : `${me}'s`} tasks · {myProcs.size}</button>
        <button aria-pressed={onlyLate} onClick={() => { haptic("selection"); setOnlyLate(!onlyLate); }} className={chip(onlyLate)}>Only late · {late.size}</button>
        <button aria-pressed={rotate} onClick={() => { haptic("selection"); setRotate(!rotate); }} className={chip(rotate)}>{rotate ? "Rotating" : "Rotate"}</button>
        <span className="hud-label ml-auto text-label-3">{shown} of {processes.length} processes · {graph.depends.length} dependencies</span>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_22rem]">
        <div className="glass relative h-[68vh] min-h-[420px]">
          <SphereMap graph={graph} relations={relations} selected={selected} hidden={hidden} late={late} running={running} fly={fly} rotate={rotate}
            onSelect={(id) => { haptic("selection"); focus(id); }} onHover={setHovered} />
          {info && (
            <div className="glass pointer-events-none absolute left-3 top-3 max-w-xs p-2">
              <p className="hud-label text-label-3">{info.kind}</p>
              <p className="text-sm font-semibold">{info.label}{info.kind === "process" ? ` · ${info.sub}` : ""}</p>
              {info.kind !== "process" && <p className="hud-label text-label-3">{info.sub}</p>}
            </div>
          )}
          <Legend />
        </div>
        <aside className="glass max-h-[68vh] min-h-[420px] overflow-y-auto p-3">
          {selected ? <Panel id={selected} relations={relations} steps={steps} agents={agents} graphDepends={graph.depends} onPick={focus} onClose={() => focus(null, false)} />
            : <Intro />}
        </aside>
      </div>
    </div>
  );
}

function Legend() {
  const row = "flex items-center gap-1.5";
  return (
    <div className="hud-label pointer-events-none absolute bottom-2 left-3 right-3 flex flex-wrap gap-x-4 gap-y-1 text-label-3">
      <span className={row}><span className="inline-block size-2 rounded-full bg-accent" />Strategic</span>
      <span className={row}><span className="inline-block size-2 rounded-full bg-live" />Core</span>
      <span className={row}><span className="inline-block size-2 rounded-full bg-info" />Support</span>
      <span className={row}><span className="inline-block size-2 rounded-full bg-carbon" />Enabling</span>
      <span className={row}><span className="inline-block size-2 rounded-full border border-critical" />Late</span>
      <span>Arcs: what a process starts · Inside: branches and people · Outside: agents</span>
    </div>
  );
}

function Intro() {
  return (
    <div className="space-y-3 text-sm text-label-2">
      <SectionLabel>How to read it</SectionLabel>
      <p><Workflow size={13} className="mr-1 inline text-live" aria-hidden />The outer shell is every process, one region per function. An arc means one process&apos;s result starts the other.</p>
      <p><Building2 size={13} className="mr-1 inline text-live" aria-hidden />The globe inside is the world: the seven branches where they are, their people around them.</p>
      <p><Bot size={13} className="mr-1 inline text-live" aria-hidden />Above each region floats that function&apos;s agent.</p>
      <p>Hover to light up a node&apos;s neighbours. Click to focus it: its lines go down to the branches that run it (by state) and to the people who own and approve it. Esc clears.</p>
    </div>
  );
}

function Panel({ id, relations, steps, agents, graphDepends, onPick, onClose }: {
  id: string; relations: GEdge[]; steps: PeopleSteps; agents: BizAgent[]; graphDepends: GEdge[]; onPick: (id: string) => void; onClose: () => void;
}) {
  const { ops } = useBusiness();
  const kind = id.slice(0, 1), key = id.slice(2);
  const Close = <button onClick={onClose} aria-label="Clear selection" className="ml-auto text-label-3 hover:text-label"><X size={14} /></button>;
  const pick = (to: string, label: string, sub?: string) => (
    <button key={to} onClick={() => onPick(to)} className="block w-full truncate py-0.5 text-left text-[13px] hover:text-live">→ {label}{sub ? <span className="text-label-3"> · {sub}</span> : null}</button>
  );

  if (kind === "p") {
    const p = processOf(key), f = functionOf(p.fn), o = operationOf(p.op);
    const up = graphDepends.filter((e) => e.t === id), down = graphDepends.filter((e) => e.s === id);
    const people = relations.filter((e) => e.kind === "owner" || e.kind === "approver");
    const agent = agents.find((a) => a.fn === p.fn);
    return (
      <div className="space-y-3">
        <div className="flex items-start gap-2"><div className="min-w-0"><p className="hud-label text-label-3">{p.code} · {f.name} × {o.name}</p><p className="font-semibold">{p.title}</p></div>{Close}</div>
        <p className="text-xs text-label-2">{p.purpose}</p>
        <p className="hud-label text-label-3">{cadenceLabel[p.cadence]} · owner role {p.owner}{agent ? ` · agent ${agent.id}` : ""}</p>
        <SectionLabel>Starts after · {up.length}</SectionLabel>
        <div>{up.length ? up.map((e) => pick(e.s, processOf(e.s.slice(2)).code, `${processOf(e.s.slice(2)).title} (${labelOf(e.event ?? "")})`)) : <p className="text-xs text-label-3">Its cadence or an outside event</p>}</div>
        <SectionLabel>Starts next · {down.length}</SectionLabel>
        <div>{down.length ? down.map((e) => pick(e.t, processOf(e.t.slice(2)).code, `${processOf(e.t.slice(2)).title} (${labelOf(e.event ?? "")})`)) : <p className="text-xs text-label-3">Ends here</p>}</div>
        <SectionLabel>Branches</SectionLabel>
        <ul className="space-y-1">
          {companyBranches.map((b) => {
            const s = stateAt(b.id, p.id, ops), r = runInfo(b.id, p, ops);
            return (
              <li key={b.id} className="flex items-center gap-2 text-[12px]">
                <button onClick={() => onPick(bid(b.id))} className="w-20 shrink-0 truncate text-left hover:text-live">{b.city}</button>
                <span className="num w-20 shrink-0 whitespace-nowrap text-label-2">{procGlyph[s]} {s}</span>
                <span className="min-w-0 flex-1 truncate text-label-3">{s === "N/A" || s === "Gap" ? "" : ownerAt(b.id, p, s, ops)}</span>
                {r.overdue && <span className="num text-delayed">{r.daysLate} d late</span>}
              </li>
            );
          })}
        </ul>
        <SectionLabel>People · {people.length}</SectionLabel>
        <div>{people.map((e) => pick(e.t, e.t.slice(2), e.kind === "owner" ? "owns" : "approves or does a step"))}</div>
        <SectionLabel>Steps for people · {(steps[p.id] ?? []).length}</SectionLabel>
        <ul className="space-y-0.5">
          {(steps[p.id] ?? []).map((s) => (
            <li key={s.i} className="text-[12px]"><span className="num text-label-3">{s.i + 1}.</span> {s.title} <span className="hud-label text-label-3">· {modeLabel[s.mode]} · {s.role}</span></li>
          ))}
        </ul>
        <p className="hud-label text-label-3">Every other step is the agent&apos;s.</p>
        <div className="flex flex-wrap gap-3 pt-1">
          <Link href={`/business/processes/${p.id}`} className="hud-label text-live">Process sheet →</Link>
          <Link href={`/business/triage#fn=${p.fn}`} className="hud-label text-live">Triage →</Link>
        </div>
      </div>
    );
  }
  if (kind === "b") {
    const b = branchOf(key), cov = coverage(key, processes, ops), late = triageQueue(ops).filter((x) => x.branchId === key);
    const runs = relations.filter((e) => e.kind === "branch");
    return (
      <div className="space-y-3">
        <div className="flex items-start gap-2"><div><p className="hud-label text-label-3">Branch · {b.country}</p><p className="font-semibold">{b.city}</p></div>{Close}</div>
        <div className="flex flex-wrap gap-2"><StatusPill status={b.status === "Operational" ? "onTime" : b.status === "Opening" ? "info" : "watch"} text={b.status} />
          <span className="hud-label text-label-3">{b.headcount} people · coverage {Math.round(cov.score * 100)}% · {cov.gap} gaps</span></div>
        <SectionLabel>People</SectionLabel>
        <div>{relations.filter((e) => e.kind === "member").map((e) => pick(e.t, e.t.slice(2), people.find((x) => x.name === e.t.slice(2))?.role))}</div>
        <SectionLabel>Late here · {late.length}</SectionLabel>
        <div>{late.slice(0, 12).map((x) => pick(pid(x.p.id), x.p.code, `${x.p.title} · ${x.r.daysLate} d`))}</div>
        <SectionLabel>Runs itself · {runs.length}</SectionLabel>
        <p className="text-xs text-label-3">{runs.filter((e) => e.state === "Running").length} running · {runs.filter((e) => e.state === "Partial").length} partial · {runs.filter((e) => e.state === "Gap").length} gaps; the rest HQ runs for it.</p>
        <Link href={`/business/branches#branch=${key}`} className="hud-label text-live">Branch dossier →</Link>
      </div>
    );
  }
  if (kind === "h") {
    const who = people.find((x) => x.name === key);
    const owns = relations.filter((e) => e.kind === "owner"), approves = relations.filter((e) => e.kind === "approver");
    return (
      <div className="space-y-3">
        <div className="flex items-start gap-2"><div><p className="hud-label text-label-3"><User size={11} className="mr-1 inline" aria-hidden />{who?.role} · {who ? branchOf(who.branchId).city : ""}</p><p className="font-semibold">{key}</p></div>{Close}</div>
        <SectionLabel>Owns · {owns.length}</SectionLabel>
        <div>{owns.slice(0, 25).map((e) => pick(e.t, processOf(e.t.slice(2)).code, processOf(e.t.slice(2)).title))}{owns.length > 25 && <p className="text-xs text-label-3">+{owns.length - 25} more</p>}</div>
        <SectionLabel>Approves or does a step · {approves.length}</SectionLabel>
        <div>{approves.slice(0, 25).map((e) => pick(e.t, processOf(e.t.slice(2)).code, processOf(e.t.slice(2)).title))}{approves.length > 25 && <p className="text-xs text-label-3">+{approves.length - 25} more</p>}</div>
        <Link href={`/business/desk#person=${encodeURIComponent(key)}`} className="hud-label text-live">{key}&apos;s desk →</Link>
      </div>
    );
  }
  const ag = agents.find((a) => a.id === key);
  const open = [...ops.open.values()].filter((o) => o.agent === key);
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2"><div><p className="hud-label text-label-3"><Bot size={11} className="mr-1 inline" aria-hidden />Agent · {ag?.fn ? functionOf(ag.fn).name : ""}</p><p className="font-semibold">{key}</p></div>{Close}</div>
      <p className="text-xs text-label-2">Does the agent steps of every {ag?.fn ? functionOf(ag.fn).name : ""} process and prepares the rest for the named people.</p>
      <SectionLabel>Agent runs open · {open.length}</SectionLabel>
      <div>{open.map((o) => pick(pid(o.procId!), processOf(o.procId!).code, branchOf(o.branchId).city))}</div>
      <SectionLabel>Processes · {relations.length}</SectionLabel>
      <div>{relations.slice(0, 30).map((e) => pick(e.t, processOf(e.t.slice(2)).code, processOf(e.t.slice(2)).title))}</div>
    </div>
  );
}
