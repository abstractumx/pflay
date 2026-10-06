"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertOctagon, Baby, Check, HeartPulse, Lock, PawPrint, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { StatusPill } from "@/components/ui";
import {
  examplePet, exampleChild, exampleWeapon, medicalDevices, medicalProfile, medications,
  type Review, type SectionId, type WeaponStatus,
} from "@/lib/declarations";
import { haptic } from "@/lib/haptics";
import { useTrip } from "@/lib/store";
import { incidentOf } from "@/lib/journey";

const names: Record<SectionId, string> = { medical: "Medical", kids: "Kids", pets: "Pets", weapons: "Weapons" };

// Declared sections under the bag list. Spec: product doc §5.13.
export default function Declarations() {
  // Review state lives in the trip store, so the phase rail and the timeline see it.
  const { decl, setDecl, addNode } = useTrip();
  const { review, child, pet, weapon, weaponStatus } = decl;
  const [devices, setDevices] = useState(medicalDevices);
  const [entry, setEntry] = useState(examplePet.entry);

  const log = (title: string, detail: string, type: "note" | "incident" = "note") =>
    addNode({ type, title, detail, place: "Pack inventory", coords: "—", source: "Pack inventory · private", origin: "/trips/pack", phase: "pack",
      ...(type === "incident" ? { incident: incidentOf("Refusal at security", { payer: "Traveller", impact: "Safe" }) } : {}) });
  const mark = (id: SectionId, r: Review) => {
    haptic(r === "unreviewed" ? "selection" : "success");
    setDecl({ review: { ...review, [id]: r } });
    if (r === "reviewed") log(`${names[id]} declaration reviewed`, "Copied to the trip · private");
  };
  const setChild = (v: boolean) => { setDecl({ child: v }); if (v) log("Child declared", `${exampleChild.name} · ${exampleChild.age} · not reviewed yet`); };
  const setPet = (v: boolean) => { setDecl({ pet: v }); if (v) log("Pet declared", `${examplePet.name} · ${examplePet.species} · ${examplePet.placement} · not reviewed yet`); };
  const setWeapon = (v: boolean) => { setDecl({ weapon: v }); if (v) log("Item declared for transport", "Declaration only · airline decision pending"); };
  const setWeaponStatus = (st: WeaponStatus) => {
    setDecl({ weaponStatus: st });
    if (st === "Refused") log("Declared item refused by airline", "Removed from the packed list", "incident");
    if (st === "Airline accepted") log("Declared item accepted by airline", "Firearm desk confirmation on file");
  };
  const blocker = (Object.keys(review) as SectionId[]).find((id) => review[id] === "unreviewed");

  return (
    <section aria-label="Declared sections" className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="hud-label flex items-center gap-3 text-label-2">
          <span className="text-live">{"//"}</span> Declared sections
        </h2>
        <span className="h-px flex-1 bg-separator" aria-hidden />
        <span className="hud-label inline-flex items-center gap-1.5 text-label-3">
          <Lock size={11} aria-hidden /> Private · on device + iCloud private · shared only when you attach it
        </span>
      </div>

      {blocker ? (
        <p role="status" className="flex items-center gap-3 border border-critical/40 bg-critical/5 px-4 py-3">
          <AlertOctagon size={16} className="text-critical" aria-hidden />
          <span className="flex-1"><span className="hud-label text-critical">Pack phase blocked</span> · {names[blocker]} not reviewed</span>
          <span className="hud-label text-label-3">Booking is not blocked</span>
        </p>
      ) : (
        <p role="status" className="hud-label flex items-center gap-2 text-on-time"><Check size={12} aria-hidden /> All four sections reviewed · Pack phase clear</p>
      )}

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        {/* Medical */}
        <Block icon={<HeartPulse size={15} />} id="medical" review={review.medical} onMark={mark}
          note="Aether stores what you enter. It does not diagnose or suggest doses.">
          <Fields rows={[
            ["Traveler", medicalProfile.traveler], ["Conditions", medicalProfile.conditions],
            ["Allergies", medicalProfile.allergies], ["Blood type", medicalProfile.bloodType],
            ["Emergency contact", medicalProfile.emergencyContact],
          ]} />
          <p className="hud-label px-4 pt-3 text-label-3">Medications</p>
          <ul className="divide-y divide-separator">
            {medications.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                <span className="num w-7 text-xs text-label-3">{m.qty}×</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">{m.name}{m.essential && <StatusPill status="critical" text="Essential" />}</span>
                  <span className="block font-mono text-[10px] uppercase text-label-3">
                    {m.dose} · {m.bag} · exp {m.expiry}{m.prescriptionPhoto ? " · prescription photo" : ""}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <p className="hud-label px-4 pt-3 text-label-3">Devices</p>
          {devices.length === 0 ? (
            <button onClick={() => { setDevices([{ name: "Ice packs (for medication)", note: "Cabin · airline approval note: entered by you" }]); mark("medical", "unreviewed"); }}
              className="hud-label flex items-center gap-1.5 px-4 py-2.5 text-live"><Plus size={12} aria-hidden /> Add device (CPAP, syringes, ice packs)</button>
          ) : devices.map((d) => (
            <p key={d.name} className="px-4 py-2.5">{d.name} <span className="block font-mono text-[10px] uppercase text-label-3">{d.note}</span></p>
          ))}
          <Link href="/trips/emergency" className="hud-label flex items-center gap-1.5 border-t border-separator px-4 py-2.5 text-critical">
            Insurance medical line · Emergency line →
          </Link>
        </Block>

        {/* Kids */}
        <Block icon={<Baby size={15} />} id="kids" review={review.kids} onMark={mark} empty={!child} addLabel="Add child"
          onAdd={() => { setChild(true); mark("kids", "unreviewed"); }} onRemove={() => { setChild(false); mark("kids", "none"); }}
          note="Unaccompanied-minor rules stay with the airline. Aether only shows whether the booking says UMNR.">
          <Fields rows={[
            ["Name · age", `${exampleChild.name} · ${exampleChild.age}`], ["Document", exampleChild.documentExpiry],
            ["Seat or bassinet", exampleChild.seat], ["Stroller or car seat", exampleChild.gear],
            ["Formula or food", exampleChild.food], ["Medications", exampleChild.medications],
            ["Guardian on trip", exampleChild.guardian], ["Pickup authorization", exampleChild.pickup],
            ["School or consent letter", exampleChild.letter], ["UMNR on booking", exampleChild.umnr],
          ]} />
        </Block>

        {/* Pets */}
        <Block icon={<PawPrint size={15} />} id="pets" review={review.pets} onMark={mark} empty={!pet} addLabel="Add pet"
          onAdd={() => { setPet(true); mark("pets", "unreviewed"); }} onRemove={() => { setPet(false); mark("pets", "none"); }}
          note="Aether does not book the animal or guarantee acceptance.">
          <Fields rows={[
            ["Name · species", `${examplePet.name} · ${examplePet.species}`], ["Breed · weight", `${examplePet.breed} · ${examplePet.weight}`],
            ["Microchip", examplePet.microchip], ["Vaccination", examplePet.vaccination],
            ["Health certificate", examplePet.healthCert], ["Carrier", examplePet.carrier],
            ["Cabin or hold", examplePet.placement], ["Airline approval", examplePet.approval],
            ["Food and medication", examplePet.food], ["Long layover", examplePet.relief],
          ]} />
          <div className="flex flex-wrap items-center gap-2 px-4 py-3">
            <span className="hud-label text-label-3">Destination entry rule</span>
            {(["Allowed", "Restricted", "Unknown"] as const).map((e) => (
              <button key={e} onClick={() => setEntry(e)} aria-pressed={entry === e}
                className={`hud-label border px-2 py-1 ${entry === e ? "border-live bg-live/15 text-live" : "border-line text-label-3"}`}>{e}</button>
            ))}
          </div>
          <p className="px-4 pb-3"><StatusPill status="watch" text="Health certificate expires during trip" /></p>
        </Block>

        {/* Weapons */}
        <Block icon={<ShieldAlert size={15} />} id="weapons" review={review.weapons} onMark={mark} empty={!weapon} addLabel="Declare an item you legally hold"
          onAdd={() => { setWeapon(true); setWeaponStatus("Declared"); mark("weapons", "unreviewed"); }}
          onRemove={() => { setWeapon(false); mark("weapons", "none"); }}
          note="Declaration only, for items you already legally hold. Aether does not issue permits, clear security or handle the item. The Emergency line does not use this section; local police stay on the official number.">
          <div className={weaponStatus === "Refused" ? "opacity-50" : ""}>
            <Fields rows={[
              ["Type", exampleWeapon.type], ["Make and serial", exampleWeapon.makeSerial],
              ["Locked case", exampleWeapon.lockedCase ? "Yes" : "No"], ["Segment", exampleWeapon.segment],
              ["Airline firearm desk", exampleWeapon.deskConfirmation], ["Permit or license", exampleWeapon.permitPhoto ? "Photo attached" : "Missing"],
              ["Ammunition", exampleWeapon.ammunitionApart ? "Packed apart, as the airline requires" : "Not separated"],
              ["Destination import", exampleWeapon.importStatus],
            ]} />
          </div>
          <div className="flex flex-wrap items-center gap-2 px-4 py-3">
            <span className="hud-label text-label-3">Status</span>
            {(["Declared", "Airline accepted", "Refused", "Not carried"] as const).map((s) => (
              <button key={s} onClick={() => { haptic(s === "Refused" ? "warning" : "selection"); setWeaponStatus(s); }} aria-pressed={weaponStatus === s}
                className={`hud-label border px-2 py-1 ${weaponStatus === s ? (s === "Refused" ? "border-critical bg-critical/15 text-critical" : "border-live bg-live/15 text-live") : "border-line text-label-3"}`}>{s}</button>
            ))}
          </div>
          {weaponStatus === "Refused" && (
            <p className="mx-4 mb-3 border border-critical/40 bg-critical/5 px-3 py-2 text-sm text-critical">
              Refused by the airline: removed from the packed list. It cannot travel on this trip.
            </p>
          )}
        </Block>
      </div>
    </section>
  );
}

function Block({ id, icon, review, onMark, note, children, empty, addLabel, onAdd, onRemove }: {
  id: SectionId; icon: React.ReactNode; review: Review; onMark: (id: SectionId, r: Review) => void; note: string;
  children: React.ReactNode; empty?: boolean; addLabel?: string; onAdd?: () => void; onRemove?: () => void;
}) {
  const pill = review === "reviewed" ? <StatusPill status="onTime" text="Reviewed" />
    : review === "none" ? <StatusPill status="onTime" text="None on this trip" />
    : <StatusPill status="watch" text="Not reviewed" />;
  return (
    <article className={`glass ${review === "unreviewed" ? "border-watch/40!" : ""}`} aria-label={names[id]}>
      <header className="flex flex-wrap items-center gap-2 border-b border-separator px-4 py-3">
        <span className="text-label-2" aria-hidden>{icon}</span>
        <p className="font-display text-lg font-semibold uppercase tracking-[0.1em]">{names[id]}</p>
        {pill}
        <span className="ml-auto flex gap-2">
          {!empty && onRemove && (
            <button onClick={onRemove} aria-label={`Remove ${names[id]} entry`} className="text-label-3 hover:text-critical"><Trash2 size={14} /></button>
          )}
          {review === "unreviewed" && (
            <button onClick={() => onMark(id, "reviewed")} className="hud-label bg-live px-2.5 py-1 font-bold text-black">Mark reviewed</button>
          )}
        </span>
      </header>
      {empty ? (
        <div className="flex flex-wrap items-center gap-3 px-4 py-4">
          <p className="flex-1 text-sm text-label-2">Nothing declared.</p>
          <button onClick={onAdd} className="hud-label inline-flex items-center gap-1.5 border border-live/50 px-2.5 py-1.5 text-live hover:bg-live/10">
            <Plus size={12} aria-hidden /> {addLabel}
          </button>
        </div>
      ) : children}
      <p className="border-t border-separator px-4 py-2.5 text-xs text-label-3">{note}</p>
    </article>
  );
}

function Fields({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="grid grid-cols-1 gap-px bg-separator sm:grid-cols-2">
      {rows.map(([k, v], i) => (
        <div key={k} className={`bg-black px-4 py-2 ${rows.length % 2 === 1 && i === rows.length - 1 ? "sm:col-span-2" : ""}`}>
          <dt className="hud-label text-label-3">{k}</dt>
          <dd className="text-sm">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
