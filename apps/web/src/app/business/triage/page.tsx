import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import Triage from "./Triage";

export const metadata: Metadata = { title: "Overdue triage" };

export default function TriagePage() {
  return (
    <>
      <PageHeader code="SEC-06.10 // Triage" title="Overdue triage" subtitle="Every late run, who answers for it and what happens next · run, reschedule, reassign, escalate · agent decisions in one batch" />
      <Triage />
    </>
  );
}
