import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import Matrix from "./Matrix";

export const metadata: Metadata = { title: "Operating matrix" };

export default function MatrixPage() {
  return (
    <>
      <PageHeader code="SEC-06.8 // Matrix" title="Operating matrix" subtitle="Function × operation × process, per branch · sample data" />
      <Matrix />
    </>
  );
}
