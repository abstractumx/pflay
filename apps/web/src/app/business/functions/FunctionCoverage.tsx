"use client";

import { SegmentMeter, statusMeta } from "@/components/ui";
import { companyBranches } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { coverage, coverageStatus, overdueAll, processes } from "@/lib/matrix";

// Group-wide coverage of a function's processes (all branches), with gaps and overdue runs.
export default function FunctionCoverage({ fn }: { fn: string }) {
  const { ops } = useBusiness();
  const list = processes.filter((p) => p.fn === fn);
  const cs = companyBranches.map((b) => coverage(b.id, list, ops));
  const score = cs.reduce((s, c) => s + c.score, 0) / cs.length;
  const gaps = cs.reduce((s, c) => s + c.gap, 0);
  const late = overdueAll(ops).filter((x) => x.p.fn === fn).length;
  const st = coverageStatus({ ...cs[0], score, gap: gaps, partial: cs.reduce((s, c) => s + c.partial, 0) });
  return (
    <span className="block space-y-1">
      <SegmentMeter value={score} segments={16} color={statusMeta[st].color} label="Group coverage" />
      <span className="hud-label flex justify-between text-label-3">
        <span>{Math.round(score * 100)}% group coverage</span>
        <span><span className={gaps ? "text-critical" : ""}>{gaps} gaps</span> · <span className={late ? "text-delayed" : ""}>{late} overdue</span></span>
      </span>
    </span>
  );
}
