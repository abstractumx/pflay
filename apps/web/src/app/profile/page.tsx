import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import Profile from "./Profile";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <>
      <PageHeader code="SEC-07 // Configuration" title="Profile" subtitle="Identity · travel defaults · value of time · alerts · Apple sync" />
      <Profile />
    </>
  );
}
