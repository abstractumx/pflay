"use client";

import Link from "next/link";
import { ArrowRight, Dices, UtensilsCrossed, WashingMachine } from "lucide-react";
import { euro } from "@/lib/format";
import { useTrip } from "@/lib/store";

// Services sector index: one card per service, with its live figures from the Journey Timeline.
export default function ServicesHome() {
  const { nodes } = useTrip();
  const live = nodes.filter((n) => !n.deleted);
  const meals = live.filter((n) => n.origin === "/services/food");
  const laundry = live.filter((n) => n.origin === "/services/laundry");
  const services = [
    { href: "/services/laundry", code: "LD", name: "Laundry", Icon: WashingMachine, text: "Hotel laundry, express press or a wash & fold nearby",
      figure: laundry.length ? `${laundry.length} order${laundry.length === 1 ? "" : "s"} · ${euro(laundry.reduce((s, n) => s + (n.amount ?? 0), 0))}` : "No orders" },
    { href: "/services/food", code: "FD", name: "Food", Icon: UtensilsCrossed, text: "Lounge, on board, room service, delivery and restaurants nearby",
      figure: `${meals.length} meal${meals.length === 1 ? "" : "s"} · ${euro(meals.reduce((s, n) => s + (n.amount ?? 0), 0))}` },
    { href: "/services/gaming", code: "21", name: "Gaming · Adults only", Icon: Dices, text: "Legal age, venues, a budget you set and a session log",
      figure: "21+" },
  ];
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
  );
}
