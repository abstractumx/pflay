import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import Insights from "./Insights";

export const metadata: Metadata = { title: "Insights" };

export default function InsightsPage() {
  return (
    <>
      <PageHeader code="SEC-04 // Analytics" title="Insights" subtitle="Money, time, claims, efficiency, patterns and carbon · every figure with its inputs" />
      <Insights />
    </>
  );
}
