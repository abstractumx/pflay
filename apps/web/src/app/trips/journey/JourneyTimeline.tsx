"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownUp, BellPlus, CalendarDays, Check, CloudSun, Contact, CreditCard, Download, GitBranch, Image as ImageIcon,
  Camera, Film, ListChecks, Lock, Map, Mail, Pause, Paperclip, Play, Plus, Timer, Trash2, WalletCards, X, type LucideIcon,
} from "lucide-react";
import { ScrambleText, useNow } from "@/components/hud";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import { buffer, status as gapStatus, tripGaps } from "@/lib/gaps";
import { branches, incidentOf, isSafetyIncident, phaseColor, type AppleLink, type Attachment, type JourneyNode, type NodeType, type PhaseId } from "@/lib/journey";
import { euro, initials } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { inLens, lensName, otherLens, spendSide, useLens } from "@/lib/lens";
import { isConsumption, isCash, ledger, liveWait, rateFor, timeCost, useTrip, type TripType } from "@/lib/store";

type View = "Live" | "Completed" | "Empty";
type Filter = "All" | "Flights" | "Costs" | "Incidents" | "People" | "Events" | "Media";

const filters: Filter[] = ["All", "Flights", "Costs", "Incidents", "People", "Events", "Media"];

export const phaseNames: Record<PhaseId, string> = {
  plan: "Plan", pack: "Pack", preflight: "Pre-flight", flight: "Flight", arrival: "Arrival",
  ontrip: "On trip", prereturn: "Pre-return", return: "Return", close: "Close",
};

const originNames: Record<string, string> = {
  "/trips/pack": "Pack inventory", "/trips/stay": "Stay channel", "/trips/cost": "Cost dashboard",
  "/trips/emergency": "Emergency line", "/trips/events": "Events", "/trips/archive": "Archive", "/trips/journey": "Journey timeline",
};

const matches = (n: JourneyNode, f: Filter) => {
  switch (f) {
    case "All": return true;
    case "Flights": return n.type === "transit";
    case "Costs": return n.type === "expense" || (n.cost ?? 0) !== 0 || (n.amount ?? 0) > 0;
    case "Incidents": return n.type === "incident";
    case "People": return n.type === "encounter";
    case "Events": return n.type === "event";
    case "Media": return !!n.media;
  }
};

const linkIcon: Record<AppleLink, LucideIcon> = {
  Wallet: WalletCards, Calendar: CalendarDays, Contacts: Contact, Photos: ImageIcon, Maps: Map,
  Weather: CloudSun, Reminders: ListChecks, "Apple Pay": CreditCard,
};

const typeLabel: Record<NodeType, string> = {
  transit: "Transit", stay: "Stay", incident: "Incident", encounter: "Encounter",
  expense: "Expense", note: "Note", milestone: "Milestone", event: "Event", status: "Status",
};

// Graph geometry (px): trunk and branch lane x, node centre y within a row.
const TRUNK = 16;
const LANE = 40;
const NODE_Y = 22;

