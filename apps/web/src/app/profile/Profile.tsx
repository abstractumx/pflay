"use client";

import { useState } from "react";
import { Apple, Cloud, Lock, Plus, ShieldCheck, Smartphone, Trash2, Download, X } from "lucide-react";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import { account, companions, documents, loyalty, permissions, type PermissionStatus } from "@/lib/profile";
import { euro, initials } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useTrip } from "@/lib/store";

type AlertMode = "Calm" | "Standard" | "Full";
type TripType = "Work" | "Leisure";

const sections = [
  ["you", "You"], ["defaults", "Defaults"], ["time", "Value of time"], ["alerts", "Alerts"],
  ["journey", "Journey"], ["permissions", "Permissions"], ["privacy", "Privacy"],
] as const;

const optionalAlerts = ["Platform changes", "Delay risk above threshold", "Baggage", "Document expiry"] as const;
type OptionalAlert = (typeof optionalAlerts)[number];

const modePresets: Record<AlertMode, OptionalAlert[]> = {
  Calm: [],
  Standard: ["Delay risk above threshold", "Document expiry"],
  Full: [...optionalAlerts],
};

const permissionLevel: Record<PermissionStatus, "onTime" | "watch" | "info" | "critical"> = {
  Granted: "onTime", Limited: "watch", Off: "info", "Not asked": "info",
};

