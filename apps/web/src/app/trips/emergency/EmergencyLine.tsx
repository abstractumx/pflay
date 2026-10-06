"use client";

import { useEffect, useRef, useState } from "react";
import { Ambulance, ArrowUp, Landmark, Link2, Navigation, MapPin, MessageSquare, Paperclip, Phone, Video, WifiOff, X } from "lucide-react";
import { StatusPill } from "@/components/ui";
import { localEmergency, nearestJails, partnerLines, type PartnerLine } from "@/lib/emergency";
import { appleMaps } from "@/lib/schedule";
import { useTrip } from "@/lib/store";
import { haptic } from "@/lib/haptics";

interface Msg { from: "you" | "partner"; text: string }

// Emergency line. Spec: product doc §5.14. The demo never dials or opens FaceTime.
export default function EmergencyLine() {
  const { nodes, addNode } = useTrip();
  const [offline, setOffline] = useState(false);
  const [shareLocation, setShareLocation] = useState(true);
  const [attachId, setAttachId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [chatWith, setChatWith] = useState<PartnerLine | null>(null);

  // Deep link from an incident node: /trips/emergency#attach=<node id>
  useEffect(() => {
    const t = setTimeout(() => {
      const m = window.location.hash.match(/^#attach=([\w-]+)$/);
      if (m) setAttachId(m[1]);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const attached = nodes.find((n) => n.id === attachId);
  // Every contact attempt is timestamped on the Journey Timeline.
  const log = (title: string, detail: string) =>
    addNode({ type: "note", title, detail: attached ? `${detail} · attached: ${attached.title} + pack diff` : detail, place: "Malpensa T1 airside",
      coords: "45.6309N 008.7290E", source: "Emergency line", origin: "/trips/emergency", links: [] });
  const show = (text: string, title?: string) => {
    haptic("light");
    setNotice(text);
    if (title) log(title, text);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-label-2">Aether does not replace local emergency numbers and does not run any response. It connects you to the lines you already have.</p>
        <label className="hud-label ml-auto flex items-center gap-1.5 text-label-3">
          <input type="checkbox" checked={offline} onChange={(e) => setOffline(e.target.checked)} className="accent-[var(--critical)]" />
          Simulate offline
        </label>
      </div>

      {offline && (
        <p className="hud-label flex items-center gap-2 border border-watch/40 bg-watch/5 px-3 py-2 text-watch">
          <WifiOff size={13} aria-hidden /> Offline · phone numbers still dial · chat and FaceTime wait for a connection
        </p>
      )}

      {notice && (
        <div role="status" className="flex items-center gap-3 border border-line bg-white/[0.03] px-3 py-2">
          <span className="hud-label text-label-3">Demo</span>
          <p className="flex-1 font-mono text-xs">{notice}</p>
          <a href="/trips/journey" className="hud-label text-live">Logged on timeline →</a>
          <button onClick={() => setNotice(null)} aria-label="Dismiss" className="text-label-3 hover:text-label"><X size={14} /></button>
        </div>
      )}

      {/* Local number: always first. */}
      <section aria-label="Local emergency number" className="glass border-critical/60! p-5" style={{ ["--b" as string]: "var(--critical)" }}>
        <div className="flex flex-wrap items-center gap-5">
          <div className="grid size-16 place-items-center border border-critical/60 bg-critical/10">
            <Ambulance className="text-critical" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <p className="hud-label text-critical">Local emergency · {localEmergency.country}</p>
            <p className="num text-5xl font-semibold text-critical">{localEmergency.number}</p>
            <p className="font-mono text-xs uppercase text-label-2">{localEmergency.covers} · dialed by your phone app</p>
          </div>
          <button onClick={() => show(`Would hand ${localEmergency.number} to the Phone app (tel:${localEmergency.number}). Works offline.`, `Emergency call ${localEmergency.number} (demo)`)}
            className="hud-label inline-flex items-center gap-2 bg-critical px-5 py-3 text-[12px]! font-bold text-black">
            <Phone size={15} aria-hidden /> Call {localEmergency.number}
          </button>
        </div>
        <p className="mt-4 border-t border-critical/25 pt-3 font-mono text-[11px] uppercase text-label-3">
          Police and ambulance stay on the official number. A contracted assistance desk below is not a substitute dispatch.
        </p>
      </section>

      {attached && (
        <div className="flex flex-wrap items-center gap-3 border border-live/40 bg-live/5 px-4 py-3">
          <Paperclip size={14} className="text-live" aria-hidden />
          <p className="flex-1 text-sm">
            Attaching to your next contact: <span className="font-semibold">{attached.title}</span> ({attached.time}, {attached.place}) and the pack diff.
          </p>
          <button onClick={() => setAttachId(null)} className="hud-label text-label-3 hover:text-label">Remove</button>
        </div>
      )}

      <section aria-label="Partner lines" className="space-y-3">
        <h2 className="hud-label flex items-center gap-3 text-label-2">
          <span className="text-critical">{"//"}</span> Partner lines on this trip <span className="h-px flex-1 bg-separator" aria-hidden />
        </h2>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {partnerLines.map((p) => (
            <article key={p.id} className="glass space-y-3 p-4" style={{ ["--b" as string]: "color-mix(in srgb, var(--critical) 55%, transparent)" }}>
              <div className="flex flex-wrap items-start gap-2">
                <p className="flex-1 font-semibold">{p.name}</p>
                {p.labels.map((l) => (
                  <span key={l} className="hud-label border border-line px-1.5 py-0.5 text-label-2">{l}</span>
                ))}
              </div>
              <p className="text-sm text-label-2">{p.covers}</p>
              <p className="font-mono text-[11px] uppercase text-label-3">
                {p.hours} · {p.phone}{p.assistanceDesk ? " · contracted assistance desk" : ""}
              </p>
              <div className="flex flex-wrap gap-2">
                <Action icon={<Phone size={12} />} label="Call" onClick={() => show(`Would hand ${p.phone} to the Phone app. Works offline.`, `Called ${p.name} (demo)`)} />
                {p.chat && (
                  <Action icon={<MessageSquare size={12} />} label="Chat" disabled={offline}
                    onClick={() => { haptic("selection"); setChatWith(p); log(`Chat opened · ${p.name}`, "Trip OP-0412 and phase attached"); }} />
                )}
                {p.facetime ? (
                  <Action icon={<Video size={12} />} label="FaceTime" disabled={offline}
                    onClick={() => show(`Would open FaceTime with ${p.facetime}. Aether does not proxy the call.`, `FaceTime ${p.name} (demo)`)} />
                ) : p.secureLink ? (
                  <Action icon={<Link2 size={12} />} label={p.secureLink} disabled={offline}
                    onClick={() => show(`No FaceTime endpoint published. Would open the partner's own link: ${p.secureLink}.`)} />
                ) : null}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section aria-label="Nearest jail" className="space-y-3">
        <h2 className="hud-label flex items-center gap-3 text-label-2">
          <span className="text-critical">{"//"}</span> Nearest jail <span className="h-px flex-1 bg-separator" aria-hidden />
        </h2>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {nearestJails.map((j) => (
            <article key={j.id} className="glass space-y-2 p-4" style={{ ["--b" as string]: "color-mix(in srgb, var(--critical) 55%, transparent)" }}>
              <div className="flex flex-wrap items-start gap-2">
                <Landmark size={14} className="mt-1 text-critical" aria-hidden />
                <p className="flex-1 font-semibold">{j.name}</p>
                <span className="hud-label border border-line px-1.5 py-0.5 text-label-2">{j.when}</span>
              </div>
              <p className="text-sm text-label-2">{j.address.split(", ").slice(1).join(", ")}</p>
              <p className="font-mono text-[11px] uppercase text-label-3">
                {j.distanceKm} km · {j.driveMin} min drive from {j.near} (Maps estimate) · {j.authority} · {j.phone}
              </p>
              <div className="flex flex-wrap gap-2">
                <a href={appleMaps(j.address, "drive")} target="_blank" rel="noreferrer" onClick={() => haptic("light")}
                  className="hud-label inline-flex items-center gap-1.5 border border-critical/50 px-2.5 py-1.5 text-label hover:bg-critical/10">
                  <Navigation size={12} /> Apple Maps
                </a>
                <Action icon={<Phone size={12} />} label="Call" onClick={() => show(`Would hand ${j.phone} to the Phone app. Works offline.`, `Called ${j.name} (demo)`)} />
              </div>
            </article>
          ))}
        </div>
        <p className="font-mono text-[11px] uppercase text-label-3">
          If someone on the trip is detained: call the consulate and the legal line above. Sample data, verify with local police.
        </p>
      </section>

      {chatWith && (
        <ChatPanel partner={chatWith} offline={offline} attached={attached ? `${attached.title} · ${attached.time}` : null}
          shareLocation={shareLocation} setShareLocation={setShareLocation} onClose={() => setChatWith(null)} />
      )}
    </div>
  );
}

function Action({ icon, label, onClick, disabled }: { icon: React.ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} title={disabled ? "Waits for a connection" : undefined}
      className="hud-label inline-flex items-center gap-1.5 border border-critical/50 px-2.5 py-1.5 text-label hover:bg-critical/10 disabled:border-line disabled:text-label-3 disabled:hover:bg-transparent">
      {icon} {label}
    </button>
  );
}

function ChatPanel({ partner, offline, attached, shareLocation, setShareLocation, onClose }: {
  partner: PartnerLine; offline: boolean; attached: string | null;
  shareLocation: boolean; setShareLocation: (v: boolean) => void; onClose: () => void;
}) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const send = () => {
    const text = draft.trim();
    if (!text || offline) return;
    haptic("light");
    setMessages((m) => [...m, { from: "you", text }]);
    setDraft("");
    setTimeout(() => {
      haptic("success");
      setMessages((m) => [...m, { from: "partner", text: `${partner.name.split(" · ")[0]}: case opened with your trip reference. An agent will reply here within 5 minutes.` }]);
    }, 1800);
  };

  return (
    <section aria-label={`Chat with ${partner.name}`} className="glass border-critical/50! p-0" style={{ ["--b" as string]: "var(--critical)" }}>
      <header className="flex items-center gap-3 border-b border-separator px-4 py-3">
        <MessageSquare size={14} className="text-critical" aria-hidden />
        <p className="flex-1 font-semibold">{partner.name}</p>
        <StatusPill status="info" text={partner.hours.split(" · ")[0]} />
        <button onClick={onClose} aria-label="Close chat" className="text-label-3 hover:text-label"><X size={16} /></button>
      </header>
      <div className="flex flex-wrap items-center gap-2 border-b border-separator px-4 py-2.5">
        <span className="hud-label text-label-3">Attached</span>
        <Chip text="Trip OP-0412" />
        <Chip text="Phase: Pre-flight" />
        {attached && <Chip text={attached} />}
        {attached && <Chip text="Pack diff" />}
        <label className="hud-label ml-auto flex items-center gap-1.5 text-label-2">
          <input type="checkbox" checked={shareLocation} onChange={(e) => setShareLocation(e.target.checked)} className="accent-[var(--critical)]" />
          <MapPin size={11} aria-hidden /> Share location
        </label>
      </div>
      <div className="max-h-72 min-h-32 space-y-3 overflow-y-auto p-4" role="log">
        {messages.length === 0 && <p className="text-sm text-label-3">Describe what happened. The partner sees the attachments above.</p>}
        {messages.map((m, i) => (
          <p key={i} className={`max-w-[80%] border px-3 py-2 text-[15px] ${m.from === "you" ? "ml-auto border-critical/40 bg-critical/10" : "border-line bg-white/[0.03]"}`}>
            {m.text}
          </p>
        ))}
        <div ref={endRef} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex gap-2 border-t border-separator p-3">
        <label className="sr-only" htmlFor="sos-draft">Message</label>
        <input id="sos-draft" value={draft} onChange={(e) => setDraft(e.target.value)} disabled={offline}
          placeholder={offline ? "Waiting for a connection" : "Message"}
          className="flex-1 border border-line bg-black px-3 py-2 text-sm outline-none focus:border-critical disabled:opacity-50" />
        <button type="submit" aria-label="Send" disabled={offline || !draft.trim()}
          className="grid size-9 place-items-center bg-critical text-black disabled:opacity-30"><ArrowUp size={18} /></button>
      </form>
    </section>
  );
}

function Chip({ text }: { text: string }) {
  return <span className="hud-label border border-line px-1.5 py-0.5 text-label-2">{text}</span>;
}