// Journey Timeline: the single record every trip page writes to. Spec: product doc §5.12.
export default function JourneyTimeline() {
  const { nodes, addNode, updateNode, archived, business, pricing: { rates, tripType } } = useTrip();
  // One record for both views: spend from the other side stays on the graph, dimmed.
  const { lens, setLens } = useLens();
  const otherSide = nodes.filter((n) => spendSide(n, business) === otherLens(lens)).length;
  const tcOf = (n: JourneyNode) => ((n.waitMin ?? 0) > 0 ? timeCost(n.waitMin!, rateFor(n, rates, tripType)) : undefined);
  const [viewChoice, setView] = useState<View>("Live");
  const [filter, setFilter] = useState<Filter>("All");
  const [phase, setPhase] = useState<PhaseId | null>(null);
  const [newestFirst, setNewestFirst] = useState(false);
  const [expanded, setExpanded] = useState<string | null>("n4");
  const view: View = archived ? "Completed" : viewChoice;

  // Deep links from other pages: #node=<id>, #phase=<id>, #view=completed
  useEffect(() => {
    const apply = () => {
      const h = window.location.hash;
      const node = h.match(/^#node=([\w-]+)$/)?.[1];
      const ph = h.match(/^#phase=(\w+)$/)?.[1] as PhaseId | undefined;
      if (node) {
        setExpanded(node);
        setTimeout(() => document.getElementById(`node-${node}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
      }
      if (ph && ph in phaseNames) setPhase(ph);
      if (h === "#view=completed") setView("Completed");
    };
    const t = setTimeout(apply, 0);
    window.addEventListener("hashchange", apply);
    return () => { clearTimeout(t); window.removeEventListener("hashchange", apply); };
  }, []);

  const add = (d: NewNodeForm) => {
    haptic("success");
    const spend = d.amount > 0 && (d.type === "expense" || d.type === "incident");
    const id = addNode({
      type: d.type, title: d.title, detail: d.notes || "Added manually from the Now line", place: d.place, coords: "45.6309N 008.7290E",
      source: "You", pending: true, origin: "/trips/journey", manual: true, at: d.time, phase: "preflight",
      attachments: d.attachments, links: d.attachments.length ? ["Photos"] : [],
      ...(d.type === "incident" ? { incident: incidentOf("Other", { payer: d.amount > 0 ? "Traveller" : "Unknown" }) } : {}),
      ...(spend ? { amount: d.amount, cost: d.amount, category: d.type === "expense" ? ("Food" as const) : ("Unexpected" as const) } : {}),
    });
    setExpanded(id);
    setTimeout(() => updateNode(id, { pending: false }), 1800);
  };

  const shown = useMemo(() => {
    const base = view === "Completed" ? nodes.map((n) => ({ ...n, state: "done" as const })) : nodes;
    return newestFirst && view === "Live" ? [...base].reverse() : base;
  }, [nodes, view, newestFirst]);

  const counts = useMemo(
    () => Object.fromEntries(filters.map((f) => [f, nodes.filter((n) => !n.deleted && matches(n, f)).length])) as Record<Filter, number>,
    [nodes],
  );
  const live = nodes.filter((n) => !n.deleted);
  const deletedCount = nodes.length - live.length;
  const costDelta = live.reduce((s, n) => s + (n.cost ?? 0), 0);
  const people = live.filter((n) => n.person);

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
    <TimeRail />
    <div className="min-w-0 space-y-6">
      {archived ? (
        <p className="hud-label flex items-center gap-2 border border-line px-3 py-2 text-label-2">
          <Lock size={12} aria-hidden /> Archived · frozen timeline · read-only except notes and late reward updates
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <span className="hud-label text-label-3">Preview state</span>
          <Segmented options={["Live", "Completed", "Empty"] as const} value={viewChoice} onChange={setView} />
        </div>
      )}

      {view === "Empty" ? (
        <EmptyState />
      ) : (
        <>
          {view === "Completed" ? (
            <Debrief costDelta={costDelta} nodes={nodes.length} />
          ) : (
            <div className="grid grid-cols-2 gap-px border border-line bg-separator sm:grid-cols-5">
              <Total label="Nodes" value={`${live.length}${deletedCount ? ` · ${deletedCount} deleted` : ""}`} />
              <Total label="Branches" value={`${branches.length} merged`} />
              <Total label="Cost Δ" value={`+${euro(costDelta)}`} color="var(--watch)" />
              <Total label="Time Δ" value="+40 min" color="var(--watch)" />
              <Total label="Encounters" value={String(people.length)} />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {filters.map((f) => (
              <button key={f} onClick={() => { haptic("selection"); setFilter(f); }} aria-pressed={filter === f}
                className={`hud-label border px-2.5 py-1.5 transition ${filter === f ? "border-live bg-live/15 text-live" : "border-line text-label-2 hover:text-label"}`}>
                {f} <span className="num text-label-3">{counts[f]}</span>
              </button>
            ))}
            {otherSide > 0 && (
              <button onClick={() => setLens(otherLens(lens))} title={`Switch to the ${lensName[otherLens(lens)]} view`}
                className="hud-label border border-line px-2.5 py-1.5 text-label-3 hover:text-label">
                {lensName[lens]} view · {otherSide} {lensName[otherLens(lens)].toLowerCase()} spend dimmed
              </button>
            )}
            {phase && (
              <button onClick={() => { setPhase(null); history.replaceState(null, "", " "); }}
                className="hud-label inline-flex items-center gap-1.5 border border-live bg-live/15 px-2.5 py-1.5 text-live">
                Phase: {phaseNames[phase]} <X size={11} aria-hidden />
              </button>
            )}
            {view === "Live" && (
              <button onClick={() => setNewestFirst((v) => !v)}
                className="hud-label ml-auto inline-flex items-center gap-1.5 border border-line px-2.5 py-1.5 text-label-2 hover:text-label">
                <ArrowDownUp size={12} aria-hidden /> {newestFirst ? "Newest first" : "Oldest first"}
              </button>
            )}
            {view === "Completed" && (
              <>
                <button onClick={() => window.print()}
                  className="hud-label ml-auto inline-flex items-center gap-1.5 border border-live/50 px-3 py-1.5 text-live">
                  <Download size={12} aria-hidden /> Export PDF
                </button>
                {!archived && (
                  <Link href="/trips/archive#close-out-1" className="hud-label inline-flex items-center gap-1.5 bg-live px-3 py-1.5 font-bold text-black">
                    Archive trip
                  </Link>
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5" aria-label="Phase colors">
            <span className="hud-label text-label-3">Phases</span>
            {(Object.keys(phaseColor) as PhaseId[]).map((id) => {
              const n = live.filter((x) => x.phase === id).length;
              return (
                <button key={id} onClick={() => { haptic("selection"); setPhase(phase === id ? null : id); }} aria-pressed={phase === id} disabled={!n}
                  className={`hud-label inline-flex items-center gap-1.5 disabled:opacity-35 ${phase === id ? "text-label" : "text-label-2 hover:text-label"}`}>
                  <span className="h-2.5 w-4" style={{ background: phaseColor[id] }} aria-hidden />{phaseNames[id]} <span className="num text-label-3">{n}</span>
                </button>
              );
            })}
            <span className="hud-label inline-flex items-center gap-1.5 text-label-2"><span className="h-2.5 w-4 bg-watch" aria-hidden />Deviation</span>
          </div>

          <ol className="glass py-2" aria-label="Journey timeline">
            {shown.map((node, i) => {
              const prev = shown[i - 1];
              const showNow = view === "Live" && prev && prev.state !== node.state;
              const phaseStart = !prev || prev.phase !== node.phase;
              const span = shown.filter((x) => x.phase === node.phase);
              return (
                <Row
                  phaseHeader={phaseStart ? (
                    <PhaseHeader phase={node.phase} count={span.filter((x) => !x.deleted).length}
                      from={span[0].time} to={span[span.length - 1].time} first={i === 0}
                      upcoming={node.state === "upcoming"} />
                  ) : null}
                  key={node.id}
                  node={node}
                  first={i === 0}
                  last={i === shown.length - 1}
                  reversed={newestFirst && view === "Live"}
                  dimmed={!matches(node, filter) || (phase !== null && node.phase !== phase) || !inLens(node, lens, business)}
                  expanded={expanded === node.id}
                  onToggle={() => { haptic("selection"); setExpanded(expanded === node.id ? null : node.id); }}
                  nowLine={showNow ? <NowLine onAdd={add} /> : null}
                  tc={tcOf(node)}
                />
              );
            })}
          </ol>

          {view === "Completed" && <WhoIMet people={people} />}
        </>
      )}
    </div>
    </div>
  );
}

// Left rail: two running totals, never mixed. Time is non-cash and never billed.
function TimeRail() {
  const { nodes, pricing: { rates, tripType }, setTripType, archived, frozen, mountedAt } = useTrip();
  const now = useNow(1000);
  // Once archived, the live airside wait stops at its frozen length.
  const live = ledger(nodes, rates, tripType, archived && frozen ? frozen.waitMin - nodes.reduce((m, n) => m + (n.state === "done" ? n.waitMin ?? 0 : 0), 0) : liveWait(mountedAt, now));
  const totals = archived && frozen ? frozen : live;
  return (
    <aside aria-label="Time cost ledger" className="glass space-y-4 p-4 lg:sticky lg:top-14">
      <p className="hud-label flex items-center gap-1.5 text-label-2"><Timer size={12} aria-hidden /> Time cost ledger</p>
      <div className="space-y-3">
        <LedgerFigure label="Time · non-cash" value={euro(totals.time)} sub={`${totals.waitMin} min of wait and delay`} color="var(--watch)" />
        <LedgerFigure label="Cash" value={euro(totals.cash)} sub="In-trip spend · on the cost dashboard" href="/trips/cost" />
        <div className="border-t border-separator pt-3">
          <LedgerFigure label="Together" value={euro(totals.time + totals.cash)} sub="Awareness, not a charge. Aether never bills time." />
        </div>
      </div>

      {archived ? (
        <p className="hud-label border border-line px-2 py-1.5 text-label-3">Frozen at archive · later rate changes do not apply</p>
      ) : (
        <div className="space-y-2">
          <p className="hud-label text-label-3">Trip type picks the rate</p>
          <div role="radiogroup" aria-label="Trip type" className="flex border border-line p-0.5">
            {(["Work", "Leisure"] as TripType[]).map((t) => (
              <button key={t} role="radio" aria-checked={tripType === t} onClick={() => { haptic("selection"); setTripType(t); }}
                className={`hud-label flex-1 py-1.5 ${tripType === t ? "bg-live/15 text-live" : "text-label-3 hover:text-label"}`}>{t}</button>
            ))}
          </div>
          <p className="font-mono text-[10px] uppercase text-label-3">
            €{rates[tripType]}/h · night 22–07 €{rates.Night}/h · <Link href="/profile#time" className="text-live">Profile rates</Link>
          </p>
        </div>
      )}

      <ul className="space-y-1.5 border-t border-separator pt-3">
        {live.lines.map((l) => (
          <li key={l.label} className="text-xs">
            {l.id ? <Link href={`/trips/journey#node=${l.id}`} className="hover:text-live">{l.label}</Link> : <span>{l.label}</span>}
            <span className="block font-mono text-[10px] uppercase text-label-3">{l.minutes} min × €{l.rate}/h = {euro(l.cost)}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

function LedgerFigure({ label, value, sub, color, href }: { label: string; value: string; sub: string; color?: string; href?: string }) {
  return (
    <div>
      <p className="hud-label text-label-3">{label}</p>
      <p className="num text-2xl" style={{ color }}>{value}</p>
      <p className="text-xs text-label-3">{href ? <Link href={href} className="hover:text-live">{sub}</Link> : sub}</p>
    </div>
  );
}

function Row({ node, first, last, reversed, dimmed, expanded, onToggle, nowLine, tc, phaseHeader }: {
  node: JourneyNode; first: boolean; last: boolean; reversed: boolean; dimmed: boolean;
  expanded: boolean; onToggle: () => void; nowLine: React.ReactNode; tc?: number; phaseHeader: React.ReactNode;
}) {
  const upcoming = node.state === "upcoming";
  const onBranch = node.lane === 1;
  // In reversed order a fork draws like a merge and vice versa.
  const forkHere = reversed ? node.merge : node.fork;
  const mergeHere = reversed ? node.fork : node.merge;
  const detour = node.type === "event" && node.lane === 1 && !node.branch;
  const x = onBranch ? LANE : TRUNK;
  const pc = phaseColor[node.phase];
  const color = node.deleted ? "var(--label-3)" : node.type === "incident" ? "var(--watch)" : pc;

  return (
    <>
      {nowLine}
      {phaseHeader}
      <li id={`node-${node.id}`} className={`grid scroll-mt-24 grid-cols-[4rem_3.5rem_1fr] pr-3 ${dimmed ? "h-3" : ""}`}>
        <div className={`num pt-3.5 text-right text-xs ${upcoming ? "text-label-3" : "text-label-2"} ${dimmed ? "invisible" : ""}`}>
          {node.time}
          {tc !== undefined && <span className="mt-0.5 block text-[10px] text-watch" title="Time cost, non-cash">⏱ {euro(tc)}</span>}
        </div>

        <div className="relative" aria-hidden>
          {/* trunk */}
          <span className="absolute w-0 border-l-2"
            style={{
              left: TRUNK - 1, top: first ? NODE_Y : 0, bottom: last ? undefined : 0, height: last ? NODE_Y : undefined,
              borderColor: upcoming ? `color-mix(in srgb, ${pc} 55%, transparent)` : pc, borderStyle: upcoming ? "dashed" : "solid",
            }} />
          {/* branch lane */}
          {onBranch && !detour && <span className="absolute inset-y-0 w-0 border-l-2 border-watch" style={{ left: LANE - 1 }} />}
          {detour && !dimmed && (
            <svg className="absolute left-0 top-0" width="56" height={NODE_Y * 2}>
              <path d={`M${TRUNK} 0C${TRUNK} 10 ${LANE} 8 ${LANE} ${NODE_Y}C${LANE} ${NODE_Y + 14} ${TRUNK} ${NODE_Y + 12} ${TRUNK} ${NODE_Y * 2}`} fill="none" stroke="var(--watch)" strokeWidth="2" />
            </svg>
          )}
          {forkHere && !dimmed && (
            <>
              <svg className="absolute left-0" style={{ top: NODE_Y }} width="56" height="28">
                <path d={`M${TRUNK} 0C${TRUNK} 18 ${LANE} 10 ${LANE} 28`} fill="none" stroke="var(--watch)" strokeWidth="2" />
              </svg>
              <span className="absolute bottom-0 w-0 border-l-2 border-watch" style={{ left: LANE - 1, top: NODE_Y + 28 }} />
            </>
          )}
          {forkHere && dimmed && <span className="absolute inset-y-0 w-0 border-l-2 border-watch" style={{ left: LANE - 1 }} />}
          {mergeHere && (
            <svg className="absolute left-0 top-0" width="56" height={NODE_Y}>
              <path d={`M${LANE} 0C${LANE} 12 ${TRUNK} 8 ${TRUNK} ${NODE_Y}`} fill="none" stroke="var(--watch)" strokeWidth="2" />
            </svg>
          )}
          {/* marker */}
          {dimmed ? (
            <span className="absolute h-px w-2.5 bg-label-3" style={{ left: x - 5, top: 6 }} />
          ) : (
            <span className="absolute" style={{ left: x - 8, top: NODE_Y - 8 }}>
              <Marker type={node.type} color={color} hollow={upcoming || !!node.deleted} deleted={!!node.deleted} />
            </span>
          )}
        </div>

        {!dimmed && (
          <div className="min-w-0 py-1.5">
            <button onClick={onToggle} aria-expanded={expanded}
              className="flex w-full items-start gap-3 px-2 py-1.5 text-left hover:bg-white/[0.03]">
              <div className="min-w-0 flex-1">
                <p className={`flex flex-wrap items-center gap-2 font-semibold ${upcoming || node.deleted ? "text-label-2" : ""}`}>
                  <span className={node.deleted ? "line-through decoration-critical decoration-2" : ""}><ScrambleText text={node.title} /></span>
                  {node.deleted && <StatusPill status="critical" text={`Deleted ${node.deleted.at}`} />}
                  {node.manual && !node.deleted && <span className="hud-label border border-line px-1 text-label-3">Manual</span>}
                  {node.incident && !node.deleted && (
                    <>
                      <StatusPill status={node.incident.state === "Resolved" ? "onTime" : node.incident.severity === "Critical" || node.incident.severity === "High" ? "critical" : "watch"}
                        text={`${node.incident.kind} · ${node.incident.severity}`} />
                      <StatusPill status={node.incident.state === "Resolved" ? "onTime" : "info"}
                        text={node.incident.state === "Resolved" ? `Resolved · ${node.incident.disposition}` : node.incident.state} />
                    </>
                  )}
                  {(node.attachments?.length ?? 0) > 0 && (
                    <span className="hud-label inline-flex items-center gap-1 text-live"><Paperclip size={11} aria-hidden />{node.attachments!.length}</span>
                  )}
                  <span className="hud-label text-label-3">{typeLabel[node.type]} · {phaseNames[node.phase]}</span>
                  {isConsumption(node) && <span className="hud-label border border-line px-1 text-label-2">Consumption · cash</span>}
                  {node.pending !== undefined && (
                    node.pending
                      ? <StatusPill status="watch" text="Waiting to sync" />
                      : <StatusPill status="onTime" text="Synced · iCloud" />
                  )}
                </p>
                {node.event && !node.deleted && (
                  <p className="font-mono text-[11px] uppercase text-label-2">
                    {node.event.kind === "Custom" ? node.event.custom : node.event.kind} · {node.event.start}–{node.event.end}
                    {node.event.people.length > 0 && ` · with ${node.event.people.join(", ")}`}
                    {node.event.recorded ? ` · ${euro(node.event.recorded)} ${node.event.payer === "You" ? "paid by you" : `paid by ${node.event.payerName ?? "partner"}`}` : ""}
                    {` · ${node.event.planned ? "planned" : "extra"}`}
                  </p>
                )}
                {node.deleted ? (
                  <p className="truncate text-sm text-critical">Reason: {node.deleted.reason}</p>
                ) : (
                  <p className="truncate text-sm text-label-2">{node.detail}</p>
                )}
              </div>
              <div className="shrink-0 text-right">
                {node.cost ? <p className={`num text-sm ${node.deleted ? "text-label-3 line-through" : "text-watch"}`}>+{euro(node.cost)}</p> : null}
                <p className="font-mono text-[10px] uppercase text-label-3">{node.source}</p>
              </div>
            </button>
            {expanded && <NodeDetail node={node} />}
          </div>
        )}
      </li>
    </>
  );
}

function NodeDetail({ node }: { node: JourneyNode }) {
  const [followUp, setFollowUp] = useState(false);
  const { nodes, pricing: { rates, tripType }, updateNode, deleteNode, archived } = useTrip();
  const rate = rateFor(node, rates, tripType);
  const branchCash = node.branch ? nodes.filter((n) => n.branch === node.branch && n.id !== node.id && isCash(n)) : [];
  const branch = branches.find((b) => b.id === node.branch);
  const facts: [string, string][] = [
    ["Local", node.time], ["UTC", node.utc], ["Place", node.place], ["Coords", node.coords],
    ...(node.weather ? [["Weather", node.weather] as [string, string]] : []),
    ["Source", node.source],
    ...(branch ? [["Branch", `${branch.name} · ${branch.status}`] as [string, string]] : []),
    ...(node.cost ? [["Cost Δ", `+${euro(node.cost)}`] as [string, string]] : []),
  ];
  return (
    <div className="mx-2 mb-2 mt-1 space-y-3 border-t border-separator pt-3 motion-safe:animate-[rise_0.25s_ease-out]">
      {node.deleted && (
        <p className="border border-critical/40 bg-critical/5 px-3 py-2 text-sm">
          <span className="hud-label text-critical">Deleted at {node.deleted.at}</span> · {node.deleted.reason}
          <span className="block text-xs text-label-3">Kept as a trace. It no longer counts in totals, costs or the incident log.</span>
        </p>
      )}
      <dl className={`grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4 ${node.deleted ? "opacity-50" : ""}`}>
        {facts.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="hud-label text-label-3">{k}</dt>
            <dd className="truncate font-mono text-xs">{v}</dd>
          </div>
        ))}
      </dl>

      {(node.waitMin ?? 0) > 0 && (
        <div className="space-y-2 border border-watch/30 bg-watch/5 p-3">
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="hud-label text-watch">Time cost · non-cash</span>
            <span className="num text-lg text-watch">{euro(timeCost(node.waitMin!, rate))}</span>
            <span className="font-mono text-[11px] uppercase text-label-2">{node.waitMin} min × €{rate}/h</span>
          </p>
          {(branchCash.length > 0 || (node.amount ?? 0) > 0) && (
            <p className="text-xs text-label-2">
              Split: time stays on this node.{(node.amount ?? 0) > 0 && ` Cash on this node: ${euro(node.amount!)} (fee).`}
              {branchCash.map((c) => (
                <span key={c.id}> Cash on <Link href={`/trips/journey#node=${c.id}`} className="text-live">{c.title}</Link>: {euro(c.amount!)}.</span>
              ))}
            </p>
          )}
          {!archived && (
            <label className="hud-label flex flex-wrap items-center gap-2 text-label-3">
              Rate for this node
              <select value={node.rateOverride === undefined ? "profile" : String(node.rateOverride)}
                onChange={(e) => updateNode(node.id, { rateOverride: e.target.value === "profile" ? undefined : Number(e.target.value) })}
                className="border border-line bg-black px-2 py-1 font-mono text-xs uppercase text-label outline-none focus:border-live">
                <option value="profile">Profile rate (€{rateFor({ time: node.time }, rates, tripType)}/h)</option>
                <option value={rates.Work}>Work €{rates.Work}/h</option>
                <option value={rates.Leisure}>Leisure €{rates.Leisure}/h</option>
                <option value={rates.Night}>Night €{rates.Night}/h</option>
                <option value={0}>No time cost (€0)</option>
              </select>
            </label>
          )}
        </div>
      )}

      {(node.attachments?.length ?? 0) > 0 && <Gallery items={node.attachments!} />}

      {nodes.some((x) => x.statusOf === node.id) && (
        <div className="space-y-1 border border-line p-3">
          <p className="hud-label text-label-3">Status history · not incidents</p>
          {nodes.filter((x) => x.statusOf === node.id).map((x) => (
            <p key={x.id} className="flex items-center gap-3 text-sm">
              <span className="num w-12 text-label-2">{x.time}</span>
              <Link href={`/trips/journey#node=${x.id}`} className="flex-1 hover:text-live">{x.title}</Link>
              <span className="font-mono text-[10px] uppercase text-label-3">{x.source}</span>
            </p>
          ))}
        </div>
      )}

      {node.media?.kind === "photo" && (
        <figure className="relative aspect-[16/7] max-w-md overflow-hidden border border-line"
          style={{ background: "linear-gradient(160deg, #0b2233 0%, #0a0f14 55%, #1a1408 100%)" }}>
          <div className="absolute inset-x-0 bottom-[38%] h-px bg-live/30" />
          <figcaption className="hud-label absolute bottom-2 left-2 text-label-2">{node.media.label}</figcaption>
        </figure>
      )}
      {node.media?.kind === "voice" && <VoiceMemo label={node.media.label} duration={node.media.duration ?? ""} />}

      {node.person && (
        <div className="flex flex-wrap items-center gap-3 border border-line p-3">
          <span className="num grid size-10 place-items-center bg-inset text-xs">{initials(node.person.name)}</span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{node.person.name}</p>
            <p className="text-sm text-label-2">{node.person.role}</p>
            <p className="text-sm">{node.person.context}</p>
          </div>
          <StatusPill status="onTime" text="Matched in Contacts" />
          <button onClick={() => { haptic(followUp ? "selection" : "success"); setFollowUp((v) => !v); }}
            className={`hud-label inline-flex items-center gap-1.5 border px-2.5 py-1.5 ${followUp ? "border-on-time text-on-time" : "border-live/50 text-live"}`}>
            {followUp ? <Check size={12} aria-hidden /> : <BellPlus size={12} aria-hidden />}
            {followUp ? "Reminder set" : "Follow up"}
          </button>
        </div>
      )}

      {node.origin && originNames[node.origin] && node.origin !== "/trips/journey" && (
        <Link href={node.origin} className="hud-label inline-flex items-center gap-1.5 text-live">Written by {originNames[node.origin]} →</Link>
      )}

      {node.type === "incident" && !node.deleted && (
        <Link href={`/trips/incidents#incident-${node.id}`} className="hud-label inline-flex items-center gap-1.5 text-live">Incident log · state, payer, receipts →</Link>
      )}

      {node.type === "incident" && isSafetyIncident(node) && (
        <a href={`/trips/emergency#attach=${node.id}`}
          className="hud-label inline-flex items-center gap-1.5 border border-critical/60 bg-critical/10 px-2.5 py-1.5 text-critical hover:bg-critical/20">
          Emergency line · attach this node and the pack diff
        </a>
      )}

      {node.manual && !node.deleted && !archived && <DeleteNode onDelete={(reason) => { haptic("warning"); deleteNode(node.id, reason); }} />}

      {node.links.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="hud-label text-label-3">Linked</span>
          {node.links.map((l) => {
            const Icon = linkIcon[l];
            return (
              l === "Wallet" ? (
                <Link key={l} href="/wallet" className="hud-label inline-flex items-center gap-1 border border-line px-2 py-1 text-label-2 hover:border-live hover:text-live">
                  <Icon size={12} aria-hidden /> {l}
                </Link>
              ) : (
                <span key={l} className="hud-label inline-flex items-center gap-1 border border-line px-2 py-1 text-label-2">
                  <Icon size={12} aria-hidden /> {l}
                </span>
              )
            );
          })}
        </div>
      )}
    </div>
  );
}

const bars = [6, 14, 9, 18, 12, 20, 8, 15, 11, 17, 7, 13, 19, 10, 16, 6, 12, 18, 9, 14];

function VoiceMemo({ label, duration }: { label: string; duration: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <div className="flex max-w-md items-center gap-3 border border-line p-2.5">
      <button onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause" : "Play"}
        className="grid size-8 shrink-0 place-items-center bg-live text-black">
        {playing ? <Pause size={14} /> : <Play size={14} />}
      </button>
      <div className="flex h-6 flex-1 items-center gap-[3px]" aria-hidden>
        {bars.map((h, i) => (
          <span key={i} className={`w-[3px] bg-live/70 ${playing ? "motion-safe:animate-pulse" : ""}`}
            style={{ height: h, animationDelay: `${i * 60}ms` }} />
        ))}
      </div>
      <span className="hud-label text-label-2">{label} · <span className="num">{duration}</span></span>
    </div>
  );
}

function NowLine({ onAdd }: { onAdd: (d: NewNodeForm) => void }) {
  const [open, setOpen] = useState(false);
  const now = useNow(1000);
  const [start, setStart] = useState<number | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setStart(Date.now()), 0);
    return () => clearTimeout(t);
  }, []);
  const gap = tripGaps.find((g) => g.current)!;
  const secs = Math.max(0, gap.minutesLeft * 60 - (now && start ? (now.getTime() - start) / 1000 : 0));
  const left = Math.floor(secs / 60);
  const st = gapStatus(gap, left);
  return (
    <>
      {/* Always on screen: pinned under the HUD bar once scrolled past, to the viewport bottom before it is reached. */}
      <li className="sticky top-9 bottom-0 z-20 grid grid-cols-[4rem_3.5rem_1fr] items-center border-y border-live/30 bg-black/95 py-1 pr-3 backdrop-blur">

        <span className="hud-label text-right text-live">Now</span>
        <span className="relative h-6" aria-hidden>
          <span className="absolute inset-y-0 w-0 border-l-2 border-live" style={{ left: TRUNK - 1 }} />
          <span className="absolute size-4 rounded-full border-2 border-live bg-black" style={{ left: TRUNK - 8, top: 4 }} />
          <span className="absolute size-4 rounded-full bg-live/40 motion-safe:animate-[ping-soft_1.6s_ease-out_infinite]" style={{ left: TRUNK - 8, top: 4 }} />
        </span>
        <div className="flex items-center gap-3">
          <span className="h-px flex-1 bg-live/50" />
          <Link href="/trips" className="hud-label hidden border border-line px-2 py-1 text-label-2 hover:text-live sm:inline">
            Free time to {gap.to}: <span className="num text-live">{String(Math.floor(secs / 3600)).padStart(2, "0")}:{String(Math.floor((secs % 3600) / 60)).padStart(2, "0")}:{String(Math.floor(secs % 60)).padStart(2, "0")}</span> · buffer {buffer(gap, left)} min · {st}
          </Link>
          <button onClick={() => { haptic("selection"); setOpen((o) => !o); }} aria-expanded={open} aria-controls="add-node-form"
            className={`hud-label inline-flex items-center gap-1 border px-2 py-1 ${open ? "border-live bg-live/15 text-live" : "border-live/50 text-live hover:bg-live/10"}`}>
            {open ? <X size={12} aria-hidden /> : <Plus size={12} aria-hidden />} {open ? "Close" : "Add node"}
          </button>
        </div>
      </li>
      {open && (
        <li className="py-1 pl-[7.5rem] pr-3">
          <AddNodeForm onCancel={() => setOpen(false)} onSave={(d) => { onAdd(d); setOpen(false); }} />
        </li>
      )}
    </>
  );
}

export interface NewNodeForm {
  type: NodeType; title: string; notes: string; time: string; place: string; amount: number; attachments: Attachment[];
}

const addTypes: NodeType[] = ["note", "expense", "encounter", "incident", "milestone", "transit"];

function AddNodeForm({ onSave, onCancel }: { onSave: (d: NewNodeForm) => void; onCancel: () => void }) {
  const { clockNow } = useTrip();
  const [type, setType] = useState<NodeType>("note");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [time, setTime] = useState(() => clockNow());
  const [place, setPlace] = useState("Lounge Pergolesi · Malpensa T1");
  const [amount, setAmount] = useState(0);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const counter = useRef(0);

  const pick = (list: FileList | null) => {
    if (!list) return;
    const added = [...list].filter((f) => f.type.startsWith("image/") || f.type.startsWith("video/")).map((f): Attachment => {
      counter.current += 1;
      return { id: `a${Date.now()}-${counter.current}`, kind: f.type.startsWith("video/") ? "video" : "photo", name: f.name, url: URL.createObjectURL(f), size: f.size };
    });
    setFiles((l) => [...l, ...added]);
  };

  const save = () => {
    if (title.trim().length < 2) return setError("Give the node a title.");
    if (!/^\d\d:\d\d$/.test(time)) return setError("Time must be HH:MM.");
    if (time > clockNow()) return setError(`Log what already happened: ${clockNow()} or earlier. Future steps belong in Plan.`);
    onSave({ type, title: title.trim(), notes: notes.trim(), time, place: place.trim() || "Unknown place", amount, attachments: files });
  };

  return (
    <form id="add-node-form" onSubmit={(e) => { e.preventDefault(); save(); }} className="glass live space-y-3 p-4" aria-label="Add a node">
      <p className="hud-label text-live">New node · manual · syncs to iCloud</p>
      <div role="radiogroup" aria-label="Node type" className="flex flex-wrap gap-1.5">
        {addTypes.map((t) => (
          <button key={t} type="button" role="radio" aria-checked={type === t} onClick={() => setType(t)}
            className={`hud-label inline-flex items-center gap-1.5 border px-2 py-1 ${type === t ? "border-live bg-live/15 text-live" : "border-line text-label-2"}`}>
            <Marker type={t} color={type === t ? "var(--live)" : "var(--label-2)"} /> {typeLabel[t]}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_7rem]">
        <Field label="Title">
          <input value={title} onChange={(e) => { setTitle(e.target.value); setError(null); }} placeholder="What happened?" autoFocus
            className="w-full border border-line bg-black px-3 py-2 text-sm outline-none focus:border-live" />
        </Field>
        <Field label="Time (local)">
          <input type="time" value={time} onChange={(e) => { setTime(e.target.value); setError(null); }}
            className="num w-full border border-line bg-black px-2 py-2 text-sm outline-none focus:border-live [color-scheme:dark]" />
        </Field>
      </div>
      <Field label="Notes">
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Details, who, why, what it changes"
          className="w-full resize-y border border-line bg-black px-3 py-2 text-sm outline-none focus:border-live" />
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_8rem]">
        <Field label="Place">
          <input value={place} onChange={(e) => setPlace(e.target.value)}
            className="w-full border border-line bg-black px-3 py-2 text-sm outline-none focus:border-live" />
        </Field>
        {(type === "expense" || type === "incident") && (
          <Field label="Amount €">
            <input type="number" min={0} step="0.5" value={amount} onChange={(e) => setAmount(Number(e.target.value))}
              className="num w-full border border-line bg-black px-2 py-2 text-sm outline-none focus:border-live" />
          </Field>
        )}
      </div>

      <div className="space-y-2">
        <label className="hud-label inline-flex cursor-pointer items-center gap-1.5 border border-live/50 px-2.5 py-1.5 text-live hover:bg-live/10">
          <Camera size={12} aria-hidden /> Attach photos / videos
          <input type="file" accept="image/*,video/*" multiple className="sr-only" onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
        </label>
        <span className="ml-2 text-xs text-label-3">On iPhone: Photo Library, Take Photo or Video, or Files.</span>
        {files.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {files.map((f) => (
              <li key={f.id} className="relative">
                <Thumb item={f} />
                <button type="button" onClick={() => { URL.revokeObjectURL(f.url); setFiles((l) => l.filter((x) => x.id !== f.id)); }}
                  aria-label={`Remove ${f.name}`} className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center bg-black text-label-2 ring-1 ring-line hover:text-critical">
                  <X size={11} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {error && <p role="alert" className="text-sm text-critical">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="hud-label bg-live px-3 py-2 font-bold text-black">Add to timeline</button>
        <button type="button" onClick={onCancel} className="hud-label border border-line px-3 py-2 text-label-2">Cancel</button>
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="hud-label text-label-3">{label}</span>
      {children}
    </label>
  );
}

function Thumb({ item, large }: { item: Attachment; large?: boolean }) {
  const size = large ? "h-40 w-56" : "h-16 w-20";
  return item.kind === "video" ? (
    <span className={`relative block ${size} overflow-hidden border border-line bg-inset`}>
      <video src={item.url} className="h-full w-full object-cover" muted playsInline preload="metadata" />
      <Film size={12} className="absolute bottom-1 left-1 text-white" aria-hidden />
    </span>
  ) : (
    // eslint-disable-next-line @next/next/no-img-element -- local object URL, never optimized by next/image
    <img src={item.url} alt={item.name} className={`${size} border border-line object-cover`} />
  );
}

function Gallery({ items }: { items: Attachment[] }) {
  const [open, setOpen] = useState<Attachment | null>(null);
  return (
    <div className="space-y-2">
      <p className="hud-label flex items-center gap-1.5 text-label-3"><Paperclip size={11} aria-hidden /> Attachments · {items.length}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((a) => (
          <button key={a.id} onClick={() => setOpen(a)} aria-label={`Open ${a.name}`}><Thumb item={a} large /></button>
        ))}
      </div>
      {open && (
        <div role="dialog" aria-label={open.name} className="space-y-2 border border-line p-2">
          {open.kind === "video"
            ? <video src={open.url} controls playsInline className="max-h-96 w-full bg-black" />
            // eslint-disable-next-line @next/next/no-img-element -- local object URL
            : <img src={open.url} alt={open.name} className="max-h-96 w-full object-contain" />}
          <p className="flex items-center justify-between font-mono text-[11px] uppercase text-label-3">
            {open.name} · {(open.size / 1_000_000).toFixed(1)} MB
            <button onClick={() => setOpen(null)} className="hud-label text-label-2 hover:text-label">Close</button>
          </p>
        </div>
      )}
    </div>
  );
}

const deleteReasons = ["Added by mistake", "Duplicate", "Wrong time or place", "Merged into another node"];

function DeleteNode({ onDelete }: { onDelete: (reason: string) => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="hud-label inline-flex items-center gap-1.5 border border-critical/50 px-2.5 py-1.5 text-critical hover:bg-critical/10">
        <Trash2 size={12} aria-hidden /> Delete node
      </button>
    );
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (reason.trim().length >= 3) onDelete(reason.trim()); }}
      className="space-y-2 border border-critical/40 bg-critical/5 p-3" aria-label="Delete node">
      <p className="text-sm">Why are you deleting it? The node stays on the timeline, struck through, with this reason.</p>
      <div className="flex flex-wrap gap-1.5">
        {deleteReasons.map((r) => (
          <button key={r} type="button" onClick={() => setReason(r)} aria-pressed={reason === r}
            className={`hud-label border px-2 py-1 ${reason === r ? "border-critical text-critical" : "border-line text-label-2"}`}>{r}</button>
        ))}
      </div>
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Or write the reason" aria-label="Reason"
        className="w-full border border-line bg-black px-3 py-2 text-sm outline-none focus:border-critical" />
      <div className="flex gap-2">
        <button type="submit" disabled={reason.trim().length < 3} className="hud-label bg-critical px-3 py-2 font-bold text-black disabled:opacity-40">Delete with reason</button>
        <button type="button" onClick={() => { setOpen(false); setReason(""); }} className="hud-label border border-line px-3 py-2 text-label-2">Cancel</button>
      </div>
    </form>
  );
}

function PhaseHeader({ phase, count, from, to, first, upcoming }: { phase: PhaseId; count: number; from: string; to: string; first: boolean; upcoming: boolean }) {
  const c = phaseColor[phase];
  return (
    <li className="grid grid-cols-[4rem_3.5rem_1fr] items-center pr-3" aria-label={`Phase ${phaseNames[phase]}`}>
      <span />
      <span className="relative h-8" aria-hidden>
        {!first && <span className="absolute inset-y-0 w-0 border-l-2" style={{ left: TRUNK - 1, borderColor: c, borderStyle: upcoming ? "dashed" : "solid" }} />}
        <span className="absolute size-3 rotate-45" style={{ left: TRUNK - 6, top: 10, background: c }} />
      </span>
      <p className="flex items-center gap-3 border-l-2 pl-3" style={{ borderColor: c }}>
        <span className="hud-label font-bold" style={{ color: c }}>{phaseNames[phase]}</span>
        <span className="font-mono text-[10px] uppercase text-label-3">{count} nodes · {from} → {to}</span>
        <span className="h-px flex-1" style={{ background: `color-mix(in srgb, ${c} 35%, transparent)` }} />
      </p>
    </li>
  );
}

function Marker({ type, color, hollow, deleted }: { type: NodeType; color: string; hollow?: boolean; deleted?: boolean }) {
  const fill = hollow ? "#000" : color;
  const stroke = color;
  const p = { fill, stroke, strokeWidth: hollow ? 1.5 : 0 };
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      {type === "transit" && <circle cx="8" cy="8" r="5.5" {...p} />}
      {type === "stay" && <rect x="2.5" y="2.5" width="11" height="11" {...p} />}
      {type === "incident" && <polygon points="8,0.5 15.5,8 8,15.5 0.5,8" {...p} />}
      {type === "expense" && <polygon points="8,1.5 14.5,13.5 1.5,13.5" {...p} />}
      {type === "note" && <polygon points="1.5,2.5 14.5,2.5 8,14.5" {...p} />}
      {type === "milestone" && <rect x="0.5" y="5.5" width="15" height="5" {...p} />}
      {type === "status" && <circle cx="8" cy="8" r="4" fill="#000" stroke={color} strokeWidth="2" />}
      {type === "event" && <polygon points="8,0.8 10.1,5.6 15.3,6 11.3,9.4 12.6,14.6 8,11.8 3.4,14.6 4.7,9.4 0.7,6 5.9,5.6" {...p} />}
      {type === "encounter" && (
        <>
          <circle cx="8" cy="5" r="3.5" {...p} />
          <path d="M2 15.5a6 5.5 0 0 1 12 0z" {...p} />
        </>
      )}
      {deleted && <path d="M2 2L14 14M14 2L2 14" stroke="var(--critical)" strokeWidth="2" />}
    </svg>
  );
}

function Total({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="bg-black px-4 py-3">
      <p className="hud-label text-label-3">{label}</p>
      <p className="num text-lg" style={{ color }}>{value}</p>
    </div>
  );
}

function Debrief({ costDelta, nodes }: { costDelta: number; nodes: number }) {
  return (
    <Card live className="grid grid-cols-1 gap-4 sm:grid-cols-[auto_1fr]">
      <div className="relative grid size-28 place-items-center">
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r="44" fill="none" stroke="var(--separator)" strokeWidth="6" />
          <circle cx="50" cy="50" r="44" fill="none" stroke="var(--live)" strokeWidth="6" strokeDasharray={`${0.82 * 276.5} 276.5`}
            className="motion-safe:animate-[fill_1s_ease-out]" />
        </svg>
        <div className="text-center">
          <p className="num text-3xl">82</p>
          <p className="hud-label text-label-3">Score</p>
        </div>
      </div>
      <div className="space-y-2">
        <p className="hud-label text-label-2">Debrief · Trip complete</p>
        <p className="font-display text-2xl font-semibold uppercase tracking-wide">
          1 deviation · +40 min · +{euro(costDelta)}
        </p>
        <p className="text-label-2">{nodes} nodes recorded. Biggest cost: the shuttle delay branch (+€47). Next time: take the 07:50 shuttle to keep a 3-hour buffer.</p>
        <p className="hud-label text-label-3">Would you do this again?</p>
        <div className="flex gap-2">
          {["Yes", "With changes", "No"].map((a) => (
            <button key={a} onClick={() => haptic("selection")} className="hud-label border border-line px-3 py-1.5 text-label-2 hover:border-live hover:text-live">{a}</button>
          ))}
        </div>
      </div>
    </Card>
  );
}

function WhoIMet({ people }: { people: JourneyNode[] }) {
  return (
    <section className="space-y-3">
      <SectionLabel>Who I met</SectionLabel>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {people.map((n) => (
          <Card key={n.id} className="flex items-center gap-3">
            <span className="num grid size-10 place-items-center bg-inset text-xs">{initials(n.person!.name)}</span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{n.person!.name}</p>
              <p className="truncate text-sm text-label-2">{n.place} · {n.time}</p>
            </div>
            <span className="hud-label inline-flex items-center gap-1 text-live"><BellPlus size={12} aria-hidden /> Follow up</span>
          </Card>
        ))}
      </div>
    </section>
  );
}

function EmptyState() {
  const actions: [LucideIcon, string][] = [[Mail, "Import from email"], [CalendarDays, "Add from Calendar"], [GitBranch, "Plan in Explore"]];
  return (
    <Card className="grid grid-cols-[3.5rem_1fr] gap-2 py-8">
      <div className="relative" aria-hidden>
        <span className="absolute inset-y-0 w-0 border-l-2 border-dashed border-label-3" style={{ left: TRUNK - 1 }} />
        <span className="absolute size-4 rounded-full border-2 border-dashed border-live bg-black" style={{ left: TRUNK - 8, top: 8 }} />
      </div>
      <div className="space-y-4 pb-10">
        <p className="font-display text-2xl font-semibold uppercase tracking-wide">Your first trip starts here</p>
        <p className="max-w-lg text-label-2">Every trip becomes a permanent record: the plan as a trunk, every deviation as a branch, every moment as a node.</p>
        <div className="flex flex-wrap gap-2">
          {actions.map(([Icon, label]) => (
            <button key={label} className="hud-label inline-flex items-center gap-1.5 border border-live/50 px-3 py-2 text-live hover:bg-live/10">
              <Icon size={13} aria-hidden /> {label}
            </button>
          ))}
        </div>
      </div>
    </Card>
  );
}

function Segmented<T extends string>({ options, value, onChange }: { options: readonly T[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" className="flex border border-line p-0.5">
      {options.map((o) => (
        <button key={o} role="radio" aria-checked={value === o} onClick={() => { haptic("selection"); onChange(o); }}
          className={`hud-label px-3 py-1.5 ${value === o ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>
          {o}
        </button>
      ))}
    </div>
  );
}
