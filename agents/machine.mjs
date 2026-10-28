// Read-only view of the Business machine for the function agents. It reads the app's own definitions in
// apps/web/src/lib (matrix.ts, ops/design), so it never drifts from what the app runs.
//   node agents/machine.mjs functions                 the 10 functions and their agents
//   node agents/machine.mjs processes [fn]            process cards (code, operation, cadence, owner, events)
//   node agents/machine.mjs process <code|id>         one full card with its role-assigned steps
//   node agents/machine.mjs events [fn]               who emits each event and which processes start on it
//   node agents/machine.mjs processes --op <op>       the processes of one operation (adm fmg del its sal sup prt)
//   node agents/machine.mjs modes [fn|code] [branch]  who does each step: agent, approve, two-person or human, and who
//                                                     approves at a branch (ADR 0014)
//   node agents/machine.mjs roles [fn]                which role does which steps, per function (the role map)
//   node agents/machine.mjs overdue [fn|branch] [--json]  the triage queue on the sample seed, by escalation level
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "apps/web/src");
const { createJiti } = createRequire(path.join(root, "apps/web/package.json"))("jiti");
const jiti = createJiti(import.meta.url, { alias: { "@": src } });
const load = (p) => jiti.import(path.join(src, p));

const matrix = await load("lib/matrix.ts");
const { functions, operations } = matrix;
const { designedProcesses: procs } = await load("lib/ops/design/processes.ts");
const steps = Object.assign({}, ...(await Promise.all(["core", "front", "back"].map(async (m) => Object.values(await load(`lib/ops/design/steps/${m}.ts`))[0]))));
const roster = JSON.parse(readFileSync(path.join(root, "agents/roster.json"), "utf8"));
const agentOf = (fn) => roster.agents.find((a) => a.fn === fn)?.id ?? "—";
const opName = (id) => operations.find((o) => o.id === id)?.name ?? id;

const [cmd = "functions", arg] = process.argv.slice(2);
const opArg = process.argv.includes("--op") ? process.argv[process.argv.indexOf("--op") + 1] : null;
const pick = (fn) => procs.filter((p) => (!fn || fn === "--op" || p.fn === fn) && (!opArg || p.op === opArg));

