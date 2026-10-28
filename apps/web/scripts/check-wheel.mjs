// Behaviour checks for the operating wheel across every branch: each process has a state, an owner and well-formed
// run timing at all branches; runs, state changes and triage decisions (reschedule, reassign, escalate) written to the
// journal read back through opsView; the escalation ladder; agent decision batches are checked before recording.
// Run: npm run check:wheel (uses jiti, like check:ops, to load TypeScript).
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import path from "node:path";

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src");
const jiti = createJiti(import.meta.url, { alias: { "@": src } });
const m = await jiti.import("@/lib/matrix.ts");
const B = await jiti.import("@/lib/business.ts");
const { wheel } = await jiti.import("@/lib/ops/wheel.ts");
const T = await jiti.import("@/lib/ops/triage.ts");
const steps = Object.assign({}, ...(await Promise.all(["core", "front", "back"].map(async (f) => Object.values(await jiti.import(`@/lib/ops/design/steps/${f}.ts`))[0]))));

let failed = 0;
const check = (name, bad) => {
  if (bad.length) failed += 1;
  console.log(`${bad.length ? "FAIL" : "ok  "} ${name}${bad.length ? `: ${bad.slice(0, 10).join(", ")}${bad.length > 10 ? ` … +${bad.length - 10}` : ""}` : ""}`);
};
const P = m.processes, branches = B.companyBranches, today = B.asOf;
const seed = [...B.seedLog(), ...m.seedRuns(), ...m.seedArchives()].sort((a, b) => a.date.localeCompare(b.date));
const view0 = m.opsView(seed);
const team = new Set([...B.people.map((p) => p.name), ...branches.map((b) => b.head)]);

console.log(`${P.length} processes × ${branches.length} branches`);

// Every branch × process.
const all = branches.flatMap((b) => P.map((p) => ({ b, p, s: m.stateAt(b.id, p.id, view0), r: m.runInfo(b.id, p, view0) })));
check("a valid state everywhere", all.filter((x) => !m.procStates.includes(x.s)).map((x) => `${x.b.id}:${x.p.code}`));
check("an owner on the team everywhere", all.filter((x) => !team.has(m.ownerAt(x.b.id, x.p, x.s, view0))).map((x) => `${x.b.id}:${x.p.code}`));
check("well-formed run timing", all.filter((x) => (x.r.due && !/^\d{4}-\d\d-\d\d$/.test(x.r.due)) || Number.isNaN(x.r.daysLate)).map((x) => `${x.b.id}:${x.p.code}`));

// Simulated journal: a full run of every tracked process at every branch clears everything overdue there.
let n = 0;
const entry = (log, b, p, e) => log.push({ id: `t${n++}`, date: today, kind: "Process", lane: 0, branchId: b, procId: p.id, fn: p.fn, op: p.op, title: "t", detail: "", status: "info", ...e });
const runAll = [...seed];
for (const x of all.filter((x) => x.r.overdue)) {
  const runId = `r-${x.b.id}-${x.p.id}`;
  entry(runAll, x.b.id, x.p, { event: "run-start", runId });
  (steps[x.p.id] ?? []).forEach((_, i) => entry(runAll, x.b.id, x.p, { event: "step", runId, step: i }));
  entry(runAll, x.b.id, x.p, { event: "run-done", runId });
}
const viewRun = m.opsView(runAll);
check("running every overdue process clears the queue", m.triageQueue(viewRun).map((x) => x.key));
check("no run left open", [...viewRun.open.keys()].filter((k) => k.startsWith("r-")));

// Triage decisions on the journal.
const queue = m.triageQueue(view0);
const [a, b2, c] = queue;
const tri = [...seed];
const later = B.addDays(today, 10);
entry(tri, a.branchId, a.p, { event: "reschedule", due: later });
entry(tri, b2.branchId, b2.p, { event: "reassign", owner: "Sara Conti" });
entry(tri, c.branchId, c.p, { event: "escalate" });
const v1 = m.opsView(tri);
const q1 = m.triageQueue(v1);
check("a rescheduled run leaves the overdue queue", q1.some((x) => x.key === a.key) ? [a.key] : []);
check("its new due date is kept and marked", m.runInfo(a.branchId, a.p, v1).due === later && m.runInfo(a.branchId, a.p, v1).rescheduled ? [] : [a.key]);
check("a reassigned run shows its new owner", q1.find((x) => x.key === b2.key)?.owner === "Sara Conti" ? [] : [b2.key]);
check("an escalated run is marked and sits at L3 or above", (() => { const r = q1.find((x) => x.key === c.key); return r?.escalated && ["Review", "You"].includes(r.level) ? [] : [c.key]; })());
// A finished run clears every triage decision for that branch × process.
for (const x of [a, b2, c]) { entry(tri, x.branchId, x.p, { event: "run-start", runId: `z-${x.key}` }); entry(tri, x.branchId, x.p, { event: "run-done", runId: `z-${x.key}` }); }
const v2 = m.opsView(tri);
check("a finished run clears reschedule, reassignment and escalation", [v2.due.size, v2.owner.size, v2.escalated.size].some(Boolean) ? [`${v2.due.size}/${v2.owner.size}/${v2.escalated.size}`] : []);

