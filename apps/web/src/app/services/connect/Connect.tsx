"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BadgeCheck, ExternalLink, Heart, ShieldCheck, X } from "lucide-react";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import { ChipGroup, FilterBar, RangeFilter, SortGroup } from "@/app/explore/Filters";
import { medicalProfile } from "@/lib/declarations";
import { haptic } from "@/lib/haptics";
import { allIntentions, allInterests, city, compatibility, defaultProfile, myStay, otherApps, overlapDays, safety, travellers,
  type Gender, type Intention, type MyProfile, type Traveller } from "@/lib/connect";
import { useTrip } from "@/lib/store";

// Connect · 18+ (Services). Off until the traveller opts in and confirms they are an adult. Matches are other
// opted-in travellers in the same city at the same time, ranked by an explained compatibility score.
// Profile data stays in memory in this demo (on the device / iCloud in the real build). Sample data.
export default function Connect() {
  const [me, setMe] = useState<MyProfile>(defaultProfile);
  if (!me.optedIn) return <OptIn onJoin={(adult) => setMe({ ...me, adult, optedIn: adult })} />;
  return (
    <div className="space-y-6">
      <Profile me={me} setMe={setMe} />
      <Matches me={me} />
      <OtherApps />
    </div>
  );
}

function OptIn({ onJoin }: { onJoin: (adult: boolean) => void }) {
  const [adult, setAdult] = useState(false);
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="space-y-3">
        <SectionLabel>Off until you turn it on</SectionLabel>
        <p className="text-sm text-label-2">
          Connect shows you to other travellers only while you are in {city} ({myStay[0].slice(8)}–{myStay[1].slice(8)} Oct), only to people who also opted in,
          and never with your hotel, room or exact location. Turn it off and your profile disappears at once.
        </p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="accent-[var(--live)]" />
          I am 18 or older
        </label>
        <button disabled={!adult} onClick={() => { haptic("success"); onJoin(adult); }}
          className="hud-label bg-live px-4 py-2 font-bold text-black disabled:opacity-40">Turn on Connect</button>
        <p className="hud-label text-label-3">Demo: age is self-declared here; the real service verifies it before anyone can see you.</p>
      </Card>
      <Card className="space-y-2">
        <SectionLabel>Safety, built in</SectionLabel>
        <ul className="space-y-1.5 text-sm text-label-2">
          {safety.map((s) => <li key={s} className="flex gap-2"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-on-time" aria-hidden /> {s}</li>)}
        </ul>
      </Card>
    </div>
  );
}

function Profile({ me, setMe }: { me: MyProfile; setMe: (m: MyProfile) => void }) {
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <SectionLabel>Your profile · visible in {city} {myStay[0].slice(8)}–{myStay[1].slice(8)} Oct</SectionLabel>
        <button onClick={() => { haptic("warning"); setMe({ ...me, optedIn: false }); }} className="hud-label ml-auto border border-line px-2.5 py-1 text-label-2 hover:border-critical hover:text-critical">
          Turn off and hide me
        </button>
      </div>
      <Row label="Looking for" values={allIntentions} picked={me.intentions} flip={(v) => setMe({ ...me, intentions: toggle(me.intentions, v as Intention) })} />
      <Row label="Interests" values={allInterests} picked={me.interests} flip={(v) => setMe({ ...me, interests: toggle(me.interests, v) })} />
      <Row label="Show me" values={["Woman", "Man", "Non-binary"]} picked={me.showMe} flip={(v) => setMe({ ...me, showMe: toggle(me.showMe, v as Gender) })} />
      <p className="hud-label text-label-3">Languages: {me.languages.join(", ")} · from your profile. Kept on this device in the demo.</p>
    </Card>
  );
}

