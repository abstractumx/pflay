import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import BusinessJourney from "./BusinessJourney";

export const metadata: Metadata = { title: "Business journey" };

export default function BusinessJourneyPage() {
  return (
    <>
      <PageHeader code="SEC-06.1 // Record" title="Business journey" subtitle="Every operation of the company, in order · travel branches off and merges back" />
      <BusinessJourney />
    </>
  );
}
