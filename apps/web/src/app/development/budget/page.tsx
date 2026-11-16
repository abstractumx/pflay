import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import Budget from "./Budget";

export const metadata: Metadata = { title: "Budget development" };

export default function BudgetPage() {
  return (
    <>
      <PageHeader code="SEC-07.7 // Budget" title="Budget development" subtitle="Cost per item at Claude API list prices · commits · working time · forecast" />
      <Budget />
    </>
  );
}
