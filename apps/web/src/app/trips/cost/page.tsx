import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import CostDashboard from "./CostDashboard";

export const metadata: Metadata = { title: "Cost" };

export default function CostPage() {
  return (
    <>
      <PageHeader code="OP-0412 // CX" title="Cost" subtitle="Estimate vs actual, live" back={{ href: "/trips", label: "Trips" }} />
      <CostDashboard />
    </>
  );
}
