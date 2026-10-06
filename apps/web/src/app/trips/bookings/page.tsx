import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import BookingList from "./BookingList";

export const metadata: Metadata = { title: "Bookings" };

export default function BookingsPage() {
  return (
    <>
      <PageHeader code="OP-0412 // BK" title="Bookings" subtitle="Booked at partners from Explore · status follows the partner" back={{ href: "/trips", label: "Trips" }} />
      <BookingList />
    </>
  );
}
