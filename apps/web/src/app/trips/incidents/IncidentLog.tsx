"use client";

import Link from "next/link";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import { euro } from "@/lib/format";
import { useTrip } from "@/lib/store";

// Incident log: the Journey Timeline's incident nodes. Spec: product doc §5.7.
export default function IncidentLog() {
  const { nodes } = useTrip();
  const incidents = nodes.filter((n) => n.type === "incident" && !n.deleted).reverse();
  const totalCost = incidents.reduce((s, i) => s + (i.cost ?? 0), 0);

  return (
    <div className="max-w-3xl space-y-6">
      <Card className="flex items-center justify-between">
        <div>
          <p className="text-sm text-label-2">Incident cost</p>
          <p className="num text-3xl font-medium">{euro(totalCost, true)}</p>
        </div>
        <StatusPill status="info" text={`${incidents.length} incident nodes`} />
      </Card>
      <section className="space-y-3">
        <SectionLabel>Log · newest first · from the Journey Timeline</SectionLabel>
        <ul className="space-y-3">
          {incidents.map((i) => (
            <li key={i.id} className="glass flex gap-4 p-4 motion-safe:animate-[rise_0.3s_ease-out]">
              <span className="w-0.5 shrink-0" style={{ background: i.lane === 1 ? "var(--watch)" : "var(--info)" }} aria-hidden />
              <div className="flex-1 space-y-1">
                <p className="text-xs font-medium uppercase tracking-wider text-label-2">{i.branch ? `Branch · ${i.branch}` : "Trunk"}</p>
                <p className="font-semibold">{i.title}</p>
                <p className="text-sm text-label-2">{i.time} · {i.place} · {i.source}</p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <Link href={`/trips/journey#node=${i.id}`} className="hud-label text-live">On timeline →</Link>
                  <Link href={`/trips/emergency#attach=${i.id}`} className="hud-label text-critical">Emergency line →</Link>
                </div>
              </div>
              <div className="flex flex-col items-end gap-2">
                {i.cost ? <span className="num">{euro(i.cost, true)}</span> : null}
                <StatusPill status={i.pending ? "watch" : "onTime"} text={i.pending ? "Syncing" : "Logged"} />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
