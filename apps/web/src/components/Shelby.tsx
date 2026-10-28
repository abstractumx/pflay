"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AudioLines, Mic, MicOff, Square, Volume2, X } from "lucide-react";
import { StatusPill } from "@/components/ui";
import { useBusiness } from "@/lib/businessStore";
import { haptic } from "@/lib/haptics";
import { morningBrief, spoken, type BriefItem, type Line, type Mood } from "@/lib/shelby";
import { useTrip } from "@/lib/store";

// SHELBY, the morning assistant: a panel opened from the orb (bottom right), or by itself the first time the app is
// opened each morning, or from the `#shelby` deep link. It reads the brief aloud with the browser's speech synthesis, preferring on-device voices so
// the brief is not sent to a cloud voice, and takes a few spoken commands where the browser can listen. Sample data.

type Part = "all" | "day" | "branches" | "next";

// Speech recognition is not in TypeScript's DOM lib yet; only what is used here.
interface Recognition {
  lang: string; interimResults: boolean; maxAlternatives: number; processLocally?: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
  start: () => void; stop: () => void;
}
type RecognitionCtor = new () => Recognition;
const recognitionCtor = (): RecognitionCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

const AUTO_KEY = "shelby:auto", SEEN_KEY = "shelby:greeted";
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private window: no memory, still works */ } },
};
const localDay = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

// What to tell the user when listening fails (the recognition error codes), instead of silently going back to idle.
const listenError: Record<string, string> = {
  "not-allowed": "Microphone blocked. Allow it in the site settings, then tap Ask.",
  "service-not-allowed": "Speech recognition is turned off in this browser.",
  "audio-capture": "No microphone found.",
  "no-speech": "I didn't hear anything. Tap Ask and speak.",
  network: "The browser's speech service can't be reached.",
};

// One voice: the most natural-sounding woman's voice the device has, any accent. Browsers do not say a voice's gender,
// so it is told by name: `natural` lists female voices, most human first (Apple, Microsoft, Google); known male and
// novelty voices are never used. On-device voices first (so the brief is not sent to a cloud voice), and a downloaded
// Premium / Enhanced copy beats the compact one, which sounds robotic.
const natural = ["ava", "samantha", "allison", "zoe", "serena", "kate", "stephanie", "susan", "karen", "moira", "tessa", "fiona", "victoria",
  "kathy", "veena", "catherine", "aria", "jenny", "michelle", "emma", "sonia", "libby", "hazel", "zira", "female"];
const male = /\b(daniel|alex|fred|tom|oliver|arthur|aaron|gordon|lee|rishi|aman|ralph|albert|bruce|junior|rocko|reed|eddy|grandpa|david|mark|george|ryan|guy|thomas|james|william|brian|christopher|eric|male|man)\b/i;
const quality = /premium|enhanced|natural|neural/i;
const rankOf = (v: SpeechSynthesisVoice) => natural.findIndex((n) => new RegExp(`\\b${n}\\b`, "i").test(v.name));
// Each sentence's mood moves pitch and pace a little around the voice's own: brighter and quicker to open, steady for
// facts, quicker for what is urgent, slower and warmer to sign off.
const mood: Record<Mood, { pitch: number; rate: number }> = {
  bright: { pitch: 1.12, rate: 1.02 },
  calm: { pitch: 1, rate: 0.98 },
  urgent: { pitch: 1.06, rate: 1.08 },
  warm: { pitch: 0.96, rate: 0.92 },
};
function pickVoice() {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en") && !male.test(v.name) && rankOf(v) >= 0);
  const local = voices.filter((v) => v.localService);
  const pool = local.length ? local : voices;
  const score = (v: SpeechSynthesisVoice) => (quality.test(v.name) ? 0 : 100) + rankOf(v); // lower is better
  return [...pool].sort((x, y) => score(x) - score(y))[0] ?? null;
}

