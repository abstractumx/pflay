import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { businessAgents } from "@/lib/agents";
import { deskSteps } from "@/lib/ops/desk";
import MapView from "./MapView";

export const metadata: Metadata = { title: "Sphere map" };

export default function MapPage() {
  return (
    <>
      <PageHeader code="SEC-06.13 // Map" title="Sphere map"
        subtitle="Every process and what it starts · the branches inside · who owns and approves · drag to turn, click to focus" />
      <MapView steps={deskSteps().people} agents={businessAgents()} />
    </>
  );
}
