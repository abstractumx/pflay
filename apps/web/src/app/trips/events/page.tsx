import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import EventsSector from "./EventsSector";

export const metadata: Metadata = { title: "Events" };

export default function EventsPage() {
  return (
    <>
      <PageHeader code="OP-0412 // EV" title="Events" subtitle="What you did between phases · every event is a timeline node" back={{ href: "/trips", label: "Trips" }} />
      <EventsSector />
    </>
  );
}
