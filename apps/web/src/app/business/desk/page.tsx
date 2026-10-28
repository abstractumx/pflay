import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { businessAgents } from "@/lib/agents";
import { deskSteps } from "@/lib/ops/desk";
import { approvalLoad } from "@/lib/ops/load";
import Desk from "./Desk";

export const metadata: Metadata = { title: "My desk" };

export default function DeskPage() {
  return (
    <>
      <PageHeader code="SEC-06.11 // Desk" title="My desk"
        subtitle="Only what you have to do · approvals, your steps, late runs, what is coming · the agents' work kept apart" />
      <Desk steps={deskSteps()} load={approvalLoad()} agents={businessAgents()} />
    </>
  );
}
