import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import Agents from "./Agents";

export const metadata: Metadata = { title: "Agents at work" };

export default function AgentsPage() {
  return (
    <>
      <PageHeader code="SEC-07.3 // Agents" title="Agents at work" subtitle="Worktrees in flight · the engineering, business and user-level agents · model and memory" />
      <Agents />
    </>
  );
}
