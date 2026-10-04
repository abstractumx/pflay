import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import StayChannel from "./StayChannel";

export const metadata: Metadata = { title: "Stay channel" };

export default function StayPage() {
  return (
    <>
      <PageHeader code="OP-0412 // SC · Encrypted" title="Stay channel" subtitle="Talk directly with the people running your stay" back={{ href: "/trips", label: "Trips" }} />
      <StayChannel />
    </>
  );
}
