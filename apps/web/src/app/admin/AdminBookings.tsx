"use client";

import { useState } from "react";
import { BookingStatus, SandboxBadge } from "@/components/BookingStatus";
import { api, ApiError, feeText, modeLabel, money, when, type BookingStatus as Status, type Mode } from "@/lib/api";
import { usePolled } from "@/lib/useBookings";

const statuses = ["", "pending", "confirmed", "changed", "cancelled", "refunded"];
const modes = ["", "flights", "hotels", "trains", "cars", "events"];

export default function AdminBookings() {
  const [filter, setFilter] = useState({ status: "", mode: "", partner_id: "" });
  const [version, setVersion] = useState(0);
  const { data, error } = usePolled(() => api.admin.bookings(filter), JSON.stringify(filter) + version);
  const [actionError, setActionError] = useState<string | null>(null);

  // Sandbox only: make the mock partner change a booking and send its webhook, to test the status path.
  const simulate = async (id: string, status: Exclude<Status, "pending">) => {
    setActionError(null);
    try {
      await api.admin.sandboxStatus(id, status);
      setVersion((v) => v + 1);
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : String(e));
    }
  };

  const courier = async (id: string, status: "shipped" | "delivered" | "damaged") => {
    setActionError(null);
    try {
      await api.admin.sandboxArt(id, status);
      setVersion((v) => v + 1);
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : String(e));
    }
  };

  const rail = async (id: string, update: { delay_min?: number; platform?: string }) => {
    setActionError(null);
    try {
      await api.admin.sandboxRail(id, update);
      setVersion((v) => v + 1);
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : String(e));
    }
  };

  const select = (key: keyof typeof filter, options: string[], label: string) => (
    <label className="flex flex-col gap-1">
      <span className="hud-label text-label-3">{label}</span>
      <select value={filter[key]} onChange={(e) => setFilter((f) => ({ ...f, [key]: e.target.value }))}
        className="hud-label border border-line bg-black px-2 py-1.5 text-label">
        {options.map((o) => <option key={o} value={o}>{o || "All"}</option>)}
      </select>
    </label>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        {select("status", statuses, "Status")}
        {select("mode", modes, "Service")}
        <label className="flex flex-col gap-1">
          <span className="hud-label text-label-3">Partner id</span>
          <input value={filter.partner_id} onChange={(e) => setFilter((f) => ({ ...f, partner_id: e.target.value.trim() }))}
            placeholder="e.g. duffel" className="num border border-line bg-black px-2 py-1.5 text-sm" />
        </label>
        {data && <p className="hud-label ml-auto text-label-3">{data.length} bookings · refreshes every 30 s</p>}
      </div>
      {(error || actionError) && <p role="alert" className="hud-label border border-critical/50 px-3 py-2 text-critical">{error ?? actionError}</p>}
      <div className="overflow-x-auto border border-line">
        <table className="w-full min-w-[1400px] text-left text-sm">
          <thead className="hud-label border-b border-line text-label-3">
            <tr>{["Created", "User", "Partner · ref", "Code", "Service", "Booking", "Dates", "Price", "Our fee", "Status", "Via", ""].map((h) => <th key={h} className="px-3 py-2 font-normal">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-separator">
            {data?.map((b) => (
              <tr key={b.id} className="align-top">
                <td className="num whitespace-nowrap px-3 py-2 text-xs text-label-2">{b.created_at.slice(0, 16).replace("T", " ")}</td>
                <td className="num px-3 py-2 text-xs">{b.user_id ?? <span className="text-watch">unmatched</span>}</td>
                <td className="px-3 py-2"><span className="flex items-center gap-1.5 whitespace-nowrap">{b.partner_name}{b.partner_id.startsWith("sandbox_") && <SandboxBadge />}</span><span className="num text-xs text-label-3">{b.partner_ref}</span></td>
                <td className="num px-3 py-2">{b.confirmation_code ?? "—"}</td>
                <td className="px-3 py-2">{modeLabel[b.mode as Mode] ?? b.mode}{b.car_mode && <span className="block text-xs text-label-3">{b.car_mode === "rent" ? "Rent" : "Ride"} · {b.provider}</span>}</td>
                <td className="px-3 py-2">{b.title}<span className="block text-xs text-label-3">{b.travellers.map((t) => t.name).join(", ")}</span></td>
                <td className="num whitespace-nowrap px-3 py-2 text-xs">{when(b.start)}{b.end ? ` → ${when(b.end)}` : ""}</td>
                <td className="num px-3 py-2">{money(b.price, b.currency)}</td>
                <td className="num px-3 py-2 text-xs">{b.commission != null || b.fee_rate != null ? feeText(b) : "—"}</td>
                <td className="px-3 py-2"><BookingStatus status={b.status} /></td>
                <td className="hud-label px-3 py-2 text-label-3">{b.source}</td>
                <td className="px-3 py-2">
                  {b.partner_id.startsWith("sandbox_") && (
                    <span className="flex gap-1">
                      {(["changed", "cancelled", "refunded"] as const).map((s) => (
                        <button key={s} onClick={() => simulate(b.id, s)} title={`Sandbox partner sets ${s} and sends its webhook`}
                          className="hud-label border border-line px-1.5 py-0.5 text-label-2 hover:border-live hover:text-live">{s}</button>
                      ))}
                      {b.partner_id === "sandbox_art" && b.art?.shipping?.method === "ship" && (["shipped", "delivered", "damaged"] as const).map((st) => (
                        <button key={st} onClick={() => courier(b.id, st)} title="Sandbox courier reports this and the gallery sends its webhook"
                          className="hud-label border border-watch/50 px-1.5 py-0.5 text-watch hover:bg-watch/10">{st}</button>
                      ))}
                      {b.partner_id === "sandbox_rail" && ([["+15 min", { delay_min: (b.ticket?.delay_min ?? 0) + 15 }], ["Platform", { platform: String(((Number(b.ticket?.platform) || 1) % 18) + 1) }]] as const).map(([label, update]) => (
                        <button key={label} onClick={() => rail(b.id, update)} title="Sandbox operator feed reports this and the seller sends its webhook"
                          className="hud-label border border-watch/50 px-1.5 py-0.5 text-watch hover:bg-watch/10">{label}</button>
                      ))}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && !data.length && <p className="hud-label px-3 py-4 text-label-3">No bookings match.</p>}
      </div>
    </div>
  );
}
