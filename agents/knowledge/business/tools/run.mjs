// Runs the Business calculators for the function agents, outside the web app.
//   node agents/knowledge/business/tools/run.mjs list [fn]            list calculators (optionally one function's)
//   node agents/knowledge/business/tools/run.mjs show <id>            inputs with defaults and hints
//   node agents/knowledge/business/tools/run.mjs run <id> ['{json}']  run with defaults overridden by the JSON
// Loads the TypeScript sources with jiti (installed in apps/web); the old app alias `@/lib/ops/tools` maps to ./src.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, "../../../../apps/web/package.json"));
const { createJiti } = require("jiti");
const jiti = createJiti(import.meta.url, { alias: { "@/lib/ops/tools": path.join(here, "src") } });

const mods = await Promise.all(["finance", "tax", "sales"].map((m) => jiti.import(path.join(here, "src", `${m}.ts`))));
const calcs = [...mods[0].financeTools, ...mods[1].taxTools, ...mods[2].salesTools];
const [cmd = "list", arg, json] = process.argv.slice(2);
const find = (id) => calcs.find((t) => t.id === id) ?? fail(`No calculator "${id}". Try: list`);
function fail(msg) { console.error(msg); process.exit(1); }

if (cmd === "list") {
  for (const t of calcs.filter((t) => !arg || t.fn === arg)) console.log(`${t.id.padEnd(22)} ${t.fn}  ${t.title}${t.disclaimer ? `  [${t.disclaimer}: verify]` : ""}`);
} else if (cmd === "show") {
  const t = find(arg);
  console.log(`${t.title} (${t.fn}) — ${t.summary}\nSource: ${t.source}${t.disclaimer ? `\nDisclaimer: ${t.disclaimer} — verify / review with counsel` : ""}\n`);
  for (const i of t.inputs) console.log(`  ${i.key.padEnd(14)} ${i.kind.padEnd(8)} ${JSON.stringify(i.default)}  ${i.label}${i.hint ? ` — ${i.hint}` : ""}`);
} else if (cmd === "run") {
  const t = find(arg);
  const values = Object.fromEntries(t.inputs.map((i) => [i.key, i.default]));
  Object.assign(values, json ? JSON.parse(json) : {});
  const out = t.run(values);
  console.log(`# ${t.title}${t.disclaimer ? ` — ${t.disclaimer}: verify / review with counsel` : ""}\nInputs: ${JSON.stringify(values)}\n`);
  for (const k of out.kpis ?? []) console.log(`${k.label}: ${k.value}${k.sub ? ` (${k.sub})` : ""}`);
  for (const tb of out.tables ?? []) {
    console.log(`\n## ${tb.title}\n| ${tb.columns.join(" | ")} |\n|${tb.columns.map(() => " --- |").join("")}`);
    for (const r of tb.rows) console.log(`| ${r.join(" | ")} |`);
  }
  for (const n of out.notes ?? []) console.log(`\nNote: ${n}`);
} else fail("Usage: run.mjs list [fn] | show <id> | run <id> ['{json}']");
