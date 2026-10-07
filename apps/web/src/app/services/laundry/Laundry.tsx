"use client";

import { useState } from "react";
import { MapPin, Minus, Plus, WashingMachine } from "lucide-react";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import { euro } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { EXPRESS, itemPrice, KG_MIN, KG_PRICE, launderable, laundryOptions, laundryQuote, type LaundryOptionId } from "@/lib/laundry";
import { appleMaps, places } from "@/lib/schedule";
import { useTrip } from "@/lib/store";
import CompanyPaid from "@/components/CompanyPaid";

// Laundry: pick clothes from the pack inventory, choose a service, send the order.
// The order is an expense node (category Services) on the Journey Timeline.
export default function Laundry() {
  const { nodes, addNode, currentPhase, archived } = useTrip();
  const [optionId, setOptionId] = useState<LaundryOptionId>("hotel");
  const [picked, setPicked] = useState<Record<string, number>>({});
  const option = laundryOptions.find((o) => o.id === optionId)!;
  const quote = laundryQuote(optionId, picked);
  const orders = nodes.filter((n) => n.origin === "/services/laundry");

  const step = (name: string, max: number, d: number) => {
    haptic("selection");
    setPicked((p) => ({ ...p, [name]: Math.min(max, Math.max(0, (p[name] ?? 0) + d)) }));
  };

  const send = () => {
    if (!quote.count) return;
    haptic("success");
    const list = Object.entries(picked).filter(([, q]) => q > 0).map(([n, q]) => `${q}× ${n}`).join(", ");
    const hotel = optionId !== "washfold";
    addNode({
      type: "expense", title: `Laundry · ${option.name} · ${quote.count} item${quote.count === 1 ? "" : "s"}`,
      detail: `${list} · ${option.turnaround} · ${option.billed}${hotel ? " · request sent to the front desk" : ""}`,
      place: option.provider, coords: hotel ? "40.7197N 074.0100W" : "Maps pin", source: "Services · Laundry",
      origin: "/services/laundry", amount: quote.total, category: "Services", phase: currentPhase,
    });
    setPicked({});
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_1fr]">
      <div className="space-y-6">
        <section className="space-y-2">
          <SectionLabel code="01">Service</SectionLabel>
          <div role="radiogroup" aria-label="Laundry service" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {laundryOptions.map((o) => (
              <button key={o.id} role="radio" aria-checked={o.id === optionId}
                onClick={() => { haptic("selection"); setOptionId(o.id); }}
                className={`glass space-y-1 p-3 text-left transition-colors hover:bg-white/[0.035] ${o.id === optionId ? "live" : ""}`}>
                <p className="font-display text-base font-semibold uppercase tracking-[0.08em]">{o.name}</p>
                <p className="hud-label text-label-3">{o.provider}</p>
                <p className="text-[13px] leading-snug text-label-2">{o.turnaround}</p>
                <p className="font-mono text-[11px] uppercase text-label-2">{o.pricing} · {o.billed}</p>
              </button>
            ))}
          </div>
          {optionId === "washfold" && (
            <a href={appleMaps(places.laundromat, "walk", places.hotel)} target="_blank" rel="noopener noreferrer" onClick={() => haptic("light")}
              className="hud-label inline-flex items-center gap-1.5 border border-live/50 px-2.5 py-1.5 text-live hover:bg-live/10">
              <MapPin size={12} aria-hidden /> Apple Maps · walk ↗
            </a>
          )}
        </section>

        <section className="space-y-2">
          <SectionLabel code="02">Items · from pack inventory</SectionLabel>
          <ul className="glass divide-y divide-separator p-0">
            {launderable.map((it) => {
              const q = picked[it.name] ?? 0;
              return (
                <li key={it.name} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{it.name}</p>
                    <p className="hud-label text-label-3">{it.qty} packed · {optionId === "washfold" ? "by weight" : euro(Math.round(itemPrice[it.name] * (optionId === "express" ? EXPRESS : 1))) + " each"}</p>
                  </div>
                  <button onClick={() => step(it.name, it.qty, -1)} disabled={!q} aria-label={`One less ${it.name}`}
                    className="grid size-8 place-items-center border border-line text-label-2 hover:text-label disabled:opacity-30"><Minus size={13} /></button>
                  <span className="num w-6 text-center text-lg" aria-live="polite">{q}</span>
                  <button onClick={() => step(it.name, it.qty, 1)} disabled={q >= it.qty} aria-label={`One more ${it.name}`}
                    className="grid size-8 place-items-center border border-line text-label-2 hover:text-label disabled:opacity-30"><Plus size={13} /></button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <div className="space-y-6">
        <Card live className="space-y-3">
          <p className="hud-label flex items-center gap-1.5 text-live"><WashingMachine size={13} aria-hidden /> Order</p>
          <dl className="grid grid-cols-2 gap-px bg-separator">
            {[
              ["Service", option.name],
              ["Items", String(quote.count)],
              ...(quote.kg !== null ? [["Weight", `${quote.kg} kg${quote.kg < KG_MIN && quote.count ? ` · min ${KG_MIN}` : ""}`]] : []),
              ["Back", option.back],
              ["Billed", option.billed],
            ].map(([k, v]) => (
              <div key={k} className="bg-black px-2 py-1.5">
                <dt className="hud-label text-label-3">{k}</dt>
                <dd className="num text-sm">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="num text-4xl font-medium">{euro(quote.total)}</p>
          {optionId === "washfold" && <p className="font-mono text-[11px] uppercase text-label-3">{euro(KG_PRICE)} per kg · weights are estimates until the counter weighs the bag</p>}
          <button onClick={send} disabled={!quote.count || archived}
            className="hud-label w-full bg-live py-3 text-[11px]! font-bold text-black hover:brightness-110 disabled:opacity-40">
            {optionId === "washfold" ? "Log drop-off" : "Request pickup"}
          </button>
          <p className="font-mono text-[11px] uppercase text-label-3">Writes an expense node · category Services · on the cost dashboard</p>
        </Card>

        <section className="space-y-2">
          <SectionLabel>Orders · {orders.filter((n) => !n.deleted).length}</SectionLabel>
          {orders.length === 0 && <p className="text-sm text-label-3">No laundry on this trip yet.</p>}
          <ul className="space-y-2">
            {[...orders].reverse().map((n) => (
              <li key={n.id} className={`glass space-y-1 px-3 py-2.5 ${n.deleted ? "opacity-50 line-through" : ""}`}>
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 truncate font-semibold">{n.title}</p>
                  <CompanyPaid node={n} />
                  <StatusPill status="info" text={n.deleted ? "Deleted" : "Requested"} />
                </div>
                <p className="text-[13px] leading-snug text-label-2">{n.detail}</p>
                <p className="hud-label text-label-3">{n.time} · {euro(n.amount ?? 0)} · {n.place}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
