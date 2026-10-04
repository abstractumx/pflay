import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import JourneyTimeline from "./JourneyTimeline";

export const metadata: Metadata = { title: "Journey timeline" };

export default function JourneyPage() {
  return (
    <>
      <PageHeader code="OP-0412 // JT · iCloud synced" title="Journey timeline"
        subtitle="Plan as trunk · deviations as branches · every moment a node" back={{ href: "/trips", label: "Trips" }} />
      <JourneyTimeline />
    </>
  );
}
