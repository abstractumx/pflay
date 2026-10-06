import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui";
import HotelView from "./HotelView";

export const metadata: Metadata = { title: "Hotel" };

// One hotel for a searched stay: /explore/hotels/<id>?place=&lat=&lon=&check_in=&check_out=&guests=&rooms=
export default async function HotelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <PageHeader code="SEC-01 // Stay" title="Hotel" back={{ href: "/explore?mode=hotels", label: "Hotels" }} />
      <Suspense fallback={<p className="hud-label text-label-3">Loading hotel…</p>}>
        <HotelView id={decodeURIComponent(id)} />
      </Suspense>
    </>
  );
}
