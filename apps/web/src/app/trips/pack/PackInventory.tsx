"use client";

import Link from "next/link";
import { useState } from "react";
import { Camera, GitCommitVertical, Luggage, Plus, ShieldCheck } from "lucide-react";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import { bags, items as initialItems, tripDocuments, tripLoyalty, type ItemCategory, type PackItem } from "@/lib/pack";
import { euro } from "@/lib/format";
import Declarations from "./Declarations";
import { haptic } from "@/lib/haptics";

const categories: ItemCategory[] = ["Clothes", "Electronics", "Documents", "Valuables"];
const swatch: Record<string, string> = { Black: "#111", Silver: "#c7c9cc", Navy: "#1d2b4f" };

// Pack inventory: the baseline the archive checks against. Spec: product doc §5.13.
export default function PackInventory() {
  const [items, setItems] = useState(initialItems);
  const [adding, setAdding] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: "", category: "Clothes" as ItemCategory, highValue: false });

  const highValue = items.filter((i) => i.highValue);
  const declared = highValue.reduce((s, i) => s + (i.highValue?.declared ?? 0), 0);

  const add = (bag: string) => {
    if (!draft.name.trim()) return;
    haptic("light");
    const item: PackItem = {
      id: `new-${items.length}`, bag, name: draft.name.trim(), category: draft.category, qty: 1,
      highValue: draft.highValue ? { photo: false } : undefined,
    };
    setItems((l) => [...l, item]);
    setDraft({ name: "", category: "Clothes", highValue: false });
    setAdding(null);
  };

  return (
    <div className="space-y-6">
      <Card live className="flex flex-wrap items-center gap-4">
        <GitCommitVertical className="text-live" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Baseline for the archive check</p>
          <p className="text-sm text-label-2">
            Every item starts as Packed. Nothing is marked missing until the end-of-trip check. This list is the root node of the Journey Timeline.
          </p>
        </div>
        <Link href="/trips/journey" className="hud-label border border-live/50 px-3 py-2 text-live hover:bg-live/10">View root node</Link>
      </Card>

      <div className="grid grid-cols-2 gap-px border border-line bg-separator sm:grid-cols-4">
        <Total label="Bags" value={String(bags.length)} />
        <Total label="Items" value={String(items.reduce((s, i) => s + i.qty, 0))} />
        <Total label="High-value" value={String(highValue.length)} color="var(--live)" />
        <Total label="Declared · insurance only" value={euro(declared)} />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        {bags.map((bag) => {
          const inBag = items.filter((i) => i.bag === bag.id);
          return (
            <section key={bag.id} className="glass" aria-label={bag.name}>
              <div className="space-y-3 border-b border-separator p-4">
                <div className="flex items-center justify-between">
                  <span className="hud-label text-label-2">{bag.kind}</span>
                  <StatusPill status="onTime" text="Packed" />
                </div>
                <div className="flex items-center gap-3">
                  <div className="relative grid size-14 shrink-0 place-items-center border border-line bg-inset">
                    <Luggage size={22} className="text-label-2" aria-hidden />
                    <span className="absolute -bottom-1 -right-1 size-3.5 border border-line" style={{ background: swatch[bag.color] }} title={bag.color} />
                  </div>
                  <div className="min-w-0">
                    <p className="font-display text-lg font-semibold uppercase tracking-wide">{bag.name}</p>
                    <p className="font-mono text-[11px] uppercase text-label-2">
                      {bag.color}{bag.tag ? ` · Tag ${bag.tag}` : ""}{bag.weightKg ? ` · ${bag.weightKg} kg` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {bag.segments.map((s) => (
                    <span key={s} className="hud-label border border-line px-1.5 py-0.5 text-label-2">{s}</span>
                  ))}
                </div>
              </div>

              <ul className="divide-y divide-separator">
                {inBag.map((i) => (
                  <li key={i.id} className="flex items-start gap-3 px-4 py-2.5">
                    <span className="num w-6 pt-0.5 text-xs text-label-3">{i.qty}×</span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2">
                        {i.name}
                        {i.highValue && <ShieldCheck size={13} className="text-live" aria-label="High value" />}
                      </p>
                      <p className="font-mono text-[10px] uppercase text-label-3">
                        {i.category}
                        {i.highValue?.serial && ` · S/N ${i.highValue.serial}`}
                        {i.highValue?.photo && " · photo"}
                        {i.highValue?.declared && ` · declared ${euro(i.highValue.declared)}`}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>

              {adding === bag.id ? (
                <form onSubmit={(e) => { e.preventDefault(); add(bag.id); }} className="space-y-2 border-t border-separator p-4">
                  <label className="sr-only" htmlFor={`item-${bag.id}`}>Item name</label>
                  <input id={`item-${bag.id}`} autoFocus value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                    placeholder="Item name" className="w-full border border-line bg-black px-3 py-2 text-sm outline-none focus:border-live" />
                  <div className="flex flex-wrap items-center gap-2">
                    <select value={draft.category} onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value as ItemCategory }))}
                      className="border border-line bg-black px-2 py-1 font-mono text-xs uppercase outline-none focus:border-live" aria-label="Category">
                      {categories.map((c) => <option key={c}>{c}</option>)}
                    </select>
                    <label className="hud-label flex items-center gap-1.5 text-label-2">
                      <input type="checkbox" checked={draft.highValue} onChange={(e) => setDraft((d) => ({ ...d, highValue: e.target.checked }))}
                        className="accent-[var(--live)]" />
                      High value
                    </label>
                    {draft.highValue && (
                      <span className="hud-label inline-flex items-center gap-1 text-label-3"><Camera size={11} aria-hidden /> Add serial or photo</span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button type="submit" className="hud-label bg-live px-3 py-1.5 font-bold text-black">Add</button>
                    <button type="button" onClick={() => setAdding(null)} className="hud-label border border-line px-3 py-1.5 text-label-2">Cancel</button>
                  </div>
                </form>
              ) : (
                <button onClick={() => setAdding(bag.id)}
                  className="hud-label flex w-full items-center gap-1.5 border-t border-separator px-4 py-3 text-live hover:bg-live/5">
                  <Plus size={12} aria-hidden /> Add item
                </button>
              )}
            </section>
          );
        })}
      </div>

      <Declarations />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="space-y-3">
          <SectionLabel>Documents on this trip</SectionLabel>
          <List rows={tripDocuments} note="From your Profile vault · status only" />
        </section>
        <section className="space-y-3">
          <SectionLabel>Loyalty on this trip</SectionLabel>
          <List rows={tripLoyalty} note="From your Profile · not retyped" />
        </section>
      </div>
    </div>
  );
}

function List({ rows, note }: { rows: { name: string; note: string }[]; note: string }) {
  return (
    <div className="glass divide-y divide-separator">
      {rows.map((r) => (
        <div key={r.name} className="flex items-center justify-between gap-4 px-4 py-2.5">
          <span>{r.name}</span>
          <span className="font-mono text-xs text-label-2">{r.note}</span>
        </div>
      ))}
      <p className="hud-label px-4 py-2 text-label-3">{note}</p>
    </div>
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
