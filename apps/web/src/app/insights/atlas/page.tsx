import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { worldPaths } from "@/lib/worldmap";
import Atlas from "./Atlas";

export const metadata: Metadata = { title: "Travel Atlas" };

export default function AtlasPage() {
  return (
    <>
      <PageHeader code="SEC-03.1 // Coverage" title="Travel Atlas" subtitle="Everywhere you've been, and how much is left" back={{ href: "/insights", label: "Insights" }} />
      <Atlas paths={worldPaths()} />
    </>
  );
}
