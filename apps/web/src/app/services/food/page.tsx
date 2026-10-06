import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import Food from "./Food";

export const metadata: Metadata = { title: "Food" };

export default function FoodPage() {
  return (
    <>
      <PageHeader code="SEC-05 // FD" title="Food" subtitle="Where to eat at each phase · every meal is a timeline node" back={{ href: "/services", label: "Services" }} />
      <Food />
    </>
  );
}
