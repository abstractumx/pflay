import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import Archive from "./Archive";

export const metadata: Metadata = { title: "Archive" };

export default function ArchivePage() {
  return (
    <>
      <PageHeader code="SEC-02.9 // AR · Close-out" title="Archive"
        subtitle="Bag check · rewards check · close-out report · archived trips" back={{ href: "/trips", label: "Trips" }} />
      <Archive />
    </>
  );
}
