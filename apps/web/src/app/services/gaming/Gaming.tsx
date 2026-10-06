"use client";

import { useState } from "react";
import { LifeBuoy, MapPin, ShieldAlert } from "lucide-react";
import { Card, SectionLabel, SegmentMeter, StatusPill } from "@/components/ui";
import { euro } from "@/lib/format";
import { defaultBudget, gamingVenues, helpLine, legalAge } from "@/lib/gaming";
import { haptic } from "@/lib/haptics";
import { appleMaps } from "@/lib/schedule";
import { useTrip } from "@/lib/store";

const inp = "w-full border border-line bg-black px-2.5 py-2 font-mono text-sm outline-none focus:border-live";
const minAge = Math.max(...legalAge.rows.map((r) => r.age));

// Adults-only gaming. Age gate first; then legal ages, venues, a budget and a session log.
// A session is an expense node (category Activities) for the net loss; a net win logs €0 cash.
export default function Gaming() {
  const [gate, setGate] = useState<"ask" | "adult" | "minor">("ask");

  if (gate !== "adult") {
    return (
      <div className="space-y-4">
        <Card className="max-w-xl space-y-3">
          <p className="hud-label flex items-center gap-1.5 text-watch"><ShieldAlert size={13} aria-hidden /> Adults only</p>
          {gate === "minor" ? (
            <p>This section is not available. Gaming is restricted to adults of legal age where you are.</p>
          ) : (<>
            <p>In {legalAge.where} casino gaming and sports betting are {minAge}+. Confirm you are {minAge} or older to continue. The venue checks your ID; Aether does not.</p>
            <div className="flex gap-2">
              <button onClick={() => { haptic("selection"); setGate("adult"); }}
                className="hud-label flex-1 bg-live py-2.5 font-bold text-black hover:brightness-110">I am {minAge} or older</button>
              <button onClick={() => { haptic("selection"); setGate("minor"); }}
                className="hud-label flex-1 border border-line py-2.5 text-label-2 hover:text-label">I am under {minAge}</button>
            </div>
          </>)}
        </Card>
        <HelpLine />
      </div>
    );
  }
  return <GamingBody />;
}

function GamingBody() {
  const { nodes, addNode, currentPhase, archived } = useTrip();
  const [budget, setBudget] = useState(String(defaultBudget));
  const [stake, setStake] = useState("");
  const [back, setBack] = useState("");
  const [where, setWhere] = useState(gamingVenues[0].id);
  const sessions = nodes.filter((n) => n.origin === "/services/gaming");
  const lost = sessions.filter((n) => !n.deleted).reduce((s, n) => s + (n.amount ?? 0), 0);
  const cap = Math.max(0, Number(budget) || 0);
  const over = cap > 0 && lost >= cap;

  const log = () => {
    const s = Math.max(0, Number(stake) || 0);
    const r = Math.max(0, Number(back) || 0);
    if (!s) return;
    const venue = gamingVenues.find((v) => v.id === where)!;
    const net = r - s;
    haptic(net < 0 ? "warning" : "success");
    addNode({
      type: "expense", title: `Gaming · ${venue.name}`, detail: `Staked ${euro(s)} · back ${euro(r)} · net ${net >= 0 ? "+" : "−"}${euro(Math.abs(net))}`,
      place: venue.name, coords: "Maps pin", source: "Services · Gaming", origin: "/services/gaming",
      amount: Math.max(0, -net), category: "Activities", phase: currentPhase,
    });
    setStake(""); setBack("");
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_1fr]">
      <div className="space-y-6">
        <section className="space-y-2">
          <SectionLabel code="01">Legal age · {legalAge.where}</SectionLabel>
          <dl className="glass divide-y divide-separator p-0">
            {legalAge.rows.map((r) => (
              <div key={r.what} className="flex items-center justify-between px-4 py-2.5">
                <dt>{r.what}</dt>
                <dd className="num text-lg">{r.age}+</dd>
              </div>
            ))}
          </dl>
          <p className="font-mono text-[11px] uppercase text-label-3">At home ({legalAge.home.where}): {legalAge.home.age}+ · the stricter local rule applies</p>
        </section>

        <section className="space-y-2">
          <SectionLabel code="02">Where</SectionLabel>
          <ul className="space-y-2">
            {gamingVenues.map((v) => (
              <li key={v.id} className="glass flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{v.name}</p>
                  <p className="hud-label text-label-3">{v.kind}</p>
                  <p className="text-[13px] text-label-2">{v.detail}</p>
                </div>
                {v.maps && (
                  <a href={appleMaps(v.maps.to, v.maps.mode, v.maps.from)} target="_blank" rel="noopener noreferrer" onClick={() => haptic("light")}
                    className="hud-label inline-flex items-center gap-1.5 border border-live/50 px-2.5 py-1.5 text-live hover:bg-live/10">
                    <MapPin size={12} aria-hidden /> Apple Maps · {v.maps.mode} ↗
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="space-y-6">
        <Card live className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="hud-label text-live">Budget · this trip</p>
            <StatusPill status={over ? "critical" : lost > cap * 0.75 ? "watch" : "onTime"} text={over ? "Limit reached" : `${euro(Math.max(0, cap - lost))} left`} />
          </div>
          <label className="block space-y-1">
            <span className="hud-label text-label-3">Limit · EUR</span>
            <input type="number" min={0} inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} className={inp} />
          </label>
          <SegmentMeter value={cap ? Math.min(1, lost / cap) : 0} color={over ? "var(--critical)" : "var(--live)"} label={`Net loss ${euro(lost)} of ${euro(cap)}`} />
          <p className="num text-sm">Net loss {euro(lost)} of {euro(cap)}</p>
          {over && <p className="border border-critical/40 bg-critical/5 p-2.5 text-sm text-critical">You have reached the limit you set. Consider stopping here.</p>}
        </Card>

        <Card className="space-y-3">
          <p className="hud-label text-label-2">Log a session</p>
          <select value={where} onChange={(e) => setWhere(e.target.value)} className={inp}>
            {gamingVenues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="hud-label text-label-3">Staked · EUR</span>
              <input type="number" min={0} inputMode="decimal" value={stake} onChange={(e) => setStake(e.target.value)} className={inp} />
            </label>
            <label className="block space-y-1">
              <span className="hud-label text-label-3">Came back · EUR</span>
              <input type="number" min={0} inputMode="decimal" value={back} onChange={(e) => setBack(e.target.value)} className={inp} />
            </label>
          </div>
          <button onClick={log} disabled={archived || !Number(stake)}
            className="hud-label w-full bg-live py-3 text-[11px]! font-bold text-black hover:brightness-110 disabled:opacity-40">
            Log session
          </button>
          <p className="font-mono text-[11px] uppercase text-label-3">Net loss is an expense node · category Activities · a net win logs €0 cash</p>
          {sessions.length > 0 && (
            <ul className="space-y-1.5 border-t border-separator pt-2">
              {[...sessions].reverse().map((n) => (
                <li key={n.id} className={`font-mono text-xs uppercase ${n.deleted ? "line-through opacity-50" : ""}`}>
                  <span className="text-label-3">{n.time}</span> {n.detail}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <HelpLine />
      </div>
    </div>
  );
}

function HelpLine() {
  return (
    <p className="flex items-center gap-2 font-mono text-xs uppercase text-label-2">
      <LifeBuoy size={14} className="shrink-0 text-live" aria-hidden />
      Gambling problem? {helpLine.name} · {helpLine.detail}
    </p>
  );
}
