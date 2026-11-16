import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import DevOps from "./DevOps";

export const metadata: Metadata = { title: "DevOps players" };

export default function DevOpsPage() {
  return (
    <>
      <PageHeader code="SEC-07.2 // DevOps" title="DevOps players" subtitle="Every agent in its stage · live task clocks · record over the window · who works with whom" />
      <DevOps />
    </>
  );
}
