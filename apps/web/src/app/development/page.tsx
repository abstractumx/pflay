import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import Funnel from "./Funnel";

export const metadata: Metadata = { title: "Development" };

export default function DevelopmentPage() {
  return (
    <>
      <PageHeader code="SEC-07 // Development" title="Development"
        subtitle="Who builds PFLAY and where the work stands · read live from git, the PMO board and the agents' records" />
      <Funnel />
    </>
  );
}
