"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { useTrip } from "@/lib/store";
import { useBusiness } from "@/lib/businessStore";
import { lensName, useLens } from "@/lib/lens";
import { sectorIn, sectors } from "@/lib/sectors";
import { useDevBoard } from "@/lib/dev/useDevBoard";

// The location hash, kept in sync (hash links and pages that set it fire hashchange).
const onHash = (cb: () => void) => { window.addEventListener("hashchange", cb); return () => window.removeEventListener("hashchange", cb); };
const useLocationHash = () => useSyncExternalStore(onHash, () => window.location.hash, () => "");

function useSector() {
  const pathname = usePathname();
  const hash = useLocationHash();
  const { lens } = useLens();
  // Only sectors with a second column; the Command Center's hub (Oculus) shows the others.
  const root = Object.keys(sectors).find((href) => sectors[href].column !== false && (pathname === href || pathname.startsWith(`${href}/`)));
  // The sector root matches exactly; sub-pages match by prefix; hash items match the page and the hash.
  const isActive = (href: string) => {
    const [path, h] = href.split("#");
    if (h !== undefined) return pathname === path && hash === `#${h}`;
    return href === root ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  };
  return { sector: root ? sectorIn(sectors[root], lens) : null, isActive, lens };
}

// lg+: column between the sector sidebar and the page.
export function SubNav() {
  const { sector, isActive, lens } = useSector();
  const trip = useTrip();
  const biz = useBusiness();
  // The Development board is polled only while its sector is open.
  const dev = useDevBoard(sector?.code === "SEC-07").data;
  if (!sector) return null;

  return (
    <nav aria-label={`${sector.title} sections`} className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col overflow-y-auto border-r border-separator bg-black lg:flex">
      <p className="hud-label flex h-9 shrink-0 items-center whitespace-nowrap border-b border-separator px-4 text-label-2">
        {sector.code} <span className="mx-1.5 text-label-3">{"//"}</span> {sector.title}
        <span className="ml-auto pl-2 text-live">{lensName[lens]}</span>
      </p>
      {sector.groups.map((g) => (
        <div key={g.label}>
          <p className="hud-label px-4 pb-2 pt-6 text-label-3">{g.label}</p>
          {g.items.map((it) => {
            const active = isActive(it.href);
            const Tag = sector.hashNav ? "a" : Link;
            return (
              <Tag key={it.href} href={sector.hashNav ? `#${it.href.split("#")[1]}` : it.href} aria-current={active ? "page" : undefined}
                className={`relative flex gap-3 px-4 py-2 transition-colors ${active ? "bg-white/[0.04] text-label" : "text-label-2 hover:bg-white/[0.02] hover:text-label"}`}>
                {active && <span className="absolute inset-y-0 left-0 w-0.5 bg-live" aria-hidden />}
                <span className={`num w-5 pt-0.5 text-[10px] ${active ? "text-live" : "text-label-3"}`}>{it.code}</span>
                <span className="min-w-0">
                  <span className="block font-display text-sm font-semibold uppercase tracking-[0.14em]">{it.label}</span>
                  <span className="block truncate font-mono text-[10px] text-label-3">{it.detail(trip, biz, lens, dev)}</span>
                </span>
              </Tag>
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
  if (!sector || sector.hashNav) return null;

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
