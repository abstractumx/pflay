"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";

const REFRESH_MS = 30_000; // partners change bookings (schedule change, cancellation); webhooks update the backend

// Loads from the backend and re-reads it every 30 s so partner-side changes show up.
export function usePolled<T>(load: () => Promise<T>, key: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => load()
      .then((d) => { if (live) { setData(d); setError(null); } })
      .catch((e) => { if (live) setError(e instanceof ApiError ? e.message : String(e)); });
    const first = setTimeout(read, 0);
    const every = setInterval(read, REFRESH_MS);
    return () => { live = false; clearTimeout(first); clearInterval(every); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { data, error };
}

export const useBookings = () => usePolled(api.bookings, "bookings");
export const useBooking = (id: string) => usePolled(() => api.booking(id), `booking:${id}`);
