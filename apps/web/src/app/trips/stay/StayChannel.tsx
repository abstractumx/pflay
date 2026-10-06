"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Building2, Plus, Radio } from "lucide-react";
import { icons } from "@/components/icons";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import {
  messages as initialMessages, pinned, requests as initialRequests, staff,
  type IconName, type Message, type Status, type StayRequest,
} from "@/lib/data";
import { euro, initials } from "@/lib/format";
import Link from "next/link";
import { haptic } from "@/lib/haptics";
import { useTrip } from "@/lib/store";
import { incidentOf } from "@/lib/journey";
import { arrival, hotelEta } from "@/lib/schedule";

const requestStatus: Record<StayRequest["state"], Status> = {
  Requested: "watch", Accepted: "onTime", Done: "onTime", Declined: "critical",
};

const quickRequests: { title: string; icon: IconName }[] = [
  { title: "Early check-in", icon: "sunrise" },
  { title: "Late checkout", icon: "moon" },
  { title: "Issue: no hot water", icon: "alert" },
];

// Guest ↔ property channel. Spec: product doc §5.11.
export default function StayChannel() {
  const { addNode } = useTrip();
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [requests, setRequests] = useState(initialRequests);
  const [draft, setDraft] = useState("");
  const [shareArrival, setShareArrival] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const count = useRef(0);

  useEffect(() => {
    if (messages.length > initialMessages.length) endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    haptic("light");
    count.current += 1;
    addNode({
      type: "note", title: "Message to The Greenwich", detail: trimmed.length > 90 ? `${trimmed.slice(0, 90)}…` : trimmed,
      place: "Stay channel · The Greenwich", coords: "40.7197N 074.0100W", source: "Stay channel", origin: "/trips/stay",
    });
    setMessages((m) => [...m, { id: `g${count.current}`, from: "guest", text: trimmed, time: "Just now" }]);
    setDraft("");
    setTimeout(() => {
      haptic("success");
      setMessages((m) => [
        ...m,
        { id: `s${count.current}`, from: { name: "Marcus Hill", role: "Front desk" },
          text: "Got it, thank you! We'll have everything ready for you.", time: "Just now" },
      ]);
    }, 2000);
  };

  const addRequest = (title: string, icon: IconName) => {
    haptic("light");
    setMenuOpen(false);
    const issue = title.startsWith("Issue");
    const node = addNode({
      type: issue ? "incident" : "note", title: issue ? title.replace("Issue: ", "Hotel issue: ") : `Requested: ${title}`,
      detail: issue ? "Reported in the Stay channel · response time 30 min · escalates to manager" : "Request card sent to the front desk",
      place: "The Greenwich", coords: "40.7197N 074.0100W", source: "Stay channel", origin: "/trips/stay",
      ...(issue ? { incident: incidentOf("Other", { payer: "Unknown", impact: "Safe" }) } : {}),
    });
    setRequests((r) => [{ id: `r${Date.now()}`, title, icon, state: "Requested", node }, ...r]);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.3fr]">
      <aside className="space-y-4">
        <Card className="flex items-center gap-3">
          <span className="grid size-14 place-items-center rounded-[2px] border border-live/40 bg-live/10 text-live">
            <Building2 aria-hidden />
          </span>
          <div className="flex-1">
            <p className="font-display text-xl font-semibold">The Greenwich</p>
            <p className="text-sm text-label-2">Ref GRW-48213 · 2 nights · King room</p>
          </div>
          <StatusPill status="onTime" text="Confirmed" />
        </Card>

        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {staff.map((p) => (
              <span key={p.name} className="glass flex items-center gap-2 py-1.5 pl-1.5 pr-3">
                <span className="num grid size-8 place-items-center bg-inset text-[11px]">{initials(p.name)}</span>
                <span className="text-sm leading-tight">
                  <span className="block font-semibold">{p.name}</span>
                  <span className="block text-xs text-label-2">{p.role}</span>
                </span>
              </span>
            ))}
          </div>
          <p className="text-xs text-label-3">Usually replies in 15 min · local time 08:12</p>
        </div>

        <Card className="space-y-2">
          <SectionLabel>Pinned</SectionLabel>
          {pinned.map((p) => {
            const Icon = icons[p.icon];
            return (
              <p key={p.text} className="flex items-center gap-2">
                <Icon size={16} aria-hidden className="text-label-2" /> {p.text}
              </p>
            );
          })}
        </Card>

        <Card live className="space-y-3">
          <p className="hud-label flex items-center gap-1.5 text-live">
            <Radio size={14} aria-hidden /> From your Command Center
          </p>
          <p className="font-semibold">Arrival now ≈ {hotelEta}. Tell the front desk?</p>
          <label className="flex items-center justify-between text-sm">
            Share live arrival time
            <input type="checkbox" checked={shareArrival} onChange={(e) => setShareArrival(e.target.checked)}
              className="size-5 accent-[var(--live)]" />
          </label>
          <button
            onClick={() => send(`Quick heads-up: my flight lands at JFK ${arrival}, so I'll arrive around ${hotelEta}.`)}
            className="hud-label bg-live px-4 py-2.5 text-[11px]! font-bold text-black hover:brightness-110"
          >
            Send update
          </button>
        </Card>

        <section className="space-y-2">
          <SectionLabel>Requests</SectionLabel>
          {requests.map((r) => {
            const Icon = icons[r.icon];
            return (
              <Card key={r.id} className="flex items-center gap-3 animate-[rise_0.3s_ease-out]">
                <Icon size={18} className="text-accent" aria-hidden />
                <div className="flex-1">
                  <p>{r.title}</p>
                  {r.price && <p className="text-sm text-label-2">{euro(r.price)}</p>}
                  {r.node && <Link href={`/trips/journey#node=${r.node}`} className="hud-label text-live">On timeline →</Link>}
                </div>
                <StatusPill status={requestStatus[r.state]} text={r.state} />
              </Card>
            );
          })}
        </section>
      </aside>

      <section className="glass flex min-h-[32rem] flex-col p-0 lg:sticky lg:top-8 lg:max-h-[calc(100dvh-4rem)]" aria-label="Conversation">
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.map((m) => {
            const guest = m.from === "guest";
            return (
              <div key={m.id} className={`flex flex-col gap-1 animate-[rise_0.3s_ease-out] ${guest ? "items-end pl-12" : "items-start pr-12"}`}>
                {typeof m.from !== "string" && (
                  <span className="text-xs text-label-2">{m.from.name} · {m.from.role}</span>
                )}
                <p className={`rounded-[2px] border px-3.5 py-2 text-[15px] ${guest ? "border-live/40 bg-live/10 text-label" : "border-line bg-white/[0.03]"}`}>{m.text}</p>
                <span className="text-[11px] text-label-3">{m.time}</span>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>
        <form
          onSubmit={(e) => { e.preventDefault(); send(draft); }}
          className="relative flex items-end gap-2 border-t border-separator p-3"
        >
          <button type="button" aria-label="New request" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}
            className="grid size-9 shrink-0 place-items-center bg-live text-black">
            <Plus size={20} />
          </button>
          {menuOpen && (
            <div className="glass absolute bottom-14 left-3 z-10 w-56 overflow-hidden p-1" role="menu">
              {quickRequests.map((q) => {
                const Icon = icons[q.icon];
                return (
                  <button key={q.title} type="button" role="menuitem" onClick={() => addRequest(q.title, q.icon)}
                    className="flex w-full items-center gap-2 rounded-[2px] px-3 py-2 text-left hover:bg-inset">
                    <Icon size={16} aria-hidden /> {q.title}
                  </button>
                );
              })}
            </div>
          )}
          <label className="sr-only" htmlFor="composer">Message the property</label>
          <textarea
            id="composer"
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(draft); }
            }}
            placeholder="Message the property"
            className="max-h-32 flex-1 resize-none rounded-[2px] bg-inset px-3.5 py-2 outline-none placeholder:text-label-3 focus:ring-2 focus:ring-accent"
          />
          <button type="submit" aria-label="Send" disabled={!draft.trim()}
            className="grid size-9 shrink-0 place-items-center bg-live text-black disabled:opacity-30">
            <ArrowUp size={20} />
          </button>
        </form>
      </section>
    </div>
  );
}