function Row({ label, values, picked, flip }: { label: string; values: readonly string[]; picked: string[]; flip: (v: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="hud-label w-24 text-label-3">{label}</span>
      {values.map((v) => (
        <button key={v} aria-pressed={picked.includes(v)} onClick={() => flip(v)}
          className={`hud-label border px-2 py-1 ${picked.includes(v) ? "border-live text-live" : "border-line text-label-2"}`}>{v}</button>
      ))}
    </div>
  );
}

const sorts = ["Compatibility", "Nearest", "Most time together"] as const;

function Matches({ me }: { me: MyProfile }) {
  const [sort, setSort] = useState<(typeof sorts)[number]>("Compatibility");
  const [intent, setIntent] = useState<string[]>([]);
  const [verifiedOnly, setVerifiedOnly] = useState<string[]>([]);
  const [maxKm, setMaxKm] = useState(me.maxKm);
  const [liked, setLiked] = useState<string[]>([]);
  const [passed, setPassed] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  const list = useMemo(() => travellers
    .filter((t) => me.showMe.includes(t.gender) && overlapDays(myStay, t.stay) > 0 && t.areaKm <= maxKm && !passed.includes(t.id) &&
      (!intent.length || t.intentions.some((i) => intent.includes(i))) && (!verifiedOnly.length || t.verified))
    .map((t) => ({ t, c: compatibility(me, t) }))
    .sort((a, b) => sort === "Nearest" ? a.t.areaKm - b.t.areaKm
      : sort === "Most time together" ? overlapDays(myStay, b.t.stay) - overlapDays(myStay, a.t.stay) : b.c.total - a.c.total),
  [me, sort, intent, verifiedOnly, maxKm, passed]);

  return (
    <section className="space-y-3">
      <SectionLabel>Travellers here when you are · {list.length}</SectionLabel>
      <FilterBar>
        <SortGroup options={sorts} value={sort} onChange={setSort} />
        <ChipGroup label="Looking for" values={allIntentions} picked={intent} onChange={setIntent} />
        <ChipGroup label="Profile" values={["Verified", "Any"]} picked={verifiedOnly.length ? ["Verified"] : []} single
          onChange={(v) => setVerifiedOnly(v.includes("Verified") ? ["Verified"] : [])} />
        <RangeFilter label="Within" value={maxKm} max={10} display={`${maxKm} km`} onChange={setMaxKm} />
      </FilterBar>
      {list.map(({ t, c }) => (
        <Person key={t.id} t={t} c={c} liked={liked.includes(t.id)} open={open === t.id}
          onToggle={() => setOpen(open === t.id ? null : t.id)}
          onLike={() => { haptic(t.likedYou ? "success" : "light"); setLiked([...liked, t.id]); }}
          onPass={() => { haptic("selection"); setPassed([...passed, t.id]); }} />
      ))}
      {!list.length && <p className="hud-label text-label-3">Nobody matches right now. Widen the distance or your preferences.</p>}
      <p className="hud-label text-label-3">The score explains itself: each point comes from a factor you can see. It is not a promise of chemistry. Sample travellers.</p>
    </section>
  );
}

function Person({ t, c, liked, open, onToggle, onLike, onPass }: {
  t: Traveller; c: ReturnType<typeof compatibility>; liked: boolean; open: boolean; onToggle: () => void; onLike: () => void; onPass: () => void;
}) {
  const match = liked && t.likedYou;
  return (
    <article className={`glass ${match ? "live" : ""}`}>
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-4 p-4">
        <div className="grid size-14 place-items-center border border-line text-xl font-semibold" aria-hidden>{t.name[0]}</div>
        <button onClick={onToggle} aria-expanded={open} className="min-w-0 space-y-1 text-left">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{t.name}, {t.age}</span>
            {t.verified && <span className="hud-label inline-flex items-center gap-1 text-on-time"><BadgeCheck size={12} aria-hidden /> Verified</span>}
            <span className="hud-label text-label-3">from {t.from} · {t.area} · {t.stay[0].slice(8)}–{t.stay[1].slice(8)} Oct</span>
          </p>
          <p className="text-sm text-label-2">{t.bio}</p>
          <p className="hud-label text-label-3">{t.intentions.join(" · ")}</p>
        </button>
        <div className="flex flex-col items-end gap-2">
          <p className="num text-2xl text-live">{c.total}<span className="text-sm text-label-3">/100</span></p>
          {!liked ? (
            <span className="flex gap-1">
              <button onClick={onPass} aria-label={`Pass on ${t.name}`} className="grid size-8 place-items-center border border-line text-label-2 hover:text-label"><X size={14} /></button>
              <button onClick={onLike} aria-label={`Like ${t.name}`} className="grid size-8 place-items-center bg-live text-black"><Heart size={14} /></button>
            </span>
          ) : match ? <StatusPill status="onTime" text="Match" /> : <StatusPill status="info" text="Liked" />}
        </div>
      </div>
      {open && (
        <div className="space-y-2 border-t border-separator p-4">
          <SectionLabel>Why {c.total}</SectionLabel>
          {c.factors.map((f) => (
            <div key={f.label} className="grid grid-cols-[8rem_1fr_3rem] items-center gap-3 text-sm">
              <span className="text-label-2">{f.label}</span>
              <span className="relative h-1.5 bg-separator"><span className="absolute inset-y-0 left-0 bg-live" style={{ width: `${Math.round(Math.min(1, f.score) * 100)}%` }} /></span>
              <span className="num text-right text-label-3">{Math.round(f.weight * Math.min(1, f.score))}/{f.weight}</span>
              <span className="col-span-3 -mt-1 hud-label text-label-3">{f.note}</span>
            </div>
          ))}
          <p className="flex flex-wrap gap-3 pt-1">
            <button className="hud-label text-label-3 hover:text-critical">Block</button>
            <button className="hud-label text-label-3 hover:text-critical">Report</button>
          </p>
        </div>
      )}
      {match && <MeetPlan t={t} />}
    </article>
  );
}

// A match can become a plan: a public venue, a time, shared with the emergency contact. It lands on the timeline as an event.
function MeetPlan({ t }: { t: Traveller }) {
  const { addNode } = useTrip();
  const [venue, setVenue] = useState("Cafe, Greenwich St, Tribeca (public)");
  const [time, setTime] = useState("19:00");
  const [share, setShare] = useState(true);
  const [done, setDone] = useState(false);
  const contact = medicalProfile.emergencyContact.split(" · ")[0]; // the emergency contact from Pack → Medical
  const save = () => {
    haptic("success");
    const [h, m] = time.split(":").map(Number);
    const end = `${String((h + 1) % 24).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    addNode({ type: "event", title: `Meet ${t.name}`, detail: `${venue}${share ? ` · plan shared with ${contact}` : ""} · check-in at ${end}`,
      place: venue, coords: "Maps pin", source: "Connect", origin: "/services/connect", phase: "ontrip", state: "upcoming", at: time, links: ["Maps"],
      event: { kind: "Social meeting", start: time, end, people: [t.name], payer: "You", planned: true, receipt: false } });
    setDone(true);
  };
  return (
    <div className="space-y-3 border-t border-live/40 bg-live/[0.04] p-4">
      <p className="text-sm">You and {t.name} liked each other. Plan a first meeting somewhere public.</p>
      {done ? (
        <p className="hud-label text-on-time">On your timeline{share ? ` · shared with ${contact}` : ""}. <Link href="/trips/journey" className="text-live">Journey →</Link></p>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-60 flex-1 flex-col gap-1"><span className="hud-label text-label-3">Public place</span>
            <input value={venue} onChange={(e) => setVenue(e.target.value)} className="border border-line bg-black px-2 py-1.5 text-sm outline-none focus:border-live" /></label>
          <label className="flex w-28 flex-col gap-1"><span className="hud-label text-label-3">Time</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="num border border-line bg-black px-2 py-1.5 text-sm outline-none [color-scheme:dark] focus:border-live" /></label>
          <label className="hud-label flex items-center gap-2 pb-2 text-label-2">
            <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} className="accent-[var(--live)]" /> Share with {contact}
          </label>
          <button onClick={save} className="hud-label h-[34px] bg-live px-4 font-bold text-black">Add to my trip</button>
        </div>
      )}
    </div>
  );
}

function OtherApps() {
  return (
    <section className="space-y-2">
      <SectionLabel>Your other dating apps</SectionLabel>
      <p className="text-sm text-label-2">Aether doesn&apos;t read or merge other apps: none of them shares profiles or matches with third parties. Open them from here, set for your trip.</p>
      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {otherApps.map((a) => (
          <li key={a.name}>
            <a href={a.url} target="_blank" rel="noreferrer" className="glass flex items-start gap-3 p-3 hover:bg-white/[0.035]">
              <span className="min-w-0 flex-1"><span className="font-semibold">{a.name}</span><span className="hud-label block text-label-3">{a.travel}</span></span>
              <ExternalLink size={13} className="mt-1 text-label-3" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
