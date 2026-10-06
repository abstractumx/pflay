import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import AdminBookings from "./AdminBookings";

export const metadata: Metadata = { title: "Admin · Bookings", robots: { index: false } };

// Admin tracking of every booking across users. Not linked from the traveller's navigation.
export default function AdminPage() {
  return (
    <>
      <PageHeader code="ADMIN // Bookings" title="Booking tracking" subtitle="Every booking from every partner, with status as reported" />
      <AdminBookings />
    </>
  );
}
