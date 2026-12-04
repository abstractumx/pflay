// Search dates for Explore. The sample trip is fixed on TRIP_DAY; once that day has passed, a past date slides
// forward (keeping its distance from the trip day), because live partners reject searches in the past.
// Reads the clock: call it from an effect or a handler, never during render (server and browser would differ).
const TRIP_DAY = "2026-10-21";
const LEAD_DAYS = 14;
const DAY = 86_400_000;

const utc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const pad = (n: number) => String(n).padStart(2, "0");

export function futureDate(iso: string, now: Date = new Date()): string {
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso >= today) return iso;
  const offset = Math.max(0, Math.round((utc(iso) - utc(TRIP_DAY)) / DAY));
  return new Date(utc(today) + (LEAD_DAYS + offset) * DAY).toISOString().slice(0, 10);
}
