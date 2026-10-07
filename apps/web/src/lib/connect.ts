// Connect · 18+ (Services): Aether's own opt-in matching between travellers whose trips overlap.
// Aether does not read or merge other dating apps (none offers a public API for it); it links out to them.
// Sample data. Real profiles need a server-side matching service, age verification and an ADR
// (dating data includes sensitive personal data under GDPR).

export type Intention = "Friendship" | "Dating" | "Relationship" | "Activity partner";
export type Gender = "Woman" | "Man" | "Non-binary";

export interface Traveller {
  id: string;
  name: string; // first name only
  age: number;
  gender: Gender;
  from: string;
  area: string; // where they stay, never an address
  areaKm: number; // distance from your hotel
  stay: [string, string]; // YYYY-MM-DD, in the same city as you
  intentions: Intention[];
  interests: string[];
  languages: string[];
  verified: boolean; // age and photo verified
  likedYou: boolean; // sample: a mutual match appears when you like them back
  bio: string;
}

export interface MyProfile {
  optedIn: boolean;
  adult: boolean; // confirmed 18+ (real build: verified age)
  intentions: Intention[];
  interests: string[];
  languages: string[];
  showMe: Gender[];
  maxKm: number;
}

export const myStay: [string, string] = ["2026-10-21", "2026-10-23"]; // New York, The Greenwich (from the trip)
export const city = "New York";

export const allIntentions: Intention[] = ["Friendship", "Dating", "Relationship", "Activity partner"];
export const allInterests = ["Art", "Jazz", "Running", "Food", "Photography", "Design", "Startups", "Museums", "Wine", "Cinema", "Hiking", "Architecture"];

export const defaultProfile: MyProfile = {
  optedIn: false, adult: false, intentions: ["Friendship", "Dating"], interests: ["Art", "Food", "Design", "Jazz"],
  languages: ["Italian", "English"], showMe: ["Woman", "Man", "Non-binary"], maxKm: 5,
};

export const travellers: Traveller[] = [
  { id: "t1", name: "Clara", age: 31, gender: "Woman", from: "Lyon", area: "SoHo", areaKm: 1.2, stay: ["2026-10-20", "2026-10-24"],
    intentions: ["Dating", "Friendship"], interests: ["Art", "Design", "Wine", "Museums"], languages: ["French", "English", "Italian"],
    verified: true, likedYou: true, bio: "Here for a design fair. Looking for someone to explore galleries with." },
  { id: "t2", name: "Jonas", age: 34, gender: "Man", from: "Hamburg", area: "Chelsea", areaKm: 2.8, stay: ["2026-10-22", "2026-10-26"],
    intentions: ["Activity partner", "Friendship"], interests: ["Running", "Architecture", "Food"], languages: ["German", "English"],
    verified: true, likedYou: false, bio: "Morning runs on the Hudson, evenings at food halls." },
  { id: "t3", name: "Maya", age: 29, gender: "Woman", from: "Toronto", area: "Tribeca", areaKm: 0.4, stay: ["2026-10-21", "2026-10-23"],
    intentions: ["Dating", "Relationship"], interests: ["Jazz", "Food", "Photography", "Cinema"], languages: ["English", "French"],
    verified: true, likedYou: true, bio: "Work trip, free evenings. Jazz clubs and good ramen." },
  { id: "t4", name: "Sam", age: 27, gender: "Non-binary", from: "London", area: "East Village", areaKm: 3.6, stay: ["2026-10-23", "2026-10-30"],
    intentions: ["Friendship", "Dating"], interests: ["Cinema", "Art", "Startups"], languages: ["English"],
    verified: false, likedYou: false, bio: "Indie cinema and too much coffee." },
  { id: "t5", name: "Luca", age: 36, gender: "Man", from: "Turin", area: "Midtown", areaKm: 5.4, stay: ["2026-10-19", "2026-10-22"],
    intentions: ["Relationship"], interests: ["Wine", "Food", "Hiking", "Design"], languages: ["Italian", "English"],
    verified: true, likedYou: false, bio: "Conference week. Happy to find a good trattoria in Manhattan." },
  { id: "t6", name: "Aiko", age: 33, gender: "Woman", from: "Osaka", area: "Williamsburg", areaKm: 6.9, stay: ["2026-10-25", "2026-10-29"],
    intentions: ["Friendship"], interests: ["Photography", "Museums", "Architecture"], languages: ["Japanese", "English"],
    verified: true, likedYou: false, bio: "Photographing old buildings." },
];

const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000) + 1;

// Overlap of two stays in days (inclusive), 0 if none.
export function overlapDays(a: [string, string], b: [string, string]) {
  const start = a[0] > b[0] ? a[0] : b[0];
  const end = a[1] < b[1] ? a[1] : b[1];
  return end < start ? 0 : days(start, end);
}

export interface Factor { label: string; weight: number; score: number; note: string }

// An explained compatibility score: every point comes from a stated factor. No accuracy promise.
export function compatibility(me: MyProfile, t: Traveller): { total: number; factors: Factor[] } {
  const overlap = overlapDays(myStay, t.stay);
  const shared = t.interests.filter((i) => me.interests.includes(i));
  const union = new Set([...me.interests, ...t.interests]).size || 1;
  const intent = t.intentions.filter((i) => me.intentions.includes(i));
  const lang = t.languages.filter((l) => me.languages.includes(l));
  const factors: Factor[] = [
    { label: "Time together", weight: 30, score: overlap / days(...myStay), note: overlap ? `${overlap} day${overlap > 1 ? "s" : ""} in ${city} at the same time` : "No overlap with your stay" },
    { label: "Looking for", weight: 25, score: intent.length ? 1 : 0, note: intent.length ? intent.join(", ") : "Different intentions" },
    { label: "Interests", weight: 25, score: shared.length / union, note: shared.length ? shared.join(", ") : "No shared interests yet" },
    { label: "Language", weight: 10, score: lang.length ? 1 : 0, note: lang.length ? lang.join(", ") : "No shared language" },
    { label: "Nearby", weight: 10, score: Math.max(0, 1 - t.areaKm / 8), note: `${t.area}, about ${t.areaKm} km from your hotel` },
  ];
  return { total: Math.round(factors.reduce((s, f) => s + f.weight * Math.min(1, f.score), 0)), factors };
}

// Other dating apps: Aether links out and never reads them. Travel features as the apps name them.
export const otherApps = [
  { name: "Tinder", url: "https://tinder.com/", travel: "Passport (paid) sets your location to the destination before you arrive" },
  { name: "Bumble", url: "https://bumble.com/", travel: "Travel mode (Premium) shows you in the destination city" },
  { name: "Hinge", url: "https://hinge.co/", travel: "Location follows your phone; update it when you land" },
  { name: "Facebook Dating", url: "https://www.facebook.com/dating", travel: "Inside the Facebook app; location follows your phone" },
  { name: "Pure", url: "https://pure.app/", travel: "Short-lived, anonymous profiles; location follows your phone" },
  { name: "Lovoo", url: "https://www.lovoo.com/", travel: "Popular in Germany and Italy; location follows your phone" },
];

export const safety = [
  "Meet in a public place the first time; Aether suggests venues, never a home address",
  "Share the plan (who, where, when) with your emergency contact in one tap",
  "Set a check-in time; if you don't confirm, Aether reminds you to update your contact",
  "Block and report from any profile or chat; reports are reviewed by people",
  "The local emergency number is always one tap away in the Emergency line",
];
