import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { businessAgents } from "@/lib/agents";
import Contracts from "./Contracts";

export const metadata: Metadata = { title: "Contracts" };

export default function ContractsPage() {
  return (
    <>
      <PageHeader code="SEC-06.5 // Vendors" title="Contracts" subtitle="Services the company buys · by branch, renewals and notice deadlines, with who manages them there" />
      <Contracts agents={businessAgents()} />
    </>
  );
}