if (cmd === "functions") {
  for (const f of functions) console.log(`${f.code.padEnd(3)} ${f.id}  ${f.name.padEnd(18)} ${f.tier.padEnd(9)} ${String(pick(f.id).length).padStart(3)} processes  agent: ${agentOf(f.id)}  — ${f.does}`);
} else if (cmd === "processes") {
  for (const p of pick(arg)) {
    const ev = [p.on?.length ? `on ${p.on.join(", ")}` : "", p.emits?.length ? `emits ${p.emits.join(", ")}` : "", p.raises?.length ? `may raise ${p.raises.join(", ")}` : ""].filter(Boolean).join(" · ");
    console.log(`${p.code.padEnd(7)} ${p.title}\n        ${opName(p.op)} · ${p.cadence} · owner ${p.owner} · SLA ${p.sla}${ev ? `\n        ${ev}` : ""}`);
  }
} else if (cmd === "process") {
  const p = procs.find((x) => x.id === arg || x.code.toLowerCase() === String(arg).toLowerCase());
  if (!p) { console.error(`No process "${arg}". Try: processes`); process.exit(1); }
  const line = (label, v) => v && (!Array.isArray(v) || v.length) && console.log(`${label}: ${Array.isArray(v) ? v.join("; ") : v}`);
  console.log(`# ${p.code} ${p.title} (${p.id})`);
  line("Function", `${functions.find((f) => f.id === p.fn)?.name} · agent ${agentOf(p.fn)}`); line("Operation", opName(p.op));
  line("Scope", p.scope); line("Cadence", p.cadence); line("Starts on", p.on); line("Emits", p.emits); line("May raise", p.raises);
  line("Purpose", p.purpose); line("Inputs", p.inputs); line("Outputs", p.outputs); line("Owner", p.owner); line("SLA", p.sla);
  line("Metric", p.metric); line("KPIs", p.kpis); line("Controls", p.controls);
  console.log("\nSteps:");
  (steps[p.id] ?? []).forEach((s, i) => console.log(`${i + 1}. ${s.title} — ${s.role}${s.detail ? `: ${s.detail}` : ""}${s.href ? ` [${s.href}]` : ""}`));
} else if (cmd === "events") {
  const names = [...new Set(procs.flatMap((p) => [...(p.on ?? []), ...(p.emits ?? []), ...(p.raises ?? [])]))].sort();
  for (const e of names) {
    const from = procs.filter((p) => p.emits?.includes(e) || p.raises?.includes(e)), to = procs.filter((p) => p.on?.includes(e));
    if (arg && ![...from, ...to].some((p) => p.fn === arg)) continue;
    const fmt = (ps) => ps.map((p) => `${p.code} (${agentOf(p.fn)})`).join(", ") || "— (outside the machine, or the flow ends here)";
    console.log(`${e}\n  from ${fmt(from)}\n  to   ${fmt(to)}`);
  }
} else if (cmd === "modes") {
  // Who does each step (ADR 0014). With a process code: its steps and the approvers at a branch (default HQ).
  const M = await load("lib/ops/modes.ts");
  const one = procs.find((x) => x.id === arg || x.code.toLowerCase() === String(arg).toLowerCase());
  const branch = process.argv[4] ?? "mil";
  if (one) {
    console.log(`# ${one.code} ${one.title} · at ${branch}`);
    (steps[one.id] ?? []).forEach((s, i) => {
      const mode = M.modeOf(s), who = M.approversFor(s, one, branch);
      console.log(`${i + 1}. [${mode}] ${s.title} — ${s.role}${who.length ? ` → ${who.join(" + ")}` : ` → ${agentOf(one.fn)}`}`);
    });
  } else {
    const list = pick(arg), all = list.flatMap((p) => (steps[p.id] ?? []).map((s) => M.modeOf(s)));
    const n = (m) => all.filter((x) => x === m).length;
    console.log(`${list.length} processes · ${all.length} steps · ${M.stepModes.map((m) => `${m} ${n(m)} (${Math.round((n(m) / all.length) * 100)}%)`).join(" · ")}`);
    for (const p of list) console.log(`${p.code.padEnd(7)} ${(steps[p.id] ?? []).map((s) => ({ agent: "a", approve: "A", "two-person": "2", human: "H" })[M.modeOf(s)]).join("")}  ${p.title}`);
    console.log("\na = agent · A = one approver · 2 = two-person · H = human");
  }
} else if (cmd === "roles") {
  // Role map: for each function, every role that owns a process or does a step, with its steps. Read live.
  for (const f of functions.filter((x) => !arg || x.id === arg)) {
    const by = new Map();
    for (const p of pick(f.id)) {
      const add = (role, what) => (by.get(role) ?? by.set(role, { owns: [], steps: [] }).get(role))[what];
      add(p.owner, "owns").push(p.code);
      (steps[p.id] ?? []).forEach((s, i) => add(s.role, "steps").push(`${p.code}.${i + 1} ${s.title}`));
    }
    console.log(`# ${f.code} ${f.name} · agent ${agentOf(f.id)}`);
    for (const [role, x] of [...by].sort((a, b) => b[1].owns.length + b[1].steps.length - a[1].owns.length - a[1].steps.length)) {
      console.log(`${role}: owns ${x.owns.length ? x.owns.join(", ") : "—"} · ${x.steps.length} steps`);
      if (arg) x.steps.forEach((s) => console.log(`  ${s}`));
    }
    console.log("");
  }
} else if (cmd === "overdue") {
  // The triage queue the app computes (lib/matrix.ts triageQueue) on the sample seed. The owner's live queue can
  // differ: prefer the JSON they copy from /business/triage ("Copy queue for agents").
  const { seedLog, seedArchives, companyBranches } = { ...(await load("lib/business.ts")), ...matrix };
  const log = [...seedLog(), ...matrix.seedRuns(), ...matrix.seedArchives()].sort((a, b) => a.date.localeCompare(b.date));
  const q = matrix.triageQueue(matrix.opsView(log)).filter((x) => !arg || arg === "--json" || x.p.fn === arg || x.branchId === arg);
  if (process.argv.includes("--json")) {
    const { queueForAgents } = await load("lib/ops/triage.ts");
    console.log(queueForAgents(q, "the sample seed (agents/machine.mjs), not the owner's live queue"));
  } else {
    console.log(`${q.length} overdue runs (sample seed; the live queue is on /business/triage)\n`);
    for (const l of matrix.levels) {
      const rows = q.filter((x) => x.level === l);
      if (!rows.length) continue;
      console.log(`## ${matrix.levelLabel[l]} (${rows.length})`);
      for (const x of rows) console.log(`${x.branchId}  ${x.p.code.padEnd(7)} ${String(x.r.daysLate).padStart(3)} d  ${x.p.cadence.padEnd(9)} ${x.state.padEnd(8)} owner ${x.owner} · head ${x.head} · agent ${agentOf(x.p.fn)} — ${x.p.title}`);
      console.log("");
    }
  }
} else { console.error("Usage: machine.mjs functions | processes [fn] [--op <op>] | process <code|id> | events [fn] | modes [fn|code] [branch] | roles [fn] | overdue [fn|branch] [--json]"); process.exit(1); }
