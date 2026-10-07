import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import ArtSector from "./ArtSector";

export const metadata: Metadata = { title: "Art" };

export default function ArtPage() {
  return (
    <>
      <PageHeader code="SEC-05 // AT" title="Art" subtitle="Bought on the trip · paid at the gallery · Aether gets it home" back={{ href: "/services", label: "Services" }} />
      <ArtSector />
    </>
  );
}
