import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import ServicesHome from "./ServicesHome";

export const metadata: Metadata = { title: "Services" };

export default function ServicesPage() {
  return (
    <>
      <PageHeader code="SEC-05 // Services" title="Services" subtitle="What you use on the trip · every order is a timeline node" />
      <ServicesHome />
    </>
  );
}
