// Structural checks for the Business operating model: every function × operation cell has a process, every process
// has its card, at least 2 KPIs and at least 4 role-assigned steps, every function and operation KPI is measured by a
// process, every process is wired into the event flow, step links resolve, every process has an owner at every branch,
// and every KPI has a definition (unit, direction, target) and reads a value.
// Run: npm run check:ops (uses jiti, already installed with the Tailwind toolchain, to load TypeScript).
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import path from "node:path";

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src");
const jiti = createJiti(import.meta.url, { alias: { "@": src } });
const { designedProcesses: P } = await jiti.import("@/lib/ops/design/processes.ts");
const steps = Object.assign({}, ...(await Promise.all(["core", "front", "back"].map(async (f) => Object.values(await jiti.import(`@/lib/ops/design/steps/${f}.ts`))[0]))));
const m = await jiti.import("@/lib/matrix.ts");
const c = await jiti.import("@/lib/ops/design/chain.ts");
const { companyBranches } = await jiti.import("@/lib/business.ts");

let failed = 0;
const check = (name, bad) => {
  if (bad.length) failed += 1;
  console.log(`${bad.length ? "FAIL" : "ok  "} ${name}${bad.length ? `: ${bad.join(", ")}` : ""}`);
};
const ids = new Set(P.map((p) => p.id));
const dup = (xs) => xs.filter((x, i) => xs.indexOf(x) !== i);

console.log(`${P.length} processes · ${m.functions.length} functions × ${m.operations.length} operations`);
check("unique ids and codes", [...dup(P.map((p) => p.id)), ...dup(P.map((p) => p.code))]);
check("every cell has a process", m.functions.flatMap((f) => m.operations.filter((o) => !m.cellProcesses(f.id, o.id).length).map((o) => `${f.id}×${o.id}`)));
check("every process has a full card", P.filter((p) => !p.purpose || !p.owner || !p.sla || !p.metric || !p.inputs.length || !p.outputs.length || !p.kpis.length || !p.controls.length).map((p) => p.id));
check("every process has ≥ 4 steps", P.filter((p) => (steps[p.id]?.length ?? 0) < 4).map((p) => p.id));
check("no steps for unknown processes", Object.keys(steps).filter((k) => !ids.has(k)));
check("step links resolve", Object.values(steps).flat().map((s) => s.href).filter((h) => h?.startsWith("/business/processes/") && !ids.has(h.split("/")[3])));
check("every function KPI measured by its own process", m.functions.flatMap((f) => f.kpis.filter((k) => !m.measuredBy(k, f.id).length).map((k) => `${f.id}:${k}`)));
check("every operation KPI measured by a process", m.operations.flatMap((o) => o.kpis.filter((k) => !m.measuredBy(k).length).map((k) => `${o.id}:${k}`)));
check("every process has ≥ 2 KPIs", P.filter((p) => p.kpis.length < 2).map((p) => p.code));
// Wiring: every run hands something on, every per-event process has a trigger, every event has a sender and a receiver
// (or comes from outside / ends the flow), and a label.
const said = new Set(P.flatMap((p) => [...(p.emits ?? []), ...(p.raises ?? [])])), heard = new Set(P.flatMap((p) => p.on ?? []));
check("every process emits", P.filter((p) => !p.emits?.length).map((p) => p.code));
check("every per-event process has a trigger", P.filter((p) => p.cadence === "per-event" && !p.on?.length).map((p) => p.code));
check("every event heard is sent or external", [...heard].filter((e) => !said.has(e) && !c.externalEvents[e]));
check("every event sent starts a process or is an outcome", [...said].filter((e) => !heard.has(e) && !c.outcomes[e]));
check("every event has a label", [...said, ...heard].filter((e) => !c.eventLabel[e]));
check("an owner at every branch", companyBranches.flatMap((b) => P.filter((p) => !m.ownerAt(b.id, p, m.sampleStateAt(b.id, p.id))).map((p) => `${b.id}:${p.id}`)));

// Step modes (ADR 0014): money and signatures always need two people; every step that is not pure agent work names
// real people at every branch.
const M = await jiti.import("@/lib/ops/modes.ts");
const team = new Set([...(await jiti.import("@/lib/business.ts")).people.map((x) => x.name), ...companyBranches.map((b) => b.head)]);
const allSteps = P.flatMap((p) => (steps[p.id] ?? []).map((st, i) => ({ p, st, i })));
check("money and signature steps are two-person", allSteps.filter(({ st }) => /^(pay|settle|refund|sign(?! off)|transfer|wire)\b/i.test(st.title) && M.modeOf(st) !== "two-person").map(({ p, i }) => `${p.code}.${i + 1}`));
check("every step has a mode", allSteps.filter(({ st }) => !M.stepModes.includes(M.modeOf(st))).map(({ p, i }) => `${p.code}.${i + 1}`));
check("approvers are named people at every branch", companyBranches.flatMap((b) => allSteps.filter(({ p, st }) => {
  const who = M.approversFor(st, p, b.id), mode = M.modeOf(st);
  return mode !== "agent" && (who.length !== (mode === "two-person" ? 2 : 1) || who.some((n) => !team.has(n)) || new Set(who).size !== who.length);
}).map(({ p, i }) => `${b.id}:${p.code}.${i + 1}`)));
const tally = Object.fromEntries(M.stepModes.map((m) => [m, allSteps.filter(({ st }) => M.modeOf(st) === m).length]));
console.log(`     modes: ${M.stepModes.map((m) => `${m} ${tally[m]}`).join(" · ")} of ${allSteps.length} steps`);

// KPIs (lib/kpis.ts): every KPI named anywhere has a definition from the table or a naming rule (never the fallback)
// and every KPI reads a value for the group.
const K = await jiti.import("@/lib/kpis.ts");
check("every KPI has a definition", K.kpiCatalog.filter((d) => d.rule === "fallback").map((d) => d.name));
const ctx = { plan: [], contracts: [], assets: [], log: [], ops: m.opsView([]), business: null };
check("every KPI reads a group value", K.kpiCatalog.filter((d) => d.source === "sample" && K.readKpi(d, ctx, null)?.value == null).map((d) => d.name));
console.log(`     KPIs: ${K.kpiCatalog.length} defined · ${K.kpiCatalog.filter((d) => d.source === "live").length} live from records · ${K.kpiCatalog.filter((d) => d.source === "sample").length} sample`);

if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log("\nAll checks passed");
