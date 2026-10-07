"use client";

import Link from "next/link";
import { ArrowRight, Dices, HeartHandshake, Palette, UtensilsCrossed, WashingMachine } from "lucide-react";
import { euro } from "@/lib/format";
import { useTrip } from "@/lib/store";
import { lensName, spendSide, useLens, type Lens } from "@/lib/lens";

// Services sector index: one card per service, with its live figures from the Journey Timeline.
// Business view: company-paid orders only, and no Gaming or Connect (always personal).
export default function ServicesHome() {
  const { nodes, business } = useTrip();
  const { lens } = useLens();
  const live = nodes.filter((n) => !n.deleted && (spendSide(n, business) ?? lens) === lens);
  const meals = live.filter((n) => n.origin === "/services/food");
  const laundry = live.filter((n) => n.origin === "/services/laundry");
  const services = [
    { href: "/services/laundry", code: "LD", name: "Laundry", Icon: WashingMachine, text: "Hotel laundry, express press or a wash & fold nearby",
      figure: laundry.length ? `${laundry.length} order${laundry.length === 1 ? "" : "s"} · ${euro(laundry.reduce((s, n) => s + (n.amount ?? 0), 0))}` : "No orders" },
    { href: "/services/food", code: "FD", name: "Food", Icon: UtensilsCrossed, text: "Lounge, on board, room service, delivery and restaurants nearby",
      figure: `${meals.length} meal${meals.length === 1 ? "" : "s"} · ${euro(meals.reduce((s, n) => s + (n.amount ?? 0), 0))}` },
    { href: "/services/art", code: "AT", name: "Art", Icon: Palette, text: "Galleries and fairs nearby, bought at the gallery, carried or shipped home",
      figure: (() => { const art = live.filter((n) => n.origin === "/services/art" && n.type === "expense"); return art.length ? `${art.length} piece${art.length === 1 ? "" : "s"} · ${euro(art.reduce((s, n) => s + (n.amount ?? 0), 0))}` : "Nothing bought"; })() },
    { href: "/services/gaming", lens: "personal" as Lens, code: "21", name: "Gaming · Adults only", Icon: Dices, text: "Legal age, venues, a budget you set and a session log",
      figure: "21+" },
    { href: "/services/connect", lens: "personal" as Lens, code: "18", name: "Connect · 18+", Icon: HeartHandshake, text: "Meet travellers whose trips overlap with yours, opt-in, with a safety plan",
      figure: (() => { const n = live.filter((x) => x.origin === "/services/connect").length; return n ? `${n} meet-up${n === 1 ? "" : "s"} planned` : "Off until you opt in"; })() },
  ].filter((x) => !("lens" in x) || x.lens === lens);
  return (
    <>
    <p className="hud-label mb-3 text-label-3">
      {lensName[lens]} view · {lens === "business" ? `company-paid orders${business ? ` on ${business.costCenter}` : " · trip not tagged business"} · Gaming and Connect are personal only` : "orders paid personally"}
    </p>
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {services.map(({ href, code, name, Icon, text, figure }) => (
        <li key={href}>
          <Link href={href} className="glass group flex h-full flex-col gap-3 p-4 transition-colors hover:bg-white/[0.035]">
            <span className="hud-label flex items-center gap-2 text-label-2">
              <Icon size={14} className="text-live" aria-hidden /> <span className="text-label-3">{code}</span> {name}
              <ArrowRight size={13} className="ml-auto text-label-3 group-hover:text-live" aria-hidden />
            </span>
            <p className="text-sm text-label-2">{text}</p>
            <p className="num mt-auto text-lg uppercase">{figure}</p>
          </Link>
        </li>
      ))}
    </ul>
    </>
  );
}
