"use client";

import { useEffect, useRef } from "react";
import type { Booking } from "@/lib/api";
import { rules } from "@/lib/art";
import { incidentOf } from "@/lib/journey";
import { useTrip } from "@/lib/store";
import { useBookings } from "@/lib/useBookings";

// Keeps art bought on the trip on the Journey Timeline: the purchase is an expense node (Art category,
// converted to euros at the sample rate), courier updates are status nodes on it, and a damaged or lost
// shipment becomes an incident. Renders nothing; the bookings come from the backend.
export default function ArtWatch() {
  const { data: bookings } = useBookings();
  const { nodes, addNode } = useTrip();
  const written = useRef(new Set<string>());

  useEffect(() => {
    const art = (bookings ?? []).filter((b) => b.mode === "art" && b.art);
    if (!art.length) return;
    const t = setTimeout(() => art.forEach(sync), 0);
    return () => clearTimeout(t);

    function sync(b: Booking) {
      const a = b.art!;
      const purchase = nodes.find((n) => n.origin === "/services/art" && n.type === "expense" && n.detail.includes(b.id));
      let id = purchase?.id;
      if (!purchase && !written.current.has(`buy:${b.id}`)) {
        written.current.add(`buy:${b.id}`);
        const eur = b.price != null ? Math.round(b.price * (b.currency === "USD" ? rules.usdToEur : 1)) : undefined;
        id = addNode({ type: "expense", phase: "ontrip", title: `Art · ${a.artist}, ${a.title}`, place: a.gallery, coords: "",
          detail: [`${a.medium}`, a.shipping?.method === "carry" ? "carried home" : `shipped insured · ${a.shipping?.tracking ?? ""}`,
            b.currency !== "EUR" ? `${b.price} ${b.currency} at a sample rate` : "", `booking ${b.id}`].filter(Boolean).join(" · "),
          source: a.gallery, origin: "/services/art", ...(eur != null && b.status !== "cancelled" ? { amount: eur, category: "Art" as const } : {}) });
      }
      const status = a.shipping?.method === "ship" ? a.shipping.status : null;
      if (!id || !status || status === "preparing" || written.current.has(`${b.id}:${status}`)) return;
      written.current.add(`${b.id}:${status}`);
      addNode({ type: "status", statusOf: id, phase: "ontrip", title: `${a.title}: ${status}`, place: a.gallery, coords: "",
        detail: `${a.shipping?.carrier ?? "Courier"} · tracking ${a.shipping?.tracking ?? "—"}`, source: "Courier", origin: "/services/art" });
      if (status === "damaged" || status === "lost") {
        addNode({ type: "incident", phase: "ontrip", title: `Artwork ${status} in shipping: ${a.title}`, place: a.gallery, coords: "",
          detail: `Insured for ${a.shipping?.insured_value ?? b.price} ${b.currency} by the gallery's courier · claim with the gallery`,
          source: "Courier", origin: "/services/art", incident: incidentOf("Other", { payer: "Unknown" }) });
      }
    }
  }, [bookings, nodes, addNode]);

  return null;
}
