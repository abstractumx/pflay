import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { businessAgents } from "@/lib/agents";
import Team from "./Team";

export const metadata: Metadata = { title: "Team" };

export default function TeamPage() {
  return (
    <>
      <PageHeader code="SEC-06.7 // People" title="Team" subtitle="Branch heads and key roles · owners of the quarter plan · the AI agents working each branch" />
      <Team agents={businessAgents()} />
    </>
  );
}