// Profile. Spec: product doc §5.9.
export default function Profile() {
  // Travel defaults
  const [stations, setStations] = useState(["MXP", "LIN"]);
  const [cabin, setCabin] = useState("Economy");
  const [seat, setSeat] = useState("Window, front");
  const [meal, setMeal] = useState("None");
  const [bags, setBags] = useState("Cabin only");
  const [alliance, setAlliance] = useState("SkyTeam");
  const [quietRoom, setQuietRoom] = useState(true);
  const [lateCheckout, setLateCheckout] = useState(true);

  // Value of time
  // Rates live in the trip store: the Journey Timeline prices waits with them.
  const { rates, setRates } = useTrip();
  const [tripType, setTripType] = useState<TripType>("Work");
  const [delayHours, setDelayHours] = useState(3);
  const [nightDelay, setNightDelay] = useState(false);

  // Alerts
  const [mode, setMode] = useState<AlertMode>("Standard");
  const [optional, setOptional] = useState<OptionalAlert[]>(modePresets.Standard);
  const [threshold, setThreshold] = useState(30);
  const [quietFollowsFocus, setQuietFollowsFocus] = useState(true);
  const [watchHaptics, setWatchHaptics] = useState("Critical only");

  // Journey and people
  const [suggestContacts, setSuggestContacts] = useState(true);
  const [calendarWrite, setCalendarWrite] = useState(true);
  const [retention, setRetention] = useState("Forever");
  const [exportIncludes, setExportIncludes] = useState(["Branches", "Costs", "Incidents", "People"]);

  // Permissions and privacy
  const [perms, setPerms] = useState(permissions);
  const [travelFocus, setTravelFocus] = useState(true);
  const [onDevice, setOnDevice] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const applyMode = (m: AlertMode) => {
    setMode(m);
    setOptional(modePresets[m]);
  };

  const rate = nightDelay ? rates.Night : rates[tripType];
  const delayCost = rate * delayHours;
  const meals = delayHours >= 2 ? 18 * Math.floor(delayHours / 2) : 0;

  return (
    <div className="space-y-8">
      <nav aria-label="Profile sections" className="flex flex-wrap gap-2">
        {sections.map(([id, label], i) => (
          <a key={id} href={`#${id}`} className="hud-label border border-line px-2.5 py-1.5 text-label-2 hover:border-live hover:text-live">
            <span className="num text-label-3">{String(i + 1).padStart(2, "0")}</span> {label}
          </a>
        ))}
      </nav>

      {/* 01 You */}
      <Section id="you" code="01" title="You">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="flex flex-col gap-4">
          <Card live className="space-y-4">
            <div className="flex items-center gap-4">
              <span className="num grid size-16 place-items-center border border-live/40 bg-live/10 text-xl text-live">{initials(account.name)}</span>
              <div className="min-w-0">
                <p className="font-display text-2xl font-semibold uppercase tracking-wide">{account.name}</p>
                <p className="hud-label text-label-3">Name and photo from Contacts</p>
              </div>
            </div>
            <dl className="grid grid-cols-1 gap-px bg-separator sm:grid-cols-2">
              <Fact icon={<Apple size={13} />} label="Sign in with Apple" value={account.relayEmail} />
              <Fact icon={<Cloud size={13} />} label="iCloud · private CloudKit" value={`Synced ${account.lastSync}`} accent />
            </dl>
            <div className="space-y-1.5">
              <p className="hud-label text-label-3">Devices</p>
              {account.devices.map((d) => (
                <p key={d.name} className="flex items-center gap-2 text-sm">
                  <Smartphone size={13} className="text-label-3" aria-hidden />
                  <span className="flex-1">{d.name}</span>
                  <span className="num text-xs text-label-2">{d.last}</span>
                </p>
              ))}
            </div>
          </Card>
            <Panel title="Companions" className="flex-1" note="From Contacts">
              {companions.map((c) => (
                <Line key={c.name} label={c.name} hint={c.relation}>
                  <span className="num grid size-7 place-items-center bg-inset text-[10px]">{initials(c.name)}</span>
                </Line>
              ))}
            </Panel>
          </div>

          <div className="flex flex-col gap-4">
            <Panel title="Travel documents" note="Status only · never shown in lists">
              {documents.map((d) => (
                <Line key={d.name} label={d.name} hint={d.detail}>
                  <StatusPill status={d.level} text={d.status} />
                </Line>
              ))}
            </Panel>
            <Panel title="Loyalty" className="flex-1">
              {loyalty.map((l) => (
                <Line key={l.program} label={`${l.program} · ${l.tier}`} hint={l.alliance}>
                  <span className="num text-xs text-label-2">{l.number}</span>
                </Line>
              ))}
            </Panel>
          </div>
        </div>
      </Section>

      {/* 02 Travel defaults */}
      <Section id="defaults" code="02" title="Travel defaults" footer="These defaults pre-fill search. Every field is overridable per trip.">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="flex flex-col gap-4">
          <Panel title="Where you start">
            <Line label="Home stations">
              <div className="flex flex-wrap justify-end gap-1.5">
                {stations.map((s) => (
                  <span key={s} className="num inline-flex items-center gap-1 border border-line px-2 py-0.5 text-xs">
                    {s}
                    {stations.length > 1 && (
                      <button aria-label={`Remove ${s}`} onClick={() => setStations((l) => l.filter((x) => x !== s))}
                        className="text-label-3 hover:text-label"><X size={11} /></button>
                    )}
                  </span>
                ))}
                {!stations.includes("Milano Centrale") && (
                  <button onClick={() => { haptic("light"); setStations((l) => [...l, "Milano Centrale"]); }}
                    className="hud-label inline-flex items-center gap-1 border border-live/50 px-2 py-0.5 text-live">
                    <Plus size={11} aria-hidden /> Rail station
                  </button>
                )}
              </div>
            </Line>
            <Line label="Home city" hint="Used for door-to-door ranking">
              <span className="font-mono text-xs">Milan · Europe/Rome · UTC+2</span>
            </Line>
          </Panel>
            <Panel title="Hotel" className="flex-1">
            <Toggle label="Quiet room" checked={quietRoom} onChange={setQuietRoom} />
            <Toggle label="Late checkout if offered" checked={lateCheckout} onChange={setLateCheckout} />
            </Panel>
          </div>

          <Panel title="Flight">
            <Line label="Cabin"><Select value={cabin} onChange={setCabin} options={["Economy", "Premium Economy", "Business", "First"]} /></Line>
            <Line label="Seat"><Select value={seat} onChange={setSeat} options={["Window, front", "Aisle, front", "Window", "Aisle", "Any"]} /></Line>
            <Line label="Meal"><Select value={meal} onChange={setMeal} options={["None", "Vegetarian", "Vegan", "Gluten-free", "Kosher", "Halal"]} /></Line>
            <Line label="Bags"><Select value={bags} onChange={setBags} options={["Cabin only", "1 checked", "2 checked"]} /></Line>
            <Line label="Alliance" hint="Soft preference, never a filter lock">
              <Select value={alliance} onChange={setAlliance} options={["SkyTeam", "Star Alliance", "oneworld", "None"]} />
            </Line>
          </Panel>
        </div>
      </Section>

      {/* 03 Value of time */}
      <Section id="time" code="03" title="Value of time" footer="Used to price delays and rank alternatives. The trip type picks the rate; editable per trip.">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.1fr]">
          <Panel title="Hourly rates" fill>
            {(["Work", "Leisure", "Night"] as const).map((k) => (
              <Line key={k} label={k === "Night" ? "Night · 22:00–07:00" : k}>
                <div className="flex items-center gap-2">
                  <Step label={`Lower ${k} rate`} onClick={() => setRates((r) => ({ ...r, [k]: Math.max(0, r[k] - 5) }))}>−</Step>
                  <span className="num w-16 text-center">€{rates[k]}/h</span>
                  <Step label={`Raise ${k} rate`} onClick={() => setRates((r) => ({ ...r, [k]: Math.min(500, r[k] + 5) }))}>+</Step>
                </div>
              </Line>
            ))}
          </Panel>

          <Card live className="space-y-4">
            <p className="hud-label text-live">Delay cost calculator</p>
            <div className="flex flex-wrap items-center gap-2">
              {(["Work", "Leisure"] as const).map((t) => (
                <button key={t} onClick={() => { haptic("selection"); setTripType(t); }} aria-pressed={tripType === t}
                  className={`hud-label border px-2.5 py-1.5 ${tripType === t ? "border-live bg-live/15 text-live" : "border-line text-label-2"}`}>
                  {t} trip
                </button>
              ))}
              <label className="hud-label ml-auto flex items-center gap-2 text-label-2">
                <input type="checkbox" checked={nightDelay} onChange={(e) => setNightDelay(e.target.checked)} className="accent-[var(--live)]" />
                Falls in night hours
              </label>
            </div>
            <div className="space-y-1">
              <label htmlFor="delay-hours" className="hud-label flex justify-between text-label-2">
                <span>Delay</span><span className="num text-label">{delayHours}h</span>
              </label>
              <input id="delay-hours" type="range" min={1} max={12} value={delayHours}
                onChange={(e) => setDelayHours(Number(e.target.value))} className="w-full accent-[var(--live)]" />
            </div>
            <div className="grid grid-cols-3 gap-px border border-line bg-separator">
              <Readout label="Time" value={euro(delayCost)} sub={`${delayHours}h × €${rate}`} />
              <Readout label="Meals" value={euro(meals)} sub="€18 per 2h" />
              <Readout label="Total" value={euro(delayCost + meals)} sub="logged on the incident" color="var(--watch)" />
            </div>
          </Card>
        </div>
      </Section>

      {/* 04 Alerts */}
      <Section id="alerts" code="04" title="Alerts" footer="Per-trip overrides live on the trip, not here.">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Panel title="Mode">
            <div className="m-4 flex border border-line p-0.5" role="radiogroup" aria-label="Alert mode">
              {(["Calm", "Standard", "Full"] as const).map((m) => (
                <button key={m} role="radio" aria-checked={mode === m} onClick={() => { haptic("selection"); applyMode(m); }}
                  className={`hud-label flex-1 py-2 ${mode === m ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>
                  {m}
                </button>
              ))}
            </div>
            <p className="hud-label px-4 pt-3 text-label-3">Critical · always on</p>
            {["Cancellation", "Gate change under 45 min", "Missed connection risk"].map((a) => (
              <Line key={a} label={a}>
                <span className="hud-label inline-flex items-center gap-1 text-critical"><Lock size={11} aria-hidden /> Locked on</span>
              </Line>
            ))}
            <Toggle label="Quiet hours follow Focus" checked={quietFollowsFocus} onChange={setQuietFollowsFocus} />
          </Panel>

          <Panel title="Optional">
            {optionalAlerts.map((a) => (
              <Toggle key={a} label={a === "Delay risk above threshold" ? `Delay risk above ${threshold}%` : a}
                checked={optional.includes(a)}
                onChange={(on) => setOptional((l) => (on ? [...l, a] : l.filter((x) => x !== a)))} />
            ))}
            <div className="space-y-1 px-4 py-2">
              <label htmlFor="threshold" className="hud-label text-label-3">Delay risk threshold</label>
              <input id="threshold" type="range" min={10} max={80} step={5} value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))} className="w-full accent-[var(--live)]" />
            </div>
            <Line label="Apple Watch haptics">
              <Select value={watchHaptics} onChange={setWatchHaptics} options={["Critical only", "All alerts", "Off"]} />
            </Line>
          </Panel>
        </div>
      </Section>

      {/* 05 Journey and people */}
      <Section id="journey" code="05" title="Journey and people">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Panel title="Logging">
            <Toggle label="Suggest a Contacts match when logging an encounter" checked={suggestContacts} onChange={setSuggestContacts} />
            <Toggle label="Auto-write trip blocks to Calendar" checked={calendarWrite} onChange={setCalendarWrite} />
            <Line label="Timeline retention">
              <Select value={retention} onChange={setRetention} options={["Forever", "5 years", "1 year"]} />
            </Line>
          </Panel>
          <Panel title="Export">
            <p className="hud-label px-4 pb-1 pt-3 text-label-3">Includes</p>
            <div className="flex flex-wrap gap-1.5 px-4 pb-3">
              {["Branches", "Costs", "Incidents", "People"].map((x) => {
                const on = exportIncludes.includes(x);
                return (
                  <button key={x} aria-pressed={on} onClick={() => setExportIncludes((l) => (on ? l.filter((y) => y !== x) : [...l, x]))}
                    className={`hud-label border px-2.5 py-1.5 ${on ? "border-live bg-live/15 text-live" : "border-line text-label-3 line-through"}`}>
                    {x}
                  </button>
                );
              })}
            </div>
            <Line label="Default format"><span className="font-mono text-xs">PDF debrief + JSON timeline</span></Line>
          </Panel>
        </div>
      </Section>

      {/* 06 Apple permissions */}
      <Section id="permissions" code="06" title="Apple permissions">
        <div className="glass overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left">
            <thead>
              <tr className="hud-label border-b border-separator text-label-3">
                <th className="px-4 py-3 font-normal">Service</th>
                <th className="px-4 py-3 font-normal">Status</th>
                <th className="px-4 py-3 font-normal">Feeds</th>
                <th className="px-4 py-3 text-right font-normal">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-separator">
              {perms.map((p, i) => {
                const on = p.status === "Granted" || p.status === "Limited";
                return (
                  <tr key={p.service}>
                    <td className="px-4 py-3 font-semibold">{p.service}</td>
                    <td className="px-4 py-3">
                      <StatusPill status={permissionLevel[p.status]} text={p.status} />
                      {p.note && <span className="ml-2 font-mono text-[10px] uppercase text-label-3">{p.note}</span>}
                    </td>
                    <td className="px-4 py-3 text-sm text-label-2">{p.feeds}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => {
                          haptic("selection");
                          setPerms((l) => l.map((x, j) => (j === i ? { ...x, status: on ? "Off" : "Granted" } : x)));
                        }}
                        className={`hud-label border px-2.5 py-1 ${on ? "border-critical/50 text-critical" : "border-live/50 text-live"}`}>
                        {on ? "Revoke" : "Enable"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="glass mt-4 divide-y divide-separator">
          <Toggle label="Suggest Travel Focus when a trip is active" checked={travelFocus} onChange={setTravelFocus} />
        </div>
      </Section>

      {/* 07 Privacy */}
      <Section id="privacy" code="07" title="Privacy">
        <div className="glass divide-y divide-separator">
          <Toggle label="Personalization on device only" checked={onDevice} onChange={setOnDevice} />
          <Line label="Incident and cost data" hint="Never stored on Aether servers">
            <span className="hud-label inline-flex items-center gap-1 text-on-time"><ShieldCheck size={12} aria-hidden /> iCloud private DB</span>
          </Line>
          <div className="flex flex-wrap items-center gap-3 px-4 py-3">
            <button className="hud-label inline-flex items-center gap-1.5 border border-live/50 px-3 py-2 text-live hover:bg-live/10">
              <Download size={12} aria-hidden /> Export my data
            </button>
            {confirmDelete ? (
              <span className="flex items-center gap-2">
                <span className="text-sm text-critical">Delete account and iCloud data?</span>
                <button onClick={() => { haptic("critical"); setConfirmDelete(false); }}
                  className="hud-label bg-critical px-3 py-2 font-bold text-black">Delete</button>
                <button onClick={() => setConfirmDelete(false)} className="hud-label border border-line px-3 py-2 text-label-2">Cancel</button>
              </span>
            ) : (
              <button onClick={() => setConfirmDelete(true)}
                className="hud-label inline-flex items-center gap-1.5 border border-critical/50 px-3 py-2 text-critical hover:bg-critical/10">
                <Trash2 size={12} aria-hidden /> Delete account
              </button>
            )}
          </div>
        </div>
      </Section>
    </div>
  );
}

function Section({ id, code, title, footer, children }: { id: string; code: string; title: string; footer?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-16 space-y-3">
      <SectionLabel code={code}>{title}</SectionLabel>
      {children}
      {footer && <p className="font-mono text-[11px] uppercase tracking-wide text-label-3">{footer}</p>}
    </section>
  );
}

// Panels stretch to their grid row; `fill` spreads the rows evenly over that height.
function Panel({ title, note, fill, className = "", children }: { title: string; note?: string; fill?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div className={`glass flex flex-col ${className}`}>
      <div className="flex items-center justify-between border-b border-separator px-4 py-2.5">
        <p className="hud-label text-label-2">{title}</p>
        {note && <p className="hud-label text-label-3">{note}</p>}
      </div>
      <div className={`flex-1 divide-y divide-separator ${fill ? "grid auto-rows-fr" : ""}`}>{children}</div>
    </div>
  );
}

function Line({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-2.5">
      <div className="min-w-0">
        <p>{label}</p>
        {hint && <p className="text-xs text-label-3">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Fact({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: string; accent?: boolean }) {
  return (
    <div className="bg-black p-3">
      <dt className="hud-label flex items-center gap-1.5 text-label-3">{icon}{label}</dt>
      <dd className={`mt-1 font-mono text-xs ${accent ? "text-on-time" : ""}`}>{value}</dd>
    </div>
  );
}

function Readout({ label, value, sub, color }: { label: string; value: string; sub: string; color?: string }) {
  return (
    <div className="bg-black p-3">
      <p className="hud-label text-label-3">{label}</p>
      <p className="num text-xl" style={{ color }}>{value}</p>
      <p className="font-mono text-[10px] uppercase text-label-3">{sub}</p>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-2.5">
      <span>{label}</span>
      <button role="switch" aria-checked={checked} aria-label={label}
        onClick={() => { haptic("selection"); onChange(!checked); }}
        className={`relative h-6 w-11 shrink-0 border transition-colors ${checked ? "border-live bg-live/20" : "border-line bg-inset"}`}>
        <span className={`absolute left-0 top-[3px] size-4 transition-transform ${checked ? "translate-x-[22px] bg-live" : "translate-x-[3px] bg-label-2"}`} />
      </button>
    </div>
  );
}

function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}
      className="border border-line bg-black px-2 py-1 font-mono text-xs uppercase text-label outline-none focus:border-live">
      {options.map((o) => <option key={o}>{o}</option>)}
    </select>
  );
}

function Step({ onClick, label, children }: { onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label}
      className="num grid size-7 place-items-center border border-line text-sm hover:border-live hover:text-live">
      {children}
    </button>
  );
}
