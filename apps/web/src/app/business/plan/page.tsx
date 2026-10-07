import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import Planner from "./Planner";

export const metadata: Metadata = { title: "Quarter planner" };

export default function PlanPage() {
  return (
    <>
      <PageHeader code="SEC-06.2 // Plan" title="Quarter planner" subtitle="Q1–Q4 · objectives, key results, operations, visits, renewals" />
      <Planner />
    </>
  );
}
