import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { companyBranches } from "@/lib/business";
import { projectPoints, worldPaths } from "@/lib/worldmap";
import Overview from "./Overview";

export const metadata: Metadata = { title: "Business" };

export default function BusinessPage() {
  return (
    <>
      <PageHeader code="SEC-06 // Operations" title="Business" subtitle="Halcyon Group · sample company · plan, branches, assets, contracts, budget" />
      <Overview paths={worldPaths()} points={projectPoints(companyBranches)} />
    </>
  );
}
