import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import Budget from "./Budget";

export const metadata: Metadata = { title: "Budget" };

export default function BudgetPage() {
  return (
    <>
      <PageHeader code="SEC-06.6 // Spend" title="Budget" subtitle="Plan vs actual per cost center and quarter · business trips spend live" />
      <Budget />
    </>
  );
}
