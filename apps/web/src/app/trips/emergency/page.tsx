import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import EmergencyLine from "./EmergencyLine";

export const metadata: Metadata = { title: "Emergency line" };

export default function EmergencyPage() {
  return (
    <>
      <PageHeader code="OP-0412 // SOS · Always reachable" title="Emergency line"
        subtitle="Local number first · partner lines on this trip" back={{ href: "/trips", label: "Trips" }} />
      <EmergencyLine />
    </>
  );
}
