import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import BookingDetail from "./BookingDetail";

export const metadata: Metadata = { title: "Booking" };

export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <PageHeader code="OP-0412 // BK" title="Booking" back={{ href: "/trips/bookings", label: "Bookings" }} />
      <BookingDetail id={id} />
    </>
  );
}
