import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import Connect from "./Connect";

export const metadata: Metadata = { title: "Connect · 18+" };

export default function ConnectPage() {
  return (
    <>
      <PageHeader code="SEC-05 // 18" title="Connect · 18+" subtitle="Meet travellers whose trips overlap with yours · opt-in · safety first" back={{ href: "/services", label: "Services" }} />
      <Connect />
    </>
  );
}
