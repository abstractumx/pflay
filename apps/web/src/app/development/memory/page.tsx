import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import Memory from "./Memory";

export const metadata: Metadata = { title: "Agent memory" };

export default function MemoryPage() {
  return (
    <>
      <PageHeader code="SEC-07.6 // Memory" title="Agent memory" subtitle="What each agent remembers between runs · .claude/agent-memory" />
      <Memory />
    </>
  );
}
