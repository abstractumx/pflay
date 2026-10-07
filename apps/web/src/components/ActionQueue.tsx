"use client";

import Link from "next/link";
import { SectionLabel, StatusPill } from "@/components/ui";
import { status, tripGaps } from "@/lib/gaps";
import { useTrip } from "@/lib/store";
import { isOpenIncident } from "@/lib/journey";
import { useBookings } from "@/lib/useBookings";
import { useBusiness } from "@/lib/businessStore";
import { currentQuarter } from "@/lib/business";
import { coverage, overdueAll, processes, stateAt } from "@/lib/matrix";
import { lensName, otherLens, useLens, type Lens } from "@/lib/lens";

type Level = "critical" | "watch" | "info";
// `side`: the lens that shows it; unset = both (incidents and partner changes concern the whole trip).
interface Action { id: string; level: Level; label: string; context: string; action?: { label: string; href: string }; detail: string; side?: Lens }

const rank: Record<Level, number> = { critical: 0, watch: 1, info: 2 };
const levelText: Record<Level, string> = { critical: "Now", watch: "Soon", info: "Later" };

// What the traveller still has to do, most urgent first. Derived from the trip's gaps
// (open "todo" items, ranked by the gap's buffer) and the declared sections not yet reviewed (Personal view), the
// branch's plan items and process runs (Business view), and open incidents and partner changes (both).
export default function ActionQueue() {
  const { decl, nodes, business } = useTrip();
  const { lens, setLens } = useLens();
  const { plan, ops } = useBusiness();
  const { data: bookings } = useBookings(); // backend offline → no booking actions, nothing else changes

  const all: Action[] = [
    ...tripGaps.filter((g) => !g.done).flatMap((g) => {
      const st = status(g);
      const level: Level = st === "missed" ? "critical" : st === "tight" ? "watch" : g.current ? "watch" : "info";
      return g.absorb.filter((a) => a.state === "todo").map((a) => ({
        id: `${g.id}-${a.label}`, level, label: a.label, context: `${g.from} → ${g.to} · ${g.window}`, action: a.action, detail: `#gap-${g.id}`, side: "personal" as Lens,
      }));
    }),
    ...(Object.keys(decl.review) as (keyof typeof decl.review)[]).filter((k) => decl.review[k] === "unreviewed").map((k) => ({
      id: `decl-${k}`, level: "watch" as Level, label: `${k[0].toUpperCase()}${k.slice(1)} section not reviewed`, context: "Pack · declared sections",
      action: { label: "Pack inventory", href: "/trips/pack" }, detail: "#phase-rail", side: "personal" as Lens,
    })),
    // Open incidents keep the trip out of a clean archive: resolve them with a disposition.
    ...nodes.filter(isOpenIncident).map((n) => ({
      id: `inc-${n.id}`, level: (n.incident?.severity === "Critical" || n.incident?.severity === "High" ? "critical" : "watch") as Level,
      label: `Resolve: ${n.title}`, context: `Incident · ${n.incident?.state ?? "Open"} · ${n.time}`,
      action: { label: "Incident log", href: `/trips/incidents#incident-${n.id}` }, detail: `/trips/journey#node=${n.id}`,
    })),
    // A partner changed or cancelled a booking: check it and rebook or claim the refund.
    ...(bookings ?? []).filter((b) => b.status === "changed" || b.status === "cancelled").map((b) => ({
      id: `bk-${b.id}`, level: (b.status === "cancelled" ? "critical" : "watch") as Level,
      label: `${b.status === "cancelled" ? "Cancelled" : "Changed"} by ${b.partner_name}: ${b.title}`,
      context: `Booking · ${b.confirmation_code ?? b.partner_ref}`,
      action: { label: "Booking", href: `/trips/bookings/${b.id}` }, detail: `/trips/bookings/${b.id}`,
    })),
    // Business trip: plan items for the visited branch that need attention this quarter.
    ...(business ? plan.filter((i) => i.q === currentQuarter && i.branchId === business.branchId && (i.status === "At risk" || i.status === "Blocked")) : []).map((i) => ({
      id: `biz-${i.id}`, level: (i.status === "Blocked" ? "critical" : "watch") as Level, label: `${i.status}: ${i.title}`,
      context: `Business · ${i.kind} · ${i.q} · ${i.owner}`, action: { label: "Plan item", href: `/business/plan#item=${i.id}` }, detail: "#business", side: "business" as Lens,
    })),
    // Business trip: process runs overdue and process gaps at the visited branch (operating matrix).
    ...(business ? overdueAll(ops, business.branchId).slice(0, 3) : []).map((x) => ({
      id: `run-${x.p.id}`, level: (x.r.daysLate > 7 ? "critical" : "watch") as Level, label: `Overdue ${x.r.daysLate} d: ${x.p.code} ${x.p.title}`,
      context: `Business · ${x.b.city} · process run`, action: { label: "Run it", href: `/business/processes/${x.p.id}#branch=${x.b.id}` }, detail: "#business", side: "business" as Lens,
    })),
    ...(business && coverage(business.branchId, processes, ops).gap ? [{
      id: "gaps", level: "watch" as Level, label: `${coverage(business.branchId, processes, ops).gap} process gaps at this branch`,
      context: `Business · ${processes.filter((p) => stateAt(business.branchId, p.id, ops) === "Gap").map((p) => p.code).join(", ")}`,
      action: { label: "Matrix", href: `/business/matrix#branch=${business.branchId}` }, detail: "#business", side: "business" as Lens,
    }] : []),
  ].sort((a, b) => rank[a.level] - rank[b.level]);
  const actions = all.filter((a) => !a.side || a.side === lens);
  const hidden = all.length - actions.length;

  return (
    <section aria-label="Actions" className="space-y-3">
      <SectionLabel code="03">Actions · {lensName[lens]} · {actions.length} open</SectionLabel>
      {actions.length === 0 ? (
        <p className="glass px-4 py-3 text-sm text-label-2">Nothing to do right now.</p>
      ) : (
        <ol className="glass divide-y divide-separator">
          {actions.map((a, i) => (
            <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5">
              <span className="num w-5 text-[10px] text-label-3">{String(i + 1).padStart(2, "0")}</span>
              <span className="w-16"><StatusPill status={a.level} text={levelText[a.level]} /></span>
              <div className="min-w-0 flex-1">
                <p className={a.level === "critical" ? "font-semibold" : ""}>{a.label}</p>
                <p className="font-mono text-[10px] uppercase text-label-3">{a.context}</p>
              </div>
              {a.action && (a.action.href.startsWith("http") ? (
                <a href={a.action.href} target="_blank" rel="noopener noreferrer" className="hud-label border border-live/40 px-2 py-0.5 text-live hover:bg-live/10">{a.action.label} ↗</a>
              ) : (
                <Link href={a.action.href} className="hud-label border border-line px-2 py-0.5 text-label-2 hover:border-live hover:text-live">{a.action.label}</Link>
              ))}
              <a href={a.detail} className="hud-label text-label-3 hover:text-live">Details ↓</a>
            </li>
          ))}
        </ol>
      )}
      {hidden > 0 && (
        <button onClick={() => setLens(otherLens(lens))} className="hud-label text-label-3 hover:text-live">
          + {hidden} in {lensName[otherLens(lens)]} view →
        </button>
      )}
    </section>
  );
}
