"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartLine, CircleUserRound, Crosshair, Plane, Search, WalletCards } from "lucide-react";
import { HudBar } from "@/components/hud";
import { SubNav, SubNavStrip } from "@/components/SubNav";
import { TripProvider } from "@/lib/store";

const tabs = [
  { href: "/explore", label: "Explore", Icon: Search },
  { href: "/trips", label: "Trips", Icon: Plane },
  { href: "/insights", label: "Insights", Icon: ChartLine },
  { href: "/profile", label: "Profile", Icon: CircleUserRound },
  { href: "/wallet", label: "Wallet", Icon: WalletCards },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <TripProvider>
    <div className="flex min-h-dvh">
      <nav aria-label="Main" className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-separator bg-black md:flex">
        <Link href="/trips" className="flex h-9 items-center gap-2 border-b border-separator px-4">
          <Crosshair size={15} className="text-live" aria-hidden />
          <span className="font-display text-[15px] font-bold uppercase tracking-[0.3em]">Aether</span>
        </Link>
        <p className="hud-label px-4 pb-2 pt-6 text-label-3">Sectors</p>
        <div className="flex flex-col">
          {tabs.map(({ href, label, Icon }, i) => (
            <Link
              key={href}
              href={href}
              aria-current={isActive(href) ? "page" : undefined}
              className={`group relative flex items-center gap-3 px-4 py-2.5 transition-colors ${
                isActive(href) ? "bg-white/[0.04] text-label" : "text-label-2 hover:bg-white/[0.02] hover:text-label"
              }`}
            >
              {isActive(href) && <span className="absolute inset-y-0 left-0 w-0.5 bg-live" aria-hidden />}
              <span className="num w-5 text-[10px] text-label-3">{String(i + 1).padStart(2, "0")}</span>
              <Icon size={15} aria-hidden className={isActive(href) ? "text-live" : ""} />
              <span className="font-display text-sm font-semibold uppercase tracking-[0.18em]">{label}</span>
            </Link>
          ))}
        </div>
        <div className="hud-label mt-auto space-y-1 border-t border-separator px-4 py-4 text-label-3">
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
        {tabs.map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={isActive(href) ? "page" : undefined}
            className={`hud-label flex min-w-14 flex-col items-center gap-1 text-[9px]! ${isActive(href) ? "text-live" : "text-label-2"}`}
          >
            <Icon size={20} aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
    </div>
    </TripProvider>
  );
}
