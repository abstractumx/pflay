"use client";

import { Briefcase, User } from "lucide-react";
import { branchOf } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { euro } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import type { JourneyNode } from "@/lib/journey";
import { canBeCompany, useTrip } from "@/lib/store";

// On a business trip, every expense is company spend unless the traveller marks it personal.
// Shown only while the trip is tagged business, and only for spend that can be company spend. Spec: §5.17.
export default function CompanyPaid({ node }: { node: JourneyNode }) {
  const { business, updateNode, archived } = useTrip();
  const { record } = useBusiness();
  if (!business || !canBeCompany(node)) return null;
  const company = node.companyPaid !== false;

  const toggle = () => {
    haptic("selection");
    updateNode(node.id, { companyPaid: !company });
    record({
      kind: "Travel", lane: 1, branchId: business.branchId, href: `/trips/journey#node=${node.id}`, amount: node.amount,
      title: `${company ? "Personal" : "Company paid"} · ${node.title}`,
      detail: `${company ? "Left out of" : "Back on"} ${business.costCenter} · ${euro(node.amount ?? 0)}`,
    });
  };

  return (
    <button onClick={toggle} disabled={archived} aria-pressed={company}
      title={company ? `Company spend · ${business.costCenter} (${branchOf(business.branchId).city}). Tap to mark personal.` : "Personal. Tap to mark company paid."}
      className={`hud-label inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 no-underline disabled:opacity-50 ${
        company ? "border-live/45 bg-live/10 text-live" : "border-line text-label-2 hover:text-label"}`}>
      {company ? <Briefcase size={11} aria-hidden /> : <User size={11} aria-hidden />}
      {company ? business.costCenter : "Personal"}
    </button>
  );
}
