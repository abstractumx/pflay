import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import Explore from "./Explore";

export const metadata: Metadata = { title: "Explore" };

export default function ExplorePage() {
  return (
    <>
      <PageHeader code="SEC-01 // Discovery" title="Explore" subtitle="Live partner inventory · book at the partner, tracked here" />
      <Explore />
    </>
  );
}
