import { account } from "@/lib/profile";
import { flight, type Status } from "@/lib/data";
import {
  asOf, branchOf, calendarEntries, companyBranches, currentQuarter, daysUntil, noticeBy, shortDate,
  type Asset, type Contract, type PlanItem,
} from "@/lib/business";
import { coverage, processes, stateAt, triageQueue, type OpsView } from "@/lib/matrix";
import { status as gapStatus, tripGaps } from "@/lib/gaps";
import { isOpenIncident, type JourneyNode } from "@/lib/journey";
import { arrival, hotelEta, sched } from "@/lib/schedule";
import type { TripBusiness } from "@/lib/store";

// SHELBY, the morning assistant: reads the trip and business records and says what the day holds, what to check at
// each branch and the next three things to do. Derived only (nothing here writes a record); sample data like the
// rest of the app. Times come from lib/schedule.ts, figures from the stores.

export interface BriefItem { id: string; text: string; detail: string; href: string; status: Status; score: number }
export interface BranchCheck { id: string; city: string; head: string; status: Status; checks: BriefItem[]; summary: string }
// The spoken brief: one short sentence per line, each with a mood that sets its pitch and pace, so the delivery moves
// instead of reading a list in one tone. `part` lets the panel play one section or light up what is being said.
export type Mood = "bright" | "warm" | "calm" | "urgent";
export interface Line { part: "intro" | "day" | "branches" | "next" | "outro"; mood: Mood; text: string }
export interface Brief { greeting: string; date: string; day: BriefItem[]; branches: BranchCheck[]; next: BriefItem[]; script: Line[] }

export interface BriefInput {
  nodes: JourneyNode[]; business: TripBusiness | null;
  plan: PlanItem[]; contracts: Contract[]; assets: Asset[]; ops: OpsView;
  hour: number | null; // the viewer's local hour; null before the client clock starts
}


const firstName = account.name.split(" ")[0];
const weight: Record<Status, number> = { critical: 0, delayed: 1, watch: 2, info: 3, onTime: 4 };
const worst = (l: { status: Status }[]): Status => l.reduce<Status>((w, x) => (weight[x.status] < weight[w] ? x.status : w), "onTime");
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

// Written separators read aloud badly: "·" and a second colon become commas, arrows become "to".
export const spoken = (t: string) => {
  const s = t.replace(/ · /g, ", ").replace(/ → /g, " to ");
  const k = s.indexOf(": ");
  return k < 0 ? s : s.slice(0, k + 2) + s.slice(k + 2).replace(/: /g, ", ");
};

export const greetingFor = (hour: number | null) =>
  hour === null ? "Hello" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