// The ladder.
const yearly = P.find((p) => p.cadence === "yearly"), monthly = P.find((p) => p.cadence === "monthly");
const lv = (p, d, e = false) => m.levelOf(p, { daysLate: d }, e);
check("ladder: 1–3 owner, 4–14 branch head, 15+ review, 60+ you, yearly 15+ you, escalated review", [
  [lv(monthly, 2), "Owner"], [lv(monthly, 4), "Branch head"], [lv(monthly, 14), "Branch head"], [lv(monthly, 15), "Review"], [lv(monthly, 61), "You"],
  [lv(yearly, 15), "You"], [lv(monthly, 2, true), "Review"],
].filter(([got, want]) => got !== want).map(([got, want]) => `${got}≠${want}`));
check("every overdue run has a level", queue.filter((x) => !m.levels.includes(x.level)).map((x) => x.key));

// The wheel reads triage.
const w = wheel(B.samplePlan, tri.slice(0, seed.length + 3), m.opsView(tri.slice(0, seed.length + 3)));
check("wheel computes with triage entries", w.stages.filter((s) => /NaN|undefined/.test(s.value + s.detail)).map((s) => s.stage));
check("Schedule links to triage while runs are late", w.stages[1].href === "/business/triage" ? [] : [w.stages[1].href]);

// Agent batches.
const exported = JSON.parse(T.queueForAgents(queue));
check("export carries the whole queue", exported.queue.length === queue.length ? [] : [`${exported.queue.length}≠${queue.length}`]);
const good = T.parseDecisions(JSON.stringify([
  { action: "reschedule", branch: "gru", process: "HRO-09", due: later, reason: "Training booked" },
  { action: "reassign", branch: "tyo", process: "tax-retention", owner: "Luca Bianchi", reason: "HQ legal covers Tokyo" },
  { action: "escalate", branch: "mil", process: "FIN-13", reason: "Yearly review missed" },
  { action: "state", branch: "tyo", process: "HRO-09", state: "HQ", reason: "HQ trains Tokyo staff" },
  { action: "start", branch: "dxb", process: "HRO-04", reason: "Reviews this week" },
]));
check("a valid batch passes", good.errors.length || good.ok.length !== 5 ? [...good.errors, `${good.ok.length} ok`] : []);
const jsonl = T.parseDecisions('{"action":"escalate","branch":"nyc","process":"OPS-15","reason":"x"}\n{"action":"start","branch":"lon","process":"MKS-01","reason":"y"}');
check("one decision per line is accepted", jsonl.ok.length === 2 ? [] : jsonl.errors);
const bad = T.parseDecisions(JSON.stringify([
  { action: "delete", branch: "gru", process: "HRO-09", reason: "x" }, { action: "start", branch: "xxx", process: "HRO-09", reason: "x" },
  { action: "start", branch: "gru", process: "NOPE-1", reason: "x" }, { action: "start", branch: "gru", process: "HRO-09", reason: "" },
  { action: "reschedule", branch: "gru", process: "HRO-09", due: today, reason: "x" }, { action: "reassign", branch: "gru", process: "HRO-09", owner: "Nobody", reason: "x" },
  { action: "state", branch: "gru", process: "HRO-09", state: "Done", reason: "x" },
]));
check("every bad decision is refused with a reason", bad.ok.length === 0 && bad.errors.length === 7 ? [] : [`${bad.ok.length} accepted, ${bad.errors.length} refused`]);
check("not JSON is refused", T.parseDecisions("hello").errors.length === 1 ? [] : ["accepted"]);