export default function Shelby() {
  const { nodes, business } = useTrip();
  const { plan, contracts, assets, ops } = useBusiness();
  const [open, setOpen] = useState(false);
  const [hour, setHour] = useState<number | null>(null);
  const [auto, setAuto] = useState(true);
  const [voiceName, setVoiceName] = useState("");
  const [speaking, setSpeaking] = useState<Part | null>(null);
  const [line, setLine] = useState(-1);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [hint, setHint] = useState("");
  const [canSpeak, setCanSpeak] = useState(false);
  const [canListen, setCanListen] = useState(false);
  const rec = useRef<Recognition | null>(null);

  const brief = morningBrief({ nodes, business, plan, contracts, assets, ops, hour });

  // Client only: the clock, what the browser can do and the once-a-morning greeting.
  useEffect(() => {
    const t = setTimeout(() => {
      const now = new Date();
      setHour(now.getHours());
      setCanSpeak("speechSynthesis" in window);
      setCanListen(!!recognitionCtor());
      const on = store.get(AUTO_KEY) !== "off";
      setAuto(on);
      if (window.location.hash === "#shelby") setOpen(true); // deep link
      else if (on && now.getHours() >= 4 && now.getHours() < 12 && store.get(SEEN_KEY) !== localDay(now)) {
        store.set(SEEN_KEY, localDay(now));
        setOpen(true);
      }
    }, 600);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => () => { if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel(); }, []);

  const linesFor = (part: Part) => {
    const l = brief.script;
    if (part === "all") return l;
    if (part === "day") return l.filter((x) => x.part === "intro" || x.part === "day");
    return l.filter((x) => x.part === part);
  };

  const stop = () => {
    window.speechSynthesis?.cancel();
    setSpeaking(null);
    setLine(-1);
  };

  // Speaking needs a user gesture in most browsers, so it always starts from a tap or a spoken command.
  const speak = (part: Part, lines: Line[] = linesFor(part)) => {
    if (!canSpeak) return;
    // Chrome loads its voices late: wait for them, or the system default voice (often male) would speak.
    if (!window.speechSynthesis.getVoices().length) {
      window.speechSynthesis.addEventListener("voiceschanged", () => speak(part, lines), { once: true });
      return;
    }
    window.speechSynthesis.cancel();
    const voice = pickVoice();
    setVoiceName(voice?.name ?? "");
    haptic("light");
    setSpeaking(part);
    lines.forEach((line, k) => {
      const u = new SpeechSynthesisUtterance(line.text);
      if (voice) u.voice = voice;
      u.lang = voice?.lang ?? "en-GB";
      u.rate = mood[line.mood].rate;
      u.pitch = mood[line.mood].pitch;
      u.onstart = () => setLine(brief.script.indexOf(line));
      if (k === lines.length - 1) u.onend = () => { setSpeaking(null); setLine(-1); };
      window.speechSynthesis.speak(u);
    });
  };

  // Spoken commands: brief, day, branches, next, a branch's city, stop.
  const command = (said: string) => {
    const t = said.toLowerCase();
    setHeard(said);
    if (/\b(stop|quiet|enough)\b/.test(t)) return stop();
    const branch = brief.branches.find((b) => t.includes(b.city.toLowerCase()));
    if (branch) {
      const lc = (x: string) => `${x.charAt(0).toLowerCase()}${x.slice(1)}`;
      const lines: Line[] = branch.checks.length ? [
        { part: "branches", mood: "calm", text: `${branch.city}? ${branch.checks.length === 1 ? "Just one thing" : `${branch.checks.length} things`} there.` },
        ...branch.checks.map((c, k): Line => ({ part: "branches", mood: c.status === "critical" ? "urgent" : "calm", text: `${k === 0 ? "First" : "Then"}, ${lc(c.text)}.` })),
      ] : [{ part: "branches", mood: "bright", text: `${branch.city} is all clear. ${branch.head} has nothing waiting on you.` }];
      return speak("branches", lines.map((l) => ({ ...l, text: spoken(l.text) })));
    }
    if (/\b(branch|branches|check)/.test(t)) return speak("branches");
    if (/\b(next|to do|todo|priorit|first)/.test(t)) return speak("next");
    if (/\b(day|today|schedule|agenda|calendar)\b/.test(t)) return speak("day");
    if (/\b(brief|morning|everything|hello|hi|hey)\b/.test(t)) return speak("all");
    const ask = "Ask me for your day, your branches, a city, or your next three things.";
    speak("all", [{ part: "intro", mood: "warm", text: `Sorry love, I missed that. ${ask}` }]);
  };

  // On-device first; if the browser has no on-device model for the language (Chrome until its speech pack is
  // installed), listen again with the browser's own service, which the footer discloses.
  const listen = (local = true) => {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    if (listening && local) return quiet();
    stop();
    setHeard("");
    setHint("");
    const r = new Ctor();
    r.lang = "en-US";
    r.interimResults = false;
    r.maxAlternatives = 1;
    const onDevice = local && "processLocally" in r;
    if (onDevice) r.processLocally = true;
    let got = false, failed = "";
    r.onresult = (e) => { if (rec.current !== r) return; got = true; command(e.results[0][0].transcript); };
    r.onerror = (e) => { failed = e.error; };
    r.onend = () => {
      if (rec.current !== r) return;
      if (onDevice && (failed === "language-not-supported" || failed === "service-not-allowed")) return listen(false);
      setListening(false);
      if (failed === "aborted") return;
      if (failed) setHint(listenError[failed] ?? `Couldn't listen (${failed}).`);
      else if (!got) setHint(listenError["no-speech"]);
    };
    rec.current = r;
    setListening(true);
    haptic("selection");
    try { r.start(); } catch { rec.current = null; setListening(false); setHint("Couldn't start the microphone. Tap Ask again."); }
  };

  // Stopped by hand (tap Ask again, or close): forget the session so its end is not reported as an error.
  const quiet = () => {
    const r = rec.current;
    rec.current = null;
    r?.stop();
    setListening(false);
  };

  const toggleAuto = () => {
    const on = !auto;
    setAuto(on);
    store.set(AUTO_KEY, on ? "on" : "off");
  };

  const close = () => { stop(); quiet(); setOpen(false); };
  const urgent = brief.next.filter((n) => n.status === "critical").length;

  return (
    <>
      <button
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        aria-controls="shelby-panel"
        aria-label={open ? "Close Shelby" : `Open Shelby, your morning assistant${urgent ? `, ${urgent} urgent` : ""}`}
        className="fixed bottom-20 right-4 z-40 flex size-12 items-center justify-center border border-live/60 bg-black/90 text-live backdrop-blur hover:bg-live/10 md:bottom-6 md:right-6"
      >
        <span className={`absolute inset-0 border border-live/40 ${speaking || listening ? "motion-safe:animate-ping" : ""}`} aria-hidden />
        <AudioLines size={20} aria-hidden />
        {urgent > 0 && !open && <span className="num absolute -right-1.5 -top-1.5 bg-critical px-1 text-[10px] font-bold text-black">{urgent}</span>}
      </button>

      {open && (
        <section id="shelby-panel" aria-label="Shelby · morning brief"
          className="glass live fixed inset-x-4 bottom-36 z-40 flex max-h-[70dvh] flex-col bg-black/95 backdrop-blur md:inset-x-auto md:bottom-20 md:right-6 md:w-[420px]">
          <header className="flex items-start gap-3 border-b border-separator px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="hud-label text-live">Shelby · Assistant · {brief.date}</p>
              <h2 className="font-display text-xl font-bold uppercase tracking-[0.12em]">{brief.greeting}</h2>
            </div>
            <button onClick={close} aria-label="Close Shelby" className="text-label-3 hover:text-label"><X size={16} aria-hidden /></button>
          </header>

          {/* One line at every width: no wrapping, tighter tracking, fixed-width labels (Ask keeps its width while listening). */}
          <div className="flex flex-nowrap items-center gap-1.5 border-b border-separator px-4 py-2.5 [&>button]:shrink-0 [&>button]:whitespace-nowrap [&>button]:tracking-[0.08em]">
            {speaking ? (
              <button onClick={stop} className="hud-label flex items-center gap-1 border border-critical/60 px-1.5 py-1 text-critical hover:bg-critical/10">
                <Square size={11} aria-hidden /> Stop
              </button>
            ) : (
              <button onClick={() => speak("all")} disabled={!canSpeak}
                className="hud-label flex items-center gap-1 border border-live/60 bg-live/10 px-1.5 py-1 text-live hover:bg-live/20 disabled:opacity-40">
                <Volume2 size={12} aria-hidden /> Brief
              </button>
            )}
            {(["day", "branches", "next"] as const).map((p) => (
              <button key={p} onClick={() => speak(p)} disabled={!canSpeak}
                className={`hud-label border px-1.5 py-1 disabled:opacity-40 ${speaking === p ? "border-live text-live" : "border-line text-label-2 hover:border-live hover:text-live"}`}>
                {p === "next" ? "Next 3" : p}
              </button>
            ))}
            {canListen && (
              <button onClick={() => listen()} aria-pressed={listening} aria-label={listening ? "Stop listening" : "Ask Shelby by voice"}
                className={`hud-label ml-auto flex items-center gap-1 border px-1.5 py-1 ${listening ? "border-live bg-live/10 text-live" : "border-line text-label-2 hover:border-live hover:text-live"}`}>
                {listening ? <MicOff size={12} aria-hidden /> : <Mic size={12} aria-hidden />} <span className={`max-sm:sr-only ${listening ? "blink" : ""}`}>Ask</span>
              </button>
            )}
          </div>
          {(hint || heard) && (
            <p role="status" className={`border-b border-separator px-4 py-1.5 font-mono text-[11px] ${hint ? "text-watch" : "text-label-3"}`}>
              {hint || <>You said: “{heard}”</>}
            </p>
          )}

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3">
            <Block title="Next 3" code="01" items={brief.next} numbered active={speaking === "next" || (speaking === "all" && brief.script[line]?.part === "next")} onGo={close} />
            <Block title="Today" code="02" items={brief.day} empty="Calendar clear." active={speaking === "day" || (speaking === "all" && brief.script[line]?.part === "day")} onGo={close} />
            <div>
              <p className={`hud-label mb-1.5 ${speaking === "branches" ? "text-live" : "text-label-3"}`}>03 · Branches</p>
              <ul className="divide-y divide-separator border border-line">
                {brief.branches.map((b) => (
                  <li key={b.id} className="px-3 py-2">
                    <details>
                      <summary className="flex cursor-pointer list-none items-center gap-2">
                        <span className="flex-1 font-display text-sm font-semibold uppercase tracking-[0.12em]">{b.city}</span>
                        <span className="font-mono text-[10px] text-label-3">{b.checks.length ? `${b.checks.length} check${b.checks.length === 1 ? "" : "s"}` : "clear"}</span>
                        <StatusPill status={b.status} text={b.checks.length ? undefined : "Clear"} />
                      </summary>
                      {b.checks.length > 0 && (
                        <ul className="mt-2 space-y-1.5">
                          {b.checks.map((c) => <Row key={c.id} item={c} onGo={close} />)}
                        </ul>
                      )}
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <footer className="space-y-1 border-t border-separator px-4 py-2.5">
            <label className="hud-label flex cursor-pointer items-center gap-2 text-label-2">
              <input type="checkbox" checked={auto} onChange={toggleAuto} className="accent-[var(--live)]" />
              Greet me every morning
            </label>
            {voiceName && <p className="hud-label text-label-3">Voice · {voiceName}</p>}
            <p className="text-[11px] leading-snug text-label-3">
              Sample data. Shelby speaks with an on-device voice where the browser has one.
              {canListen && " Ask uses the browser's speech recognition, which in some browsers sends the audio to the browser maker."}
            </p>
          </footer>
        </section>
      )}
    </>
  );
}

function Block({ title, code, items, numbered, empty, active, onGo }: { title: string; code: string; items: BriefItem[]; numbered?: boolean; empty?: string; active?: boolean; onGo: () => void }) {
  return (
    <div>
      <p className={`hud-label mb-1.5 ${active ? "text-live" : "text-label-3"}`}>{code} · {title}</p>
      {items.length === 0 ? <p className="text-sm text-label-2">{empty ?? "Nothing."}</p> : (
        <ol className="space-y-1.5">
          {items.map((it, k) => <Row key={it.id} item={it} n={numbered ? k + 1 : undefined} onGo={onGo} />)}
        </ol>
      )}
    </div>
  );
}

function Row({ item, n, onGo }: { item: BriefItem; n?: number; onGo?: () => void }) {
  return (
    <li className="flex items-start gap-2">
      {n !== undefined && <span className="num w-4 pt-0.5 text-[10px] text-live">{String(n).padStart(2, "0")}</span>}
      <div className="min-w-0 flex-1">
        <Link href={item.href} onClick={onGo} className={`text-sm hover:text-live ${item.status === "critical" ? "font-semibold" : ""}`}>{item.text}</Link>
        <p className="font-mono text-[10px] uppercase text-label-3">{item.detail}</p>
      </div>
      <StatusPill status={item.status} />
    </li>
  );
}
