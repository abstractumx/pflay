import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui";
import ReturnView from "./ReturnView";

export const metadata: Metadata = { title: "Booking" };

// Where partners send the traveller back after checkout: /explore/return?session=<id>[&outcome=cancelled|failed]
export default function ReturnPage() {
  return (
    <>
      <PageHeader code="SEC-01 // Checkout" title="Booking" back={{ href: "/explore", label: "Explore" }} />
      <Suspense fallback={<p className="hud-label text-label-3">Reading checkout…</p>}>
        <ReturnView />
      </Suspense>
    </>
  );
}
