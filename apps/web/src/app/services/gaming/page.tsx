import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import Gaming from "./Gaming";

export const metadata: Metadata = { title: "Gaming · 21+" };

export default function GamingPage() {
  return (
    <>
      <PageHeader code="SEC-05 // 21+" title="Gaming" subtitle="Adults only · legal age, a budget and a log · Aether takes no bets" back={{ href: "/services", label: "Services" }} />
      <Gaming />
    </>
  );
}
