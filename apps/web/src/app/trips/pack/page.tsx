import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import PackInventory from "./PackInventory";
import ArtInPack from "./ArtInPack";

export const metadata: Metadata = { title: "Pack inventory" };

export default function PackPage() {
  return (
    <>
      <PageHeader code="OP-0412 // PK · Status: packed" title="Pack inventory"
        subtitle="Bags · items · high-value · linked segments" back={{ href: "/trips", label: "Trips" }} />
      <PackInventory />
      <ArtInPack />
    </>
  );
}
