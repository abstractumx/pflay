"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, type Offer } from "@/lib/api";
import { haptic } from "@/lib/haptics";

// Hand-off to the partner. Aether never takes payment: hosted checkouts open in place; deep links and
// affiliate providers (Uber, SIXT…) open in a new tab while this tab waits on the return page for the booking.
export function useBook(offer: Pick<Offer, "id" | "checkout">) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const book = async () => {
    haptic("light");
    setBusy(true);
    setError(null);
    // Open the tab inside the click so popup blockers allow it; it gets its address once checkout answers.
    const tab = offer.checkout === "hosted" ? null : window.open("", "_blank");
    try {
      const out = await api.checkout(offer.id);
      if (out.checkout === "hosted") return window.location.assign(out.redirect_url);
      if (tab) {
        tab.opener = null;
        tab.location.href = out.redirect_url;
      } else {
        window.open(out.redirect_url, "_blank", "noopener");
      }
      router.push(`/explore/return?session=${out.session_id}`);
    } catch (e) {
      tab?.close();
      setError(e instanceof ApiError ? e.message : String(e));
      setBusy(false);
    }
  };
  return { book, busy, error };
}
