// Keeps the agent team in step: roster.json ↔ .claude/agents ↔ .claude/skills ↔ .claude/agent-memory ↔ the Business
// machine (one business agent per function). Run: node agents/check.mjs
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const at = (...p) => path.join(root, ...p);
const { createJiti } = createRequire(at("apps/web/package.json"))("jiti");
const jiti = createJiti(import.meta.url, { alias: { "@": at("apps/web/src") } });
const { functions, operations } = await jiti.import(at("apps/web/src/lib/matrix.ts"));
const { designedProcesses } = await jiti.import(at("apps/web/src/lib/ops/design/processes.ts"));
const roster = JSON.parse(readFileSync(at("agents/roster.json"), "utf8")).agents;

let failed = 0;
const check = (name, bad) => {
  if (bad.length) failed += 1;
  console.log(`${bad.length ? "FAIL" : "ok  "} ${name}${bad.length ? `: ${bad.join(", ")}` : ""}`);
};
// Minimal frontmatter reader: `key: value` and `key:` followed by `  - item` lines.
const front = (file) => {
  const m = readFileSync(file, "utf8").match(/^---\n([\s\S]*?)\n---/);
  const out = {}; let key;
  for (const line of (m?.[1] ?? "").split("\n")) {
    const item = line.match(/^\s+-\s+(.+)$/), kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (item && key) (out[key] = Array.isArray(out[key]) ? out[key] : []).push(item[1].trim());
    else if (kv) { key = kv[1]; out[key] = kv[2]; }
  }
  return out;
};

const ids = roster.map((a) => a.id);
const agentFiles = readdirSync(at(".claude/agents")).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3));
const skillDirs = readdirSync(at(".claude/skills")).filter((d) => existsSync(at(".claude/skills", d, "SKILL.md")));
const fm = Object.fromEntries(ids.filter((id) => agentFiles.includes(id)).map((id) => [id, front(at(".claude/agents", `${id}.md`))]));

console.log(`${roster.length} agents · ${skillDirs.length} skills · ${functions.length} functions`);
check("unique agent ids", ids.filter((x, i) => ids.indexOf(x) !== i));
check("every roster agent has a role file", ids.filter((id) => !agentFiles.includes(id)));
check("every role file is in the roster", agentFiles.filter((f) => !ids.includes(f)));
check("role file name matches", Object.entries(fm).filter(([id, f]) => f.name !== id).map(([id]) => id));
check("role file has a description", Object.entries(fm).filter(([, f]) => !f.description).map(([id]) => id));
check("role file skills match the roster", roster.filter((a) => fm[a.id] && JSON.stringify(fm[a.id].skills ?? []) !== JSON.stringify(a.skills)).map((a) => a.id));
check("every skill exists", [...new Set(roster.flatMap((a) => a.skills))].filter((s) => !skillDirs.includes(s)));
check("skill name matches its folder", skillDirs.filter((d) => front(at(".claude/skills", d, "SKILL.md")).name !== d));
check("every skill is assigned", skillDirs.filter((d) => !roster.some((a) => a.skills.includes(d))));
check("memory: project on every agent", Object.entries(fm).filter(([, f]) => f.memory !== "project").map(([id]) => id));
check("every agent has a memory index", ids.filter((id) => !existsSync(at(".claude/agent-memory", id, "MEMORY.md"))));
const biz = roster.filter((a) => a.team === "business" && a.fn);
check("one business agent per function", functions.filter((f) => biz.filter((a) => a.fn === f.id).length !== 1).map((f) => f.id));
check("business agents map to real functions", biz.filter((a) => !functions.some((f) => f.id === a.fn)).map((a) => a.id));

// Step modes and operations (ADR 0014): every business agent prepares for approval, and has the skill of every
// operation it has processes in; every operation has its skill.
check("every operation has a skill", operations.filter((o) => !skillDirs.includes(`op-${o.id}`)).map((o) => o.id));
check("every business agent has ops-approval", roster.filter((a) => a.team === "business" && !a.skills.includes("ops-approval")).map((a) => a.id));
check("function agents have the skills of their operations", biz.flatMap((a) => [...new Set(designedProcesses.filter((p) => p.fn === a.fn).map((p) => p.op))]
  .filter((op) => !a.skills.includes(`op-${op}`)).map((op) => `${a.id}:op-${op}`)));

console.log(failed ? `\n${failed} check(s) failed` : "\nAgent team is consistent");
process.exit(failed ? 1 : 0);