// Approvals (ADR 0014): a request waits until every approver has approved; a rejection clears it; closing the run
// clears what is left.
const ap = [...seed]; const pr = m.processOf("fin-invoice");
entry(ap, "nyc", pr, { event: "run-start", runId: "ar1", agent: "biz-finance", stepCount: 4 });
entry(ap, "nyc", pr, { event: "approval-request", runId: "ar1", step: 1, approval: { id: "q1", mode: "two-person", approvers: ["Daniel Okafor", "Luca Bianchi"], agent: "biz-finance" } });
entry(ap, "nyc", pr, { event: "approval-request", runId: "ar1", step: 2, approval: { id: "q2", mode: "approve", approvers: ["Daniel Okafor"], agent: "biz-finance" } });
const a0 = m.opsView(ap);
entry(ap, "nyc", pr, { event: "approval", approval: { id: "q1", mode: "two-person", approvers: ["Daniel Okafor", "Luca Bianchi"], agent: "biz-finance", by: "Daniel Okafor", ok: true } });
const a1 = m.opsView(ap);
entry(ap, "nyc", pr, { event: "approval", approval: { id: "q1", mode: "two-person", approvers: ["Daniel Okafor", "Luca Bianchi"], agent: "biz-finance", by: "Luca Bianchi", ok: true } });
entry(ap, "nyc", pr, { event: "approval", approval: { id: "q2", mode: "approve", approvers: ["Daniel Okafor"], agent: "biz-finance", by: "Daniel Okafor", ok: false } });
const a2 = m.opsView(ap);
check("two requests wait after an agent run", a0.pending.size === 2 ? [] : [`${a0.pending.size}`]);
check("two-person waits for the second approver", a1.pending.has("q1") && a1.pending.get("q1").approvedBy.join() === "Daniel Okafor" ? [] : ["q1"]);
check("both approvals clear it; a rejection clears it too", a2.pending.size === 0 ? [] : [...a2.pending.keys()]);
entry(ap, "nyc", pr, { event: "approval-request", runId: "ar1", step: 2, approval: { id: "q3", mode: "approve", approvers: ["Daniel Okafor"], agent: "biz-finance" } });
entry(ap, "nyc", pr, { event: "run-done", runId: "ar1" });
check("closing the run clears its open requests", m.opsView(ap).pending.size === 0 ? [] : ["q3"]);

// The triage screen exists.
check("triage page exists", existsSync(path.join(src, "app/business/triage/page.tsx")) ? [] : ["missing"]);
check("desk page exists", existsSync(path.join(src, "app/business/desk/page.tsx")) ? [] : ["missing"]);

// Sphere map graph (ADR 0016): every process, branch and person is a node; the dependencies are exactly the event
// wiring; no edge points at a missing node; processes sit on the shell, branches at their coordinates on the core.
const Gm = await jiti.import("@/lib/ops/graph.ts");
const { subscribers } = await jiti.import("@/lib/ops/design/chain.ts");
const g = Gm.buildGraph([{ id: "biz-finance", fn: "fin" }]);
const expected = P.reduce((s, p) => s + (p.emits ?? []).reduce((k, e) => k + subscribers(e).filter((q) => q.id !== p.id).length, 0), 0);
check("map: a node for every process, branch and person", [
  ...P.filter((p) => !g.byId.has(Gm.pid(p.id))).map((p) => p.id), ...branches.filter((b) => !g.byId.has(Gm.bid(b.id))).map((b) => b.id),
  ...B.people.filter((x) => !g.byId.has(Gm.hid(x.name))).map((x) => x.name)]);
check("map: dependencies match the event wiring", g.depends.length === expected ? [] : [`${g.depends.length} ≠ ${expected}`]);
check("map: no edge to a missing node", g.depends.filter((e) => !g.byId.has(e.s) || !g.byId.has(e.t)).map((e) => `${e.s}→${e.t}`));
const shell = g.nodes.filter((n) => n.kind === "process");
check("map: processes on the shell, one place each", [
  ...shell.filter((n) => Math.abs(Math.hypot(...n.pos) - Gm.SHELL) > 1e-6).map((n) => n.id),
  ...(new Set(shell.map((n) => n.pos.map((x) => x.toFixed(4)).join())).size === shell.length ? [] : ["overlap"])]);
check("map: branches at their coordinates on the core", branches.filter((b) => {
  const n = g.byId.get(Gm.bid(b.id)), v = Gm.lonLatToVec(b.lonLat, Gm.CORE);
  return !n || Math.hypot(n.pos[0] - v[0], n.pos[1] - v[1], n.pos[2] - v[2]) > 1e-9;
}).map((b) => b.id));
const relP = Gm.relationsOf("p:fin-invoice", view0, {}, [{ id: "biz-finance", fn: "fin" }]);
check("map: a process relates to its branches, owners and agent", ["branch", "owner", "agent"].filter((k) => !relP.some((e) => e.kind === k)));
check("map: the same graph object for the same roster (a new one would rebuild the scene)", Gm.graphFor([{ id: "biz-finance", fn: "fin" }]) === Gm.graphFor([{ id: "biz-finance", fn: "fin" }]) ? [] : ["new object"]);
check("map page exists", existsSync(path.join(src, "app/business/map/page.tsx")) ? [] : ["missing"]);

if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log("\nAll checks passed");
