import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { companyBranches } from "@/lib/business";
import { projectPoints, worldPaths } from "@/lib/worldmap";
import Branches from "./Branches";

export const metadata: Metadata = { title: "Branches" };

export default function BranchesPage() {
  return (
    <>
      <PageHeader code="SEC-06.3 // Network" title="Branches" subtitle="Worldwide branches · people, assets, contracts, plan and travel per branch" />
      <Branches paths={worldPaths()} points={projectPoints(companyBranches)} />
    </>
  );
}
