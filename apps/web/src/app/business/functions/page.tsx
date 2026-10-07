import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, SectionLabel } from "@/components/ui";
import { functionCounts } from "@/lib/ops/catalog";
import { tiers } from "@/lib/matrix";
import FunctionCoverage from "./FunctionCoverage";

export const metadata: Metadata = { title: "Functions" };

// The ten functions and the processes each one runs, with their coverage across branches.
export default function FunctionsPage() {
  const fns = functionCounts();
  return (
    <>
      <PageHeader code="SEC-06.10 // Functions" title="Functions" subtitle="Processes per function, one or more in every operation · sample data" />
      <div className="space-y-6">
        {tiers.map((t) => (
          <section key={t} className="space-y-2">
            <SectionLabel>{t} functions</SectionLabel>
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {fns.filter((f) => f.tier === t).map((f) => (
                <li key={f.id}>
                  <Link href={`/business/functions/${f.id}`} className="glass block space-y-2 p-4 hover:bg-white/[0.03]">
                    <p className="flex items-baseline justify-between"><span className="font-display text-xl font-semibold uppercase tracking-wider">{f.name}</span><span className="num text-[11px] text-label-3">{f.code}</span></p>
                    <p className="text-sm text-label-2">{f.does}</p>
                    <p className="num text-[11px] uppercase text-label-3">
                      {f.processes} processes
                    </p>
                    <FunctionCoverage fn={f.id} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