// What a branch needs looking at today: overdue runs, process gaps, approvals waiting, plan items at risk or blocked
// this quarter, contract notice deadlines within 30 days and assets due a service.
function branchChecks(id: string, i: BriefInput, overdue: ReturnType<typeof triageQueue>): BriefItem[] {
  const out: BriefItem[] = [];
  const late = overdue.filter((r) => r.branchId === id);
  if (late.length) {
    const top = late[0];
    out.push({ id: `ov-${id}`, status: top.r.daysLate > 7 ? "critical" : "watch", score: 40 - Math.min(top.r.daysLate, 30),
      text: late.length === 1 ? `${top.p.code} ${top.p.title} is ${plural(top.r.daysLate, "day")} late` : `${plural(late.length, "overdue run")}, the oldest ${plural(top.r.daysLate, "day")} late`,
      detail: `${late.length === 1 ? "" : `Oldest ${top.p.code} ${top.p.title} · `}Owner ${top.owner} · ${top.level === "You" ? "yours to decide" : "on the triage ladder"}`, href: late.length === 1 ? `/business/processes/${top.p.id}#branch=${id}` : "/business/triage" });
  }
  const gaps = coverage(id, processes, i.ops).gap;
  if (gaps) {
    const codes = processes.filter((p) => stateAt(id, p.id, i.ops) === "Gap").map((p) => p.code);
    out.push({ id: `gap-${id}`, status: "watch", score: 60, text: `${plural(gaps, "process gap")} to cover`,
      detail: codes.slice(0, 4).join(", ") + (codes.length > 4 ? "…" : ""), href: `/business/matrix#branch=${id}` });
  }
  const waiting = [...i.ops.pending.values()].filter((x) => x.request.branchId === id && !x.approvedBy.includes("You"));
  const mine = waiting.filter((x) => x.request.approval?.approvers.includes("You"));
  if (waiting.length) {
    out.push({ id: `apr-${id}`, status: mine.length ? "critical" : "info", score: mine.length ? 15 : 70,
      text: mine.length ? `${plural(mine.length, "approval")} waiting for you` : `${plural(waiting.length, "approval")} waiting for the team`,
      detail: (mine[0] ?? waiting[0]).request.title, href: "/business/operations" });
  }
  for (const p of i.plan.filter((x) => x.q === currentQuarter && x.branchId === id && (x.status === "At risk" || x.status === "Blocked"))) {
    const d = daysUntil(p.date);
    out.push({ id: `pl-${p.id}`, status: p.status === "Blocked" ? "critical" : "watch", score: (p.status === "Blocked" ? 10 : 20) + Math.max(0, d),
      text: `${p.status}: ${p.title}`, detail: `${p.kind} · ${p.owner} · ${d === 0 ? "due today" : d > 0 ? `due ${shortDate(p.date)}` : `${plural(-d, "day")} past due`}`,
      href: `/business/plan#item=${p.id}` });
  }
  for (const c of i.contracts.filter((x) => x.branchId === id && (x.status === "Active" || x.status === "Renewing") && x.noticeDays > 0)) {
    const d = daysUntil(noticeBy(c));
    if (d > 30) continue;
    out.push({ id: `ct-${c.id}`, status: d < 0 ? "critical" : d <= 7 ? "watch" : "info", score: d < 0 ? 25 : 30 + d,
      text: d < 0 ? `${c.vendor}: notice date passed, renews ${shortDate(c.renewal)}` : `${c.vendor}: notice by ${shortDate(noticeBy(c))}`,
      detail: `${c.what} · ${c.status}`, href: `/business/contracts#contract=${c.id}` });
  }
  for (const a of i.assets.filter((x) => x.branchId === id && x.status === "Service due")) {
    out.push({ id: `as-${a.id}`, status: "watch", score: 80, text: `Service due: ${a.name}`,
      detail: a.nextService ? `Booked ${shortDate(a.nextService)}` : a.kind, href: `/business/assets#asset=${a.id}` });
  }
  return out.sort((a, b) => a.score - b.score);
}

