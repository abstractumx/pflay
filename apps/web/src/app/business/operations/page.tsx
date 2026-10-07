import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import OperationsJournal from "./OperationsJournal";

export const metadata: Metadata = { title: "Operations journal" };

export default function OperationsPage() {
  return (
    <>
      <PageHeader code="SEC-06.9 // Journal" title="Operations journal" subtitle="Process runs, state changes, deviations and reviews · one lane per branch · the Business Journey, split" />
      <OperationsJournal />
    </>
  );
}
