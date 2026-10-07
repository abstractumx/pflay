import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { stepCounts } from "@/lib/ops/catalog";
import { functionOf, functions } from "@/lib/matrix";
import FunctionWorkspace from "./FunctionWorkspace";

export const dynamicParams = false;
export function generateStaticParams() {
  return functions.map((f) => ({ fn: f.id }));
}
export async function generateMetadata({ params }: { params: Promise<{ fn: string }> }): Promise<Metadata> {
  const { fn } = await params;
  return { title: functions.find((f) => f.id === fn)?.name ?? "Function" };
}

export default async function FunctionPage({ params }: { params: Promise<{ fn: string }> }) {
  const { fn } = await params;
  const f = functions.find((x) => x.id === fn);
  if (!f) notFound();
  return (
    <>
      <PageHeader code={`SEC-06.10 // ${f.code}`} title={functionOf(fn).name} subtitle={`${f.tier} function · ${f.does}`} back={{ href: "/business/functions", label: "Functions" }} />
      <FunctionWorkspace fn={fn} steps={stepCounts()} />
    </>
  );
}
