import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader, SectionLabel } from "@/components/ui";
import { processById, stepLink, stepsOf } from "@/lib/ops/catalog";
import { emitters, labelOf, outcomes, subscribers } from "@/lib/ops/design/chain";
import { designedProcesses } from "@/lib/ops/design/processes";
import { functionOf, operationOf, cadenceLabel } from "@/lib/matrix";
import { businessAgents } from "@/lib/agents";
import { modeOf } from "@/lib/ops/modes";
import ProcessSheet from "./ProcessSheet";
import { KpiList } from "@/components/kpi";

export const dynamicParams = false;
export function generateStaticParams() {
  return designedProcesses.map((p) => ({ id: p.id }));
}
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: processById(id)?.title ?? "Process" };
}

// A process: its steps (role-assigned, each with the PFLAY screen it works in), its state and runs at every branch,
// and the process card every process shares (trigger, purpose, inputs, outputs, owner, SLA, metric, KPIs, controls).
// Deep link #branch=<id>.
export default async function ProcessPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = processById(id);
  if (!p) notFound();
  const f = functionOf(p.fn), o = operationOf(p.op);
  const steps = stepsOf(id).map((s) => ({ title: s.title, role: s.role, detail: s.detail, mode: modeOf(s), link: stepLink(s) }));
  const agent = businessAgents().find((a) => a.fn === p.fn)?.id ?? null;
  const trigger = [
    p.cadence !== "per-event" ? cadenceLabel[p.cadence] : null,
    p.on?.length ? `On ${p.on.map(labelOf).join(", ")}` : null,
  ].filter(Boolean).join(" · ") || "Started by hand";
  // An event and where it goes: the processes it starts, or "ends here" for an outcome.
  const flow = (e: string) => `${labelOf(e)} → ${subscribers(e).map((x) => x.code).join(", ") || (outcomes[e] ? "ends here" : "—")}`;
  const card: [string, string | string[]][] = [
    ["Trigger", trigger], ["Purpose", p.purpose], ["Inputs", p.inputs], ["Outputs", p.outputs], ["Owner role", p.owner], ["SLA", p.sla],
    ["Metric", p.metric], ["Controls", p.controls],
    ["Hands on", (p.emits ?? []).map(flow)],
    ...(p.raises?.length ? [["May raise", p.raises.map(flow)] as [string, string[]]] : []),
    ...(p.on?.length ? [["Started by", p.on.map((e) => `${labelOf(e)} ← ${emitters(e).map((x) => x.code).join(", ") || "outside the company"}`)] as [string, string[]]] : []),
  ];
  return (
    <>
      <PageHeader code={`SEC-06.8 // ${p.code}`} title={p.title} back={{ href: `/business/functions/${p.fn}`, label: f.name }}
        subtitle={`${f.name} × ${o.name} · ${cadenceLabel[p.cadence]} · ${p.metric}${p.central ? " · run by HQ for every branch" : ""}`} />
      <ProcessSheet id={p.id} steps={steps} agent={agent} />
      <section className="mt-8 space-y-2">
        <SectionLabel code="04">Process card</SectionLabel>
        <dl className="glass grid grid-cols-1 gap-x-6 gap-y-3 p-4 md:grid-cols-2">
          {card.map(([k, v]) => (
            <div key={k} className="space-y-0.5">
              <dt className="hud-label text-label-3">{k}</dt>
              <dd className="text-sm text-label-2">{Array.isArray(v) ? v.join(" · ") : v}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="mt-8 space-y-2">
        <SectionLabel code="05">KPIs · group</SectionLabel>
        <KpiList names={p.kpis} label={`${p.code} KPIs`} />
      </section>
    </>
  );
}
