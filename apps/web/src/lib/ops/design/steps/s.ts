import type { ProcessStep } from "@/lib/ops/types";

// Step builder: s("Title", "Role", "What good looks like", "href:/business/plan").
// href = the Aether screen the step works in (optional).
export function s(title: string, role: string, detail = "", ref = ""): ProcessStep {
  const href = ref.startsWith("href:") ? ref.slice(5) : undefined;
  return { title, role, ...(detail ? { detail } : {}), ...(href ? { href } : {}) };
}