export function morningBrief(i: BriefInput): Brief {
  const overdue = triageQueue(i.ops);

  // The day: today's calendar (plan items, renewals, notices, services) and the trip legs from the schedule.
  const today = calendarEntries(currentQuarter, i.plan, i.contracts, i.assets).filter((e) => e.date <= asOf && (e.end ?? e.date) >= asOf);
  const trip: BriefItem[] = i.business || i.nodes.length ? [
    { id: "d-board", text: `Boarding ${flight.number} at ${sched.boarding}, departure ${sched.departure}`, detail: `Milan Malpensa · gate closes ${sched.gateClose}`, href: "/trips", status: "info", score: 0 },
    { id: "d-land", text: `Land in New York at ${arrival}, pickup ${sched.pickup}`, detail: `Hotel around ${hotelEta} · check-in from ${sched.checkIn}`, href: "/trips#gap-g2", status: "info", score: 1 },
  ] : [];
  const day: BriefItem[] = [
    ...trip,
    ...today.map((e, k) => ({ id: `d-${e.id}`, text: e.title, detail: `${e.kind} · ${branchOf(e.branchId).city}${e.end ? ` · until ${shortDate(e.end)}` : ""}`, href: e.href, status: e.status, score: 2 + k })),
  ];

  const branches: BranchCheck[] = companyBranches.map((b) => {
    const checks = branchChecks(b.id, i, overdue);
    const s = worst(checks);
    return { id: b.id, city: b.city, head: b.head, status: s, checks,
      summary: checks.length ? `${plural(checks.length, "check")}, starting with ${checks[0].text.charAt(0).toLowerCase()}${checks[0].text.slice(1)}` : "all clear" };
  });

  // The next three: trip blockers first (open incidents, tight or missed connections), then whatever scores lowest
  // across every branch. Scores: lower = sooner.
  const tripTodo: BriefItem[] = [
    ...i.nodes.filter(isOpenIncident).map((n) => ({ id: `inc-${n.id}`, text: `Resolve the incident: ${n.title}`, detail: `Incident · ${n.incident?.state ?? "Open"}`,
      href: `/trips/incidents#incident-${n.id}`, status: (n.incident?.severity === "Critical" || n.incident?.severity === "High" ? "critical" : "watch") as Status,
      score: n.incident?.severity === "Critical" || n.incident?.severity === "High" ? -20 : 5 })),
    ...tripGaps.filter((g) => !g.done).flatMap((g) => {
      const st = gapStatus(g);
      return g.absorb.filter((a) => a.state === "todo").map((a) => ({ id: `gap-${g.id}-${a.label}`, text: a.label, detail: `${g.from} → ${g.to}`, href: `/trips#gap-${g.id}`,
        status: (st === "missed" ? "critical" : st === "tight" || g.current ? "watch" : "info") as Status, score: st === "missed" ? -10 : g.current ? 12 : 50 }));
    }),
  ];
  const next = [...tripTodo, ...branches.flatMap((b) => b.checks.map((c) => ({ ...c, text: `${b.city}: ${c.text}` })))]
    .sort((a, b) => a.score - b.score || weight[a.status] - weight[b.status]).slice(0, 3);

  const greeting = `${greetingFor(i.hour)}, ${firstName}.`;
  const flagged = branches.filter((b) => b.checks.length);
  const clear = branches.filter((b) => !b.checks.length).map((b) => b.city);
  // Mid-sentence: lower-case the first word unless it starts a name ("New York"); speak separators as pauses.
  const lc = (t: string) => (/^[A-Z][a-z]* [A-Z]/.test(t) ? t : `${t.charAt(0).toLowerCase()}${t.slice(1)}`);
  // A different opening and sign-off by the hour, so the same morning does not sound the same twice.
  const pick = <T,>(l: T[]) => l[(i.hour ?? 0) % l.length];
  const urgentCount = next.filter((n) => n.status === "critical").length;
  const lines: Line[] = [
    { part: "intro", mood: "bright", text: pick([`${greeting.replace(/\.$/, "!")} Shelby here.`, `Hey ${firstName}! Rise and shine, it's Shelby.`, `${greeting.replace(/\.$/, "!")} Your favourite assistant, reporting in.`]) },
    { part: "intro", mood: "warm", text: urgentCount
      ? `It's ${shortDate(asOf)}, and I won't lie to you: ${urgentCount === 1 ? "one thing can't wait" : `${urgentCount} things can't wait`}. But we've got this.`
      : `It's ${shortDate(asOf)}, and honestly? It's looking like a good one.` },
    ...(day.length ? [
      { part: "day" as const, mood: "calm" as Mood, text: "So, here's your day." },
      ...day.map((d, k) => ({ part: "day" as const, mood: "calm" as Mood, text: `${k === 0 ? "" : k === day.length - 1 ? "And then, " : "After that, "}${k === 0 ? d.text : lc(d.text)}.` })),
    ] : [{ part: "day" as const, mood: "warm" as Mood, text: "Your calendar's completely clear. Lucky you." }]),
    ...(flagged.length ? [
      { part: "branches" as const, mood: "calm" as Mood, text: `Now, the branches. ${flagged.length === 1 ? "Just one" : `${flagged.length} of them`} want your eye.` },
      ...flagged.map((b) => ({ part: "branches" as const, mood: (b.status === "critical" ? "urgent" : "calm") as Mood,
        text: `${b.city}: ${b.checks.length === 1 ? "one thing" : `${b.checks.length} things`}. Top of the pile, ${lc(b.checks[0].text)}.` })),
    ] : [{ part: "branches" as const, mood: "bright" as Mood, text: "Every single branch is all clear. Look at you." }]),
    ...(clear.length ? [{ part: "branches" as const, mood: "warm" as Mood, text: `${clear.join(" and ")}? Quiet as anything. Nothing for you there.` }] : []),
    ...(next.length ? [
      { part: "next" as const, mood: "bright" as Mood, text: next.length === 1 ? "If you do just one thing today, make it this." : `Right. If you only do ${next.length} things today, make them these.` },
      ...next.map((n, k) => ({ part: "next" as const, mood: (n.status === "critical" ? "urgent" : "calm") as Mood,
        text: `${["One", "Two", "Three"][k]}: ${lc(n.text)}.` })),
    ] : [{ part: "next" as const, mood: "warm" as Mood, text: "Nothing urgent at all. Go and enjoy it." }]),
    { part: "outro" as const, mood: "warm" as Mood, text: pick(["That's the lot. Go on, go and smash it.", "That's everything. You've got this, and I've got your back.", "Right, off you go. I'll be here when you need me."]) },
  ];
  const script = lines.map((l) => ({ ...l, text: spoken(l.text) }));

  return { greeting, date: shortDate(asOf), day, branches, next, script };
}
