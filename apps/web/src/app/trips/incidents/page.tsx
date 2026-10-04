import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import IncidentLog from "./IncidentLog";

export const metadata: Metadata = { title: "Incidents" };

export default function IncidentsPage() {
  return (
    <>
      <PageHeader code="OP-0412 // IN" title="Incidents" subtitle="Timestamped, sourced and costed · written to the Journey Timeline" back={{ href: "/trips", label: "Trips" }} />
      <IncidentLog />
    </>
  );
}
