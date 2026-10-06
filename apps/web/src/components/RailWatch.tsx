"use client";

import { useEffect, useRef } from "react";
import type { Booking } from "@/lib/api";
import { incidentOf, railChangeQualifies } from "@/lib/journey";
import { useTrip } from "@/lib/store";
import { useBookings } from "@/lib/useBookings";

const hhmm = (iso?: string | null) => iso?.slice(11, 16) ?? "";

// Keeps booked trains on the Journey Timeline (the single record). Each train booking is a trunk node;
// a delay or platform change from the operator feed is a status node on it, promoted to an incident only
// under the rail rule (money, a missed connection, a blocked next phase). Renders nothing.
export default function RailWatch() {
  const { data: bookings } = useBookings(); // re-read every 30 s; partner webhooks update the backend
  const { nodes, addNode } = useTrip();
  const written = useRef(new Set<string>()); // status keys already on the timeline

  useEffect(() => {
    const trains = (bookings ?? []).filter((b) => b.mode === "trains" && b.rail);
    if (!trains.length) return;
    const t = setTimeout(() => trains.forEach((b) => sync(b)), 0);
    return () => clearTimeout(t);

    function sync(b: Booking) {
      const rail = b.rail!;
      const legs = rail.legs;
      const trunk = nodes.find((n) => n.train?.bookingId === b.id);
      let trunkId = trunk?.id;
      // An upcoming train keeps its status and incidents with it, after the trunk node, not at "now".
      const state = trunk?.state ?? ((b.start ?? "") > new Date().toISOString().slice(0, 16) ? "upcoming" : "done");
      if (!trunk && !written.current.has(`trunk:${b.id}`)) {
        written.current.add(`trunk:${b.id}`);
        const tk = b.ticket;
        trunkId = addNode({
          type: "transit", phase: "ontrip", lane: 0, state,
          at: hhmm(b.start), title: `${legs[0].origin} → ${legs[legs.length - 1].destination}`,
          detail: [`${b.start?.slice(5, 10)} ${hhmm(b.start)}–${hhmm(b.end)}`, legs.map((l) => `${l.operator} ${l.number}`).join(" → "),
            tk?.coach && `coach ${tk.coach} seat ${tk.seat}`, rail.travel_class, b.confirmation_code && `ref ${tk?.reference ?? b.confirmation_code}`]
            .filter(Boolean).join(" · "),
          place: legs[0].origin, coords: "", source: rail.seller, origin: "/explore",
          // Fares count in the trip total under Trains (euro trips only; other currencies stay on the booking).
          ...(b.price != null && b.currency === "EUR" && b.status !== "cancelled" ? { amount: b.price, category: "Trains" as const } : {}),
          train: {
            bookingId: b.id, fromId: legs[0].origin_id, from: legs[0].origin, toId: legs[legs.length - 1].destination_id,
            to: legs[legs.length - 1].destination, depart: b.start ?? "", arrive: b.end ?? "", trains: legs.map((l) => `${l.operator} ${l.number}`).join(" → "),
            travelClass: rail.travel_class, reference: tk?.reference ?? b.confirmation_code ?? undefined, coach: tk?.coach ?? undefined,
            seat: tk?.seat ?? undefined, walletUrl: tk?.wallet_url ?? undefined, pdfUrl: tk?.pdf_url ?? undefined,
            cancelBy: tk?.cancel_by ?? undefined, payer: tk?.payer ?? "You", seller: rail.seller,
          },
        });
      }
      if (!trunkId) return;

      // Operator feed: delay and platform change are status nodes on the train.
      const delay = b.ticket?.delay_min ?? 0;
      const platform = b.ticket?.platform;
      const planned = legs[0].platform_from;
      const changes: string[] = [];
      if (delay > 0) changes.push(`+${delay} min`);
      if (platform && planned && platform !== planned) changes.push(`platform ${planned} → ${platform}`);
      if (b.status === "cancelled") changes.push("cancelled by the seller");
      const key = `${b.id}:${changes.join("|")}`;
      if (!changes.length || written.current.has(key)) return;
      written.current.add(key);

      const missed = rail.connections.filter((c) => delay > c.buffer_min);
      const cancelled = b.status === "cancelled";
      addNode({ type: "status", statusOf: trunkId, phase: "ontrip", state, at: hhmm(b.start), title: `${legs[0].operator} ${legs[0].number}: ${changes.join(", ")}`,
        detail: missed.length ? `Misses the change at ${missed.map((c) => c.station).join(", ")}` : "Operator feed · status change, no knock-on",
        place: legs[0].origin, coords: "", source: "Operator feed", origin: "/explore" });
      if (railChangeQualifies(missed.length > 0, 0, cancelled)) {
        addNode({ type: "incident", phase: "ontrip", state, at: hhmm(b.start), place: missed[0]?.station ?? legs[0].origin, coords: "", source: "Operator feed", origin: "/explore",
          title: cancelled ? `Train cancelled: ${legs[0].operator} ${legs[0].number}` : `Missed connection at ${missed[0].station}`,
          detail: cancelled ? `Seller cancelled the booking · refund ${b.status === "refunded" ? "received" : "open"}`
            : `${delay} min late into ${missed[0].station}; ${missed[0].buffer_min} min spare was planned`,
          incident: incidentOf(cancelled ? "Cancellation" : "Missed connection", { impact: cancelled ? "Blocked" : "Tight", payer: "Unknown" }) });
      }
    }
  }, [bookings, nodes, addNode]);

  return null;
}
