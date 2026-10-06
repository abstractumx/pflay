"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { estimate } from "@/lib/data";
import { euro, percent } from "@/lib/format";
import { tripTotals, useTrip } from "@/lib/store";
import { isOpenIncident } from "@/lib/journey";

type Trip = ReturnType<typeof useTrip>;
interface Item { code: string; href: string; label: string; detail: (t: Trip) => string }
interface Sector { code: string; title: string; groups: { label: string; items: Item[] }[] }

// Second nav column: sub-sectors of a sector. Only sectors listed here get one.
const sectors: Record<string, Sector> = {
  "/trips": {
    code: "SEC-02",
    title: "Trips",
    groups: [
      {
        label: "Live",
        items: [
          { code: "CC", href: "/trips", label: "Command center", detail: (t) => `GATE ${t.gate} · ${t.alerts.filter((a) => !a.leaving).length} ALERTS` },
          { code: "IN", href: "/trips/incidents", label: "Incidents", detail: (t) => `${tripTotals(t.nodes, estimate).incidents.length} INCIDENTS · ${t.nodes.filter(isOpenIncident).length} OPEN` },
          { code: "SC", href: "/trips/stay", label: "Stay channel", detail: (t) => `${t.nodes.filter((n) => n.origin === "/trips/stay").length} NODES WRITTEN` },
          { code: "EM", href: "/trips/emergency", label: "Emergency", detail: () => "SOS · LOCAL LINE" },
        ],
      },
      {
        label: "Dossier",
        items: [
          { code: "JT", href: "/trips/journey", label: "Journey timeline", detail: (t) => `${t.nodes.length} NODES` },
          { code: "BK", href: "/trips/bookings", label: "Bookings", detail: () => "BOOKED AT PARTNERS" },
          { code: "CX", href: "/trips/cost", label: "Cost", detail: (t) => { const x = tripTotals(t.nodes, estimate); return `${euro(x.spent)} · ${percent(x.variance)}`; } },
          { code: "EV", href: "/trips/events", label: "Events", detail: (t) => { const n = t.nodes.filter((x) => x.type === "event" && !x.deleted).length; return `${n} EVENT${n === 1 ? "" : "S"}`; } },
          { code: "PK", href: "/trips/pack", label: "Pack", detail: (t) => `${Object.values(t.decl.review).filter((r) => r !== "unreviewed").length}/4 DECLARED REVIEWED` },
          { code: "AR", href: "/trips/archive", label: "Archive", detail: (t) => (t.archived ? "ARCHIVED" : "CLOSE-OUT PENDING") },
        ],
      },
    ],
  },
  "/services": {
    code: "SEC-05",
    title: "Services",
    groups: [
      {
        label: "On trip",
        items: [
          { code: "SV", href: "/services", label: "All services", detail: () => "LAUNDRY · FOOD · 21+" },
          { code: "LD", href: "/services/laundry", label: "Laundry", detail: (t) => { const n = t.nodes.filter((x) => x.origin === "/services/laundry" && !x.deleted).length; return n ? `${n} ORDER${n === 1 ? "" : "S"}` : "NO ORDERS"; } },
          { code: "FD", href: "/services/food", label: "Food", detail: (t) => { const n = t.nodes.filter((x) => x.origin === "/services/food" && !x.deleted).length; return `${n} MEAL${n === 1 ? "" : "S"} LOGGED`; } },
          { code: "21", href: "/services/gaming", label: "Gaming · 21+", detail: () => "ADULTS ONLY" },
        ],
      },
    ],
  },
};

function useSector() {
  const pathname = usePathname();
  const root = Object.keys(sectors).find((href) => pathname === href || pathname.startsWith(`${href}/`));
  // The sector root matches exactly; sub-pages match by prefix.
  const isActive = (href: string) => (href === root ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
  return { sector: root ? sectors[root] : null, isActive };
}

// lg+: column between the sector sidebar and the page.
export function SubNav() {
  const { sector, isActive } = useSector();
  const trip = useTrip();
  if (!sector) return null;

  return (
    <nav aria-label={`${sector.title} sections`} className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col overflow-y-auto border-r border-separator bg-black lg:flex">
      <p className="hud-label flex h-9 shrink-0 items-center border-b border-separator px-4 text-label-2">
        {sector.code} <span className="mx-1.5 text-label-3">{"//"}</span> {sector.title}
      </p>
      {sector.groups.map((g) => (
        <div key={g.label}>
          <p className="hud-label px-4 pb-2 pt-6 text-label-3">{g.label}</p>
          {g.items.map((it) => {
            const active = isActive(it.href);
            return (
              <Link key={it.href} href={it.href} aria-current={active ? "page" : undefined}
                className={`relative flex gap-3 px-4 py-2 transition-colors ${active ? "bg-white/[0.04] text-label" : "text-label-2 hover:bg-white/[0.02] hover:text-label"}`}>
                {active && <span className="absolute inset-y-0 left-0 w-0.5 bg-live" aria-hidden />}
                <span className={`num w-5 pt-0.5 text-[10px] ${active ? "text-live" : "text-label-3"}`}>{it.code}</span>
                <span className="min-w-0">
                  <span className="block font-display text-sm font-semibold uppercase tracking-[0.14em]">{it.label}</span>
                  <span className="block truncate font-mono text-[10px] text-label-3">{it.detail(trip)}</span>
                </span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

// Below lg: the same sections as a scrollable strip above the page.
export function SubNavStrip() {
  const { sector, isActive } = useSector();
  if (!sector) return null;

  return (
    <nav aria-label={`${sector.title} sections`} className="-mx-4 mb-6 flex overflow-x-auto border-b border-separator px-4 sm:-mx-6 sm:px-6 lg:hidden">
      {sector.groups.map((g, gi) => (
        <div key={g.label} className={`flex shrink-0 items-stretch ${gi > 0 ? "ml-3 border-l border-separator pl-3" : ""}`}>
          <span className="hud-label self-center pr-2 text-label-3">{g.label}</span>
          {g.items.map((it) => {
            const active = isActive(it.href);
            return (
              <Link key={it.href} href={it.href} aria-current={active ? "page" : undefined}
                className={`hud-label flex shrink-0 items-center gap-1.5 border-b-2 px-2.5 py-2.5 ${active ? "border-live text-label" : "border-transparent text-label-2 hover:text-label"}`}>
                <span className={active ? "text-live" : "text-label-3"}>{it.code}</span> {it.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
