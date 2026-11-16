"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Briefcase, ChartLine, CircleUserRound, ConciergeBell, Crosshair, GitBranch, Plane, Search, WalletCards } from "lucide-react";
import { HudBar } from "@/components/hud";
import { SubNav, SubNavStrip } from "@/components/SubNav";
import { TripProvider } from "@/lib/store";
import { BusinessProvider } from "@/lib/businessStore";
import RailWatch from "@/components/RailWatch";
import ArtWatch from "@/components/ArtWatch";
import LensSwitch from "@/components/LensSwitch";
import Shelby from "@/components/Shelby";
import { forcedLens, lensName, useLens, type Lens } from "@/lib/lens";
import { useTrip } from "@/lib/store";

const tabs = [
  { href: "/explore", label: "Explore", Icon: Search },
  { href: "/trips", label: "Trips", Icon: Plane },
  { href: "/insights", label: "Insights", Icon: ChartLine },
  { href: "/wallet", label: "Wallet", Icon: WalletCards },
  { href: "/services", label: "Services", Icon: ConciergeBell },
  { href: "/business", label: "Business", Icon: Briefcase, lens: "business" as Lens },
  // SEC-07: how PFLAY itself is built. A local tool: its data comes from `next dev` (lib/dev/view.ts).
  { href: "/development", label: "Development", short: "Dev", Icon: GitBranch },
  // Last: pinned to the bottom of the sidebar, last tab on phones.
  { href: "/profile", label: "Profile", Icon: CircleUserRound, pinned: true },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <TripProvider>
    <BusinessProvider>
    <RailWatch />
    <ArtWatch />
    <LensSync />
    <Shell>{children}</Shell>
    <Shelby />
    </BusinessProvider>
    </TripProvider>
  );
}

// Opening a one-sided page (Business, Gaming, Connect) moves the chosen lens to its side, so it sticks after.
function LensSync() {
  const pathname = usePathname();
  const { lens, setLens } = useTrip();
  const forced = forcedLens(pathname);
  useEffect(() => {
    if (!forced || forced === lens) return;
    const t = setTimeout(() => setLens(forced), 0);
    return () => clearTimeout(t);
  }, [forced, lens, setLens]);
  return null;
}

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { lens } = useLens();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  // Sectors on this side of the lens; numbers stay fixed so a sector keeps its code in both views.
  const shown = tabs.filter((t) => !t.lens || t.lens === lens);

  return (
    <div className="flex min-h-dvh">
      <nav aria-label="Main" className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-separator bg-black md:flex">
        <Link href="/trips" className="flex h-9 items-center gap-2 border-b border-separator px-4">
          <Crosshair size={15} className="text-live" aria-hidden />
          <span className="font-display text-[15px] font-bold uppercase tracking-[0.3em]">PFLAY</span>
        </Link>
        <div className="px-4 pt-4"><LensSwitch /></div>
        <p className="hud-label px-4 pb-2 pt-5 text-label-3">Sectors · {lensName[lens]}</p>
        <div className="flex flex-col">
          {shown.filter((t) => !t.pinned).map((t) => <SectorLink key={t.href} tab={t} n={tabs.indexOf(t) + 1} active={isActive(t.href)} />)}
        </div>
        <div className="mt-auto border-t border-separator py-2">
          {shown.filter((t) => t.pinned).map((t) => <SectorLink key={t.href} tab={t} n={tabs.indexOf(t) + 1} active={isActive(t.href)} />)}
        </div>
        <div className="hud-label space-y-1 border-t border-separator px-4 py-4 text-label-3">
          <p>Build 0.1 · Sample data</p>
          <p className="flex items-center gap-1.5"><span className="size-1.5 bg-on-time" aria-hidden /> All systems nominal</p>
        </div>
      </nav>

      <SubNav />

      <div className="flex min-w-0 flex-1 flex-col">
        <HudBar />
        <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 pb-28 pt-6 sm:px-6 md:pb-12 md:pt-8"><SubNavStrip />{children}</main>
      </div>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 flex justify-around border-t border-separator bg-black/95 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur md:hidden">
        {shown.map(({ href, label, short, Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={isActive(href) ? "page" : undefined}
            className={`hud-label flex min-w-11 flex-col items-center gap-1 text-[9px]! ${isActive(href) ? "text-live" : "text-label-2"}`}
          >
            <Icon size={20} aria-hidden />
            {short ?? label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

function SectorLink({ tab: { href, label, Icon }, n, active }: { tab: (typeof tabs)[number]; n: number; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`group relative flex items-center gap-3 px-4 py-2.5 transition-colors ${
        active ? "bg-white/[0.04] text-label" : "text-label-2 hover:bg-white/[0.02] hover:text-label"
      }`}
    >
      {active && <span className="absolute inset-y-0 left-0 w-0.5 bg-live" aria-hidden />}
      <span className="num w-5 text-[10px] text-label-3">{String(n).padStart(2, "0")}</span>
      <Icon size={15} aria-hidden className={active ? "text-live" : ""} />
      <span className="font-display text-sm font-semibold uppercase tracking-[0.18em]">{label}</span>
    </Link>
  );
}
