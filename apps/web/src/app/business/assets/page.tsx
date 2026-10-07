import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { businessAgents } from "@/lib/agents";
import Assets from "./Assets";

export const metadata: Metadata = { title: "Assets" };

export default function AssetsPage() {
  return (
    <>
      <PageHeader code="SEC-06.4 // Register" title="Assets" subtitle="Property, vehicles, equipment, IT and IP · by branch, with who keeps the register there" />
      <Assets agents={businessAgents()} />
    </>
  );
}
