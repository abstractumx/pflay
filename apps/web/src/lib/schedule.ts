// Single source of committed times and ETA arithmetic for the sample trip.
// Every page derives its countdowns, gaps and ETAs from here, so they cannot drift apart.
// Walk and drive durations are sample Apple Maps estimates; live ETAs need MapKit (see CLAUDE.md).

// Minutes from UTC in October (Milan CEST, New York EDT; the rest are common connection hubs).
const OFFSET: Record<string, number> = { MXP: 120, JFK: -240, FCO: 120, CDG: 120, FRA: 120, ZRH: 120, AMS: 120, LHR: 60 };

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
  driveToJailMxpMin: 20, // Malpensa T1 → Busto Arsizio prison (Maps estimate)
  driveToJailJfkMin: 20, // JFK T1 → Queens Central Booking (Maps estimate)
  checkIn: "19:00",
  laundryPickupBy: "09:00", // New York: hotel collects bags left by this time
  laundryReturn: "18:00", // same day, back in the room
  laundryExpressHours: 3,
  washFoldHours: 24,
  walkToLaundromatMin: 6, // The Greenwich → wash & fold (Maps estimate)
  loungeUntil: "13:50", // Milan: Pergolesi lounge, then the walk to the gate
  roomServiceUntil: "23:00", // New York
  deliveryEtaMin: 35, // food delivery to the hotel (sample estimate)
  walkToRestaurantMin: 4, // The Greenwich → restaurant nearby (Maps estimate)
  driveToCasinoMin: 25, // The Greenwich → casino in Queens by car (Maps estimate)
};

// Landing in New York local time: departure (Milan) → UTC → + block → New York.
export const arrival = fmt(toMin(sched.departure) - OFFSET.MXP + sched.blockMin + OFFSET.JFK);
export const boardingInMinutes = toMin(sched.boarding) - toMin(sched.now);
export const airsideWaitMinutes = toMin(sched.now) - toMin(sched.securityCleared);
export const landingToPickupMin = toMin(sched.pickup) - toMin(arrival);
export const kerbReady = fmt(toMin(arrival) + sched.immigrationMin + sched.arrivalWalkMin);
export const pickupBufferMin = toMin(sched.pickup) - toMin(kerbReady);
export const hotelEta = fmt(Math.max(toMin(sched.pickup), toMin(kerbReady)) + sched.driveToHotelMin);

// The flight route of this leg: one flight when nonstop, more when it connects.
// Each flight's dep is local time at its origin; arrivals and layovers are derived.
export interface Stop { code: string; coords: string; terminal: string }
export interface Hop { flight: string; dep: string; blockMin: number; km: number }
export const route: { stops: Stop[]; hops: Hop[] } = {
  stops: [
    { code: "MXP", coords: "45.63N 008.72E", terminal: "T1" },
    { code: "JFK", coords: "40.64N 073.78W", terminal: "T1" },
  ],
  hops: [{ flight: "AZ 610", dep: sched.departure, blockMin: sched.blockMin, km: 6437 }],
};

const hopArrival = (i: number) =>
  fmt(toMin(route.hops[i].dep) - OFFSET[route.stops[i].code] + route.hops[i].blockMin + OFFSET[route.stops[i + 1].code]);
const MIN_CONNECTION = 60; // below this a connection is tight (sample threshold; real MCT varies by airport)

// One entry per intermediate stop: the inbound arrival, the connecting flight and the layover.
export const connections = route.stops.slice(1, -1).map((stop, k) => {
  const arr = hopArrival(k);
  const next = route.hops[k + 1];
  const layoverMin = (((toMin(next.dep) - toMin(arr)) % 1440) + 1440) % 1440;
  return { stop, arr, flight: next.flight, dep: next.dep, layoverMin, tight: layoverMin < MIN_CONNECTION };
});
export const routeKm = route.hops.reduce((t, h) => t + h.km, 0);
export const routeMin = route.hops.reduce((t, h) => t + h.blockMin, 0) + connections.reduce((t, c) => t + c.layoverMin, 0);
export const ete = fmt(routeMin);
export const duration = (min: number) => `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`;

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
  laundromat: "Laundromat, Hudson St, Tribeca, New York, NY",
  restaurant: "Restaurants, Greenwich St, Tribeca, New York, NY",
  casino: "Casino, Jamaica, Queens, NY",
  jailMxp: "Casa Circondariale di Busto Arsizio, Via per Cassano Magnago 102, Busto Arsizio VA",
  jailJfk: "Queens Central Booking, 125-01 Queens Blvd, Kew Gardens, NY",
};
