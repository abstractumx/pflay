import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";

// The business agents from agents/roster.json (ADR 0010), read on the server at build time so pages show the real
// roster without copying it into the app. Only id, title and function reach the client.
export interface BizAgent { id: string; title: string; fn: string | null }

export function businessAgents(): BizAgent[] {
  try {
    const roster = JSON.parse(readFileSync(path.join(process.cwd(), "../../agents/roster.json"), "utf8")) as { agents: (BizAgent & { team: string })[] };
    return roster.agents.filter((a) => a.team === "business").map(({ id, title, fn }) => ({ id, title, fn }));
  } catch {
    return [];
  }
}
