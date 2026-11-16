import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import StatusLog from "./StatusLog";

export const metadata: Metadata = { title: "Status log" };

export default function StatusLogPage() {
  return (
    <>
      <PageHeader code="SEC-07.5 // Status" title="Status log" subtitle="One status update per implementation · changed · verified · commit · docs · next" />
      <StatusLog />
    </>
  );
}
