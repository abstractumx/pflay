import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import ValueChain from "./ValueChain";

export const metadata: Metadata = { title: "Value chain" };

export default function ValueChainPage() {
  return (
    <>
      <PageHeader code="SEC-06.14 // Chain" title="Value chain"
        subtitle="From first contact to cash and back to the next sale · the business model, the stages, every sale in flight · sample data" />
      <ValueChain />
    </>
  );
}
