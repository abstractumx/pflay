import type { Block } from "@/lib/ops/types";

// Template placeholders are {{key}}. Filled values replace them; missing ones show as a highlighted field label.
const PH = /\{\{([^{}]+)\}\}/g;

export function fillNode(text: string, values: Record<string, string>, labels: Record<string, string>) {
  const parts: React.ReactNode[] = [];
  let last = 0, i = 0;
  for (const m of text.matchAll(PH)) {
    parts.push(text.slice(last, m.index));
    const v = values[m[1]]?.trim();
    parts.push(v ? <span key={i++} className="text-live">{v}</span>
      : <mark key={i++} className="bg-watch/15 px-0.5 text-watch">[{labels[m[1]] ?? m[1]}]</mark>);
    last = (m.index ?? 0) + m[0].length;
  }
  parts.push(text.slice(last));
  return parts;
}

export const fillText = (text: string, values: Record<string, string>, labels: Record<string, string>) =>
  text.replace(PH, (_, k: string) => values[k]?.trim() || `[${labels[k] ?? k}]`);

export function toMarkdown(title: string, blocks: Block[], values: Record<string, string>, labels: Record<string, string>) {
  const f = (s: string) => fillText(s, values, labels);
  const md = blocks.map((b) => {
    if (b.t === "h") return `\n## ${f(b.text)}\n`;
    if (b.t === "li") return `${"  ".repeat(b.d)}- ${f(b.text)}`;
    if (b.t === "table") return `\n${b.rows.map((r, i) => `| ${r.map(f).join(" | ")} |${i === 0 ? `\n|${r.map(() => " --- ").join("|")}|` : ""}`).join("\n")}\n`;
    if (b.t === "code") return `\n\`\`\`\n${b.text}\n\`\`\`\n`;
    return `\n${f(b.text)}\n`;
  }).join("\n");
  return `# ${title}\n${md.replace(/\n{3,}/g, "\n\n")}\n`;
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
