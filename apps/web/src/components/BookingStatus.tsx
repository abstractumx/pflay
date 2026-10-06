import { StatusPill } from "@/components/ui";
import type { Status } from "@/lib/data";

const pill: Record<string, Status> = { confirmed: "onTime", pending: "info", changed: "watch", cancelled: "critical", refunded: "delayed" };

// Booking status as the partner reports it, always label + icon.
export function BookingStatus({ status }: { status: string }) {
  return <StatusPill status={pill[status] ?? "info"} text={status} />;
}

export function SandboxBadge() {
  return (
    <span title="Sandbox partner: test inventory, not live" className="hud-label border border-watch/50 px-1.5 py-0.5 text-watch">
      Sandbox
    </span>
  );
}
