import { redirect } from "next/navigation";

// Approvals moved into My desk (/business/desk), which shows a person's approvals with the rest of their work.
export default function ApprovalsPage() {
  redirect("/business/desk");
}
