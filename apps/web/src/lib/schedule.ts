// Single source of committed times and ETA arithmetic for the sample trip.
// Every page derives its countdowns, gaps and ETAs from here, so they cannot drift apart.
// Walk and drive durations are sample Apple Maps estimates; live ETAs need MapKit (see CLAUDE.md).

const OFFSET = { MXP: 120, JFK: -240 }; // minutes from UTC in October: Milan CEST, New York EDT

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const fmt = (min: number) => `${String(Math.floor((((min % 1440) + 1440) % 1440) / 60)).padStart(2, "0")}:${String((((min % 60) + 60) % 60)).padStart(2, "0")}`;

export const sched = {
  now: "11:42", // Milan
  securityCleared: "09:48",
  boarding: "14:05",
  gateClose: "14:20",
  departure: "14:35",
  blockMin: 525, // AZ 610, 8h 45m
  immigrationMin: 35, // JFK estimate with ESTA
  arrivalWalkMin: 8, // gate → arrivals kerb (Maps estimate)
  pickup: "18:00", // New York
  driveToHotelMin: 55, // JFK T1 → Tribeca by car (Maps estimate)
  checkIn: "19:00",
};

// Landing in New York local time: departure (Milan) → UTC → + block → New York.
export const arrival = fmt(toMin(sched.departure) - OFFSET.MXP + sched.blockMin + OFFSET.JFK);
export const boardingInMinutes = toMin(sched.boarding) - toMin(sched.now);
export const airsideWaitMinutes = toMin(sched.now) - toMin(sched.securityCleared);
export const landingToPickupMin = toMin(sched.pickup) - toMin(arrival);
export const kerbReady = fmt(toMin(arrival) + sched.immigrationMin + sched.arrivalWalkMin);
export const pickupBufferMin = toMin(sched.pickup) - toMin(kerbReady);
export const hotelEta = fmt(Math.max(toMin(sched.pickup), toMin(kerbReady)) + sched.driveToHotelMin);
export const ete = fmt(sched.blockMin);

export const gates = {
  B38: { distanceM: 326, walkMin: 7, bearing: "332°" },
  B42: { distanceM: 412, walkMin: 9, bearing: "047°" },
} as const;

// Apple Maps directions: on iPhone this opens the Maps app; on a Mac or other browsers, maps.apple.com.
export type MapsMode = "walk" | "drive" | "transit";
const flag: Record<MapsMode, string> = { walk: "w", drive: "d", transit: "r" };
export const appleMaps = (to: string, mode: MapsMode, from?: string) =>
  `https://maps.apple.com/?${from ? `saddr=${encodeURIComponent(from)}&` : ""}daddr=${encodeURIComponent(to)}&dirflg=${flag[mode]}`;

export const places = {
  gate: (g: string) => `Gate ${g}, Milan Malpensa Airport Terminal 1`,
  lounge: "Sala VIP Pergolesi, Milan Malpensa Airport Terminal 1",
  jfk: "JFK Terminal 1, Jamaica, NY",
  hotel: "The Greenwich Hotel, 377 Greenwich St, New York, NY",
};
