import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import Laundry from "./Laundry";

export const metadata: Metadata = { title: "Laundry" };

export default function LaundryPage() {
  return (
    <>
      <PageHeader code="SEC-05 // LD" title="Laundry" subtitle="From your pack inventory · every order is a timeline node" back={{ href: "/services", label: "Services" }} />
      <Laundry />
    </>
  );
}
