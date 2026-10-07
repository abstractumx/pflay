"use client";

import { useState } from "react";
import { MapPin, UtensilsCrossed } from "lucide-react";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import CompanyPaid from "@/components/CompanyPaid";
import { foodPlaces } from "@/lib/food";
import { euro } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { appleMaps } from "@/lib/schedule";
import { useTrip } from "@/lib/store";

const inp = "w-full border border-line bg-black px-2.5 py-2 font-mono text-sm outline-none focus:border-live";

// Food: places to eat for each phase of the trip, and a meal log.
// A meal is an expense node, category Food; included meals log at €0 and stay out of Cash.
export default function Food() {
  const { nodes, addNode, currentPhase, archived } = useTrip();
  const [placeId, setPlaceId] = useState(foodPlaces.find((p) => p.phase === currentPhase)?.id ?? foodPlaces[0].id);
  const place = foodPlaces.find((p) => p.id === placeId)!;
  const [amount, setAmount] = useState(String(place.typical));
  const [note, setNote] = useState("");
  const meals = nodes.filter((n) => n.origin === "/services/food");
  const spent = meals.filter((n) => !n.deleted).reduce((s, n) => s + (n.amount ?? 0), 0);

  const pick = (id: string) => {
    const p = foodPlaces.find((x) => x.id === id)!;
    haptic("selection");
    setPlaceId(id);
    setAmount(String(p.typical));
  };

  const log = () => {
    const value = Math.max(0, Number(amount) || 0);
    haptic("success");
    addNode({
      type: "expense", title: `${place.kind} · ${place.name}`, detail: `${note.trim() || "Meal"} · ${value ? place.billed : "Included"}`,
      place: place.name, coords: "Maps pin", source: "Services · Food", origin: "/services/food",
      amount: value, category: "Food", phase: currentPhase,
    });
    setNote("");
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_1fr]">
      <section className="space-y-2">
        <SectionLabel code="01">Where to eat · by phase</SectionLabel>
        <ul className="space-y-2">
          {foodPlaces.map((p) => {
            const now = p.phase === currentPhase;
            return (
              <li key={p.id}>
                <button onClick={() => pick(p.id)} aria-pressed={p.id === placeId}
                  className={`glass flex w-full items-start gap-3 p-3 text-left transition-colors hover:bg-white/[0.035] ${p.id === placeId ? "live" : ""}`}>
                  <UtensilsCrossed size={14} className={`mt-1 shrink-0 ${now ? "text-live" : "text-label-3"}`} aria-hidden />
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{p.name}</span>
                      {now && <StatusPill status="onTime" text="Now" />}
                    </span>
                    <span className="hud-label block text-label-3">{p.kind} · {p.price} · {p.billed}</span>
                    <span className="block text-[13px] text-label-2">{p.when}</span>
                  </span>
                </button>
                {p.maps && p.id === placeId && (
                  <a href={appleMaps(p.maps.to, p.maps.mode, p.maps.from)} target="_blank" rel="noopener noreferrer" onClick={() => haptic("light")}
                    className="hud-label mt-1 inline-flex items-center gap-1.5 border border-live/50 px-2.5 py-1.5 text-live hover:bg-live/10">
                    <MapPin size={12} aria-hidden /> Apple Maps · {p.maps.mode} ↗
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="space-y-6">
        <Card live className="space-y-3">
          <p className="hud-label flex items-center gap-1.5 text-live"><UtensilsCrossed size={13} aria-hidden /> Log a meal</p>
          <p className="font-semibold">{place.name}</p>
          <label className="block space-y-1">
            <span className="hud-label text-label-3">Amount · EUR {place.typical === 0 && "· included"}</span>
            <input type="number" min={0} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={inp} />
          </label>
          <label className="block space-y-1">
            <span className="hud-label text-label-3">What · optional</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Dinner, 2 people" className={inp} />
          </label>
          <button onClick={log} disabled={archived}
            className="hud-label w-full bg-live py-3 text-[11px]! font-bold text-black hover:brightness-110 disabled:opacity-40">
            Log meal
          </button>
          <p className="font-mono text-[11px] uppercase text-label-3">Writes an expense node · category Food · on the cost dashboard</p>
        </Card>

        <section className="space-y-2">
          <SectionLabel>Meals · {meals.filter((n) => !n.deleted).length} · {euro(spent)}</SectionLabel>
          {meals.length === 0 && <p className="text-sm text-label-3">No meals logged yet.</p>}
          <ul className="space-y-2">
            {[...meals].reverse().map((n) => (
              <li key={n.id} className={`glass space-y-1 px-3 py-2.5 ${n.deleted ? "opacity-50 line-through" : ""}`}>
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 truncate font-semibold">{n.title}</p>
                  <CompanyPaid node={n} />
                </div>
                <p className="hud-label text-label-3">{n.time} · {n.amount ? euro(n.amount) : "Included"} · {n.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
