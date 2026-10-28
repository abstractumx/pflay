import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import KpiDashboard from "./KpiDashboard";

export const metadata: Metadata = { title: "KPI dashboard" };

export default function KpisPage() {
  return (
    <>
      <PageHeader code="SEC-06.12 // KPIs" title="KPI dashboard" subtitle="Every KPI of every function, operation and process · value, target, trend and status for the group or a branch · live from records where PFLAY holds the data, labelled sample elsewhere" />
      <KpiDashboard />
    </>
  );
}
