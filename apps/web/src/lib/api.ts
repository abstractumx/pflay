// Client for the PFLAY backend (src/backend/, FastAPI). Types come from the OpenAPI contract:
// `npm run api:types` regenerates src/lib/api-types.ts from shared/api-contracts/openapi.json.
// Payment never goes through these calls: checkout only returns the partner's URL.
import type { components } from "@/lib/api-types";

type S = components["schemas"];
export type Mode = S["SearchQuery"]["mode"];
export type SearchQuery = S["SearchQuery"];
export type Offer = S["Offer"];
export type PartnerStatus = S["PartnerStatus"];
export type SearchResponse = S["SearchResponse"];
export type Booking = S["BookingOut"];
export type CheckoutSession = S["SessionOut"];
export type Station = S["Station"];
export type ArtVenue = S["ArtVenue"];
export type RailDetails = S["RailDetails"];
export type RailConnection = S["RailConnection"];
export type BookingStatus = "pending" | "confirmed" | "changed" | "cancelled" | "refunded";
// radius_km has a server default (5 km); responses echo it back, so the generated type marks it required.
export type HotelQuery = Omit<S["HotelQuery"], "radius_km"> & { radius_km?: number };
export type HotelCard = S["HotelCard"];
export type HotelSearch = S["HotelSearchResponse"];
export type HotelPage = S["HotelPage"];
export type RoomGroup = S["RoomGroup"];
export type RoomOffer = S["RoomOfferOut"];
export type Stay = S["StayDetails"];

// Hotel query ⇄ URL parameters, so a hotel page link carries its stay and survives a reload.
export const hotelParams = (q: HotelQuery) =>
  new URLSearchParams({ place: q.place, lat: String(q.lat), lon: String(q.lon), check_in: q.check_in, check_out: q.check_out,
    guests: String(q.guests ?? 2), rooms: String(q.rooms ?? 1) });
export function hotelQueryFrom(p: URLSearchParams): HotelQuery | null {
  const [lat, lon] = [Number(p.get("lat")), Number(p.get("lon"))];
  const place = p.get("place"), check_in = p.get("check_in"), check_out = p.get("check_out");
  if (!place || !check_in || !check_out || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { place, lat, lon, check_in, check_out, guests: Number(p.get("guests")) || 2, rooms: Number(p.get("rooms")) || 1 };
}

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
// Dev sign-in until Sign in with Apple is set up (src/backend/app/core/auth.py).
const DEV_USER = process.env.NEXT_PUBLIC_DEV_USER ?? "dev-traveller";
const ADMIN_TOKEN = process.env.NEXT_PUBLIC_ADMIN_TOKEN ?? "dev-admin"; // dev only; never ship an admin token to browsers

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function call<T>(path: string, init: RequestInit = {}, admin = false): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { "content-type": "application/json", ...(admin ? { "X-Admin-Token": ADMIN_TOKEN } : { "X-Dev-User": DEV_USER }), ...init.headers },
    });
  } catch {
    throw new ApiError(0, `Backend unreachable at ${API_URL}. Start it with \`make dev\` in src/backend/.`);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(res.status, typeof body?.detail === "string" ? body.detail : `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

export const api = {
  search: (q: SearchQuery) => call<SearchResponse>("/v1/search", post(q)),
  hotels: (q: HotelQuery) => call<HotelSearch>("/v1/hotels/search", post(q)),
  hotel: (id: string, q: HotelQuery) => call<HotelPage>(`/v1/hotels/${encodeURIComponent(id)}?${hotelParams(q)}`),
  checkout: (offerId: string) => call<S["CheckoutOut"]>("/v1/checkout", post({ offer_id: offerId })),
  session: (id: string) => call<CheckoutSession>(`/v1/checkout/${id}`),
  confirm: (id: string, confirmation_code: string, travellers: string[]) =>
    call<CheckoutSession>(`/v1/checkout/${id}/confirm`, post({ confirmation_code, travellers })),
  abandon: (id: string, outcome: "cancelled" | "failed") => call<CheckoutSession>(`/v1/checkout/${id}/abandon`, post({ outcome })),
  bookings: () => call<Booking[]>("/v1/bookings"),
  stations: (q: string) => call<Station[]>(`/v1/stations?q=${encodeURIComponent(q)}`),
  station: (id: string) => call<Station>(`/v1/stations/${encodeURIComponent(id)}`),
  artVenues: (city: string) => call<ArtVenue[]>(`/v1/art/venues?city=${encodeURIComponent(city)}`),
  requestStation: (query: string) => call<{ received: boolean }>("/v1/stations/requests", post({ query })),
  booking: (id: string) => call<Booking>(`/v1/bookings/${id}`),
  admin: {
    bookings: (filter: { status?: string; partner_id?: string; mode?: string }) =>
      call<Booking[]>(`/v1/admin/bookings?${new URLSearchParams(Object.entries(filter).filter(([, v]) => v) as [string, string][])}`, {}, true),
    sandboxStatus: (id: string, status: Exclude<BookingStatus, "pending">) =>
      call<Booking>(`/v1/admin/bookings/${id}/sandbox-status`, post({ status }), true),
    sandboxArt: (id: string, status: "shipped" | "delivered" | "damaged" | "lost") =>
      call<Booking>(`/v1/admin/bookings/${id}/sandbox-art`, post({ status }), true),
    sandboxRail: (id: string, update: { delay_min?: number; platform?: string }) =>
      call<Booking>(`/v1/admin/bookings/${id}/sandbox-rail`, post(update), true),
  },
};

export const modeLabel: Record<Mode, string> = { flights: "Flights", hotels: "Hotels", trains: "Trains", cars: "Cars", events: "Events", art: "Art" };

// Money in the offer's own currency (partners quote EUR, USD, …).
export const money = (amount: number | null | undefined, currency: string | null | undefined) =>
  amount == null ? "Price at partner" : new Intl.NumberFormat("en-GB", { style: "currency", currency: currency ?? "EUR", maximumFractionDigits: 0 }).format(amount);

// "2026-10-21T14:35" → "21 Oct 14:35" (fixed format, no time-zone conversion: times are local to the place).
export function when(iso: string | null | undefined) {
  if (!iso) return "—";
  const [d, t] = iso.split("T");
  const [, m, day] = d.split("-");
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m) - 1];
  return `${Number(day)} ${month}${t ? ` ${t.slice(0, 5)}` : ""}`;
}

// PFLAY's referral fee exactly as the partner reported it; never estimated here.
export function feeText(b: Pick<Booking, "commission" | "commission_currency" | "fee_rate" | "commission_status" | "currency">) {
  if (b.commission == null) return b.fee_rate != null ? `${(b.fee_rate * 100).toFixed(1)} % · amount not reported yet` : "Not reported by the partner yet";
  const rate = b.fee_rate != null ? ` (${(b.fee_rate * 100).toFixed(1)} %)` : "";
  const amount = new Intl.NumberFormat("en-GB", { style: "currency", currency: b.commission_currency ?? b.currency ?? "EUR" }).format(b.commission);
  return `${amount}${rate} · ${b.commission_status ?? "pending"}`;
}

export const carModeLabel: Record<string, string> = { rent: "Rental car", ride: "Ride" };

export const minutes = (m: number | null | undefined) => (m == null ? "—" : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`);
