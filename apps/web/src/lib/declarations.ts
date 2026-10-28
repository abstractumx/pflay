// Declared sections of the pack inventory. Spec: product doc §5.13.
// PFLAY stores the declaration only: it does not diagnose, suggest doses, issue permits, clear security or handle weapons.

export type SectionId = "medical" | "kids" | "pets" | "weapons";
export type Review = "unreviewed" | "reviewed" | "none"; // "none" = nothing to declare, reviewed

export interface Medication {
  id: string;
  name: string;
  dose: string; // as the user wrote it, never suggested
  qty: number;
  bag: string;
  prescriptionPhoto: boolean;
  expiry: string;
  essential?: boolean;
}

export const medicalProfile = {
  traveler: "Sebastiano Moretti",
  conditions: "Stored by user: none",
  allergies: "Penicillin · tree nuts",
  bloodType: "A+",
  emergencyContact: "Elena Rossi · from Contacts",
};

export const medications: Medication[] = [
  { id: "m1", name: "Adrenaline auto-injector", dose: "0.3 mg, as prescribed", qty: 2, bag: "Personal item", prescriptionPhoto: true, expiry: "2027-01", essential: true },
  { id: "m2", name: "Cetirizine", dose: "10 mg, as prescribed", qty: 6, bag: "Cabin", prescriptionPhoto: false, expiry: "2027-03" },
];

export const medicalDevices: { name: string; note: string }[] = [];

export const exampleChild = {
  name: "Sofia Moretti", age: 6, documentExpiry: "Passport · 2028-05", seat: "4B, next to guardian",
  gear: "Booster car seat · checked", food: "Snacks in personal item", medications: "None delegated",
  guardian: "Sebastiano Moretti", pickup: "Elena Rossi authorized", letter: "Consent letter attached", umnr: "No (from booking)",
};

export const examplePet = {
  name: "Miso", species: "Cat", breed: "European Shorthair", weight: "4.2 kg", microchip: "380 ••• ••• 4471",
  vaccination: "Rabies · valid to 2027-02", healthCert: "Expires 2026-10-14", carrier: "45 × 30 × 28 cm",
  placement: "Cabin", approval: "AZ PETC-•••82", entry: "Unknown" as "Allowed" | "Restricted" | "Unknown",
  food: "Dry food 400 g · no medication", relief: "Reminder only: relief area at JFK T1",
};

export type WeaponStatus = "Declared" | "Airline accepted" | "Refused" | "Not carried";

export const exampleWeapon = {
  type: "Sporting firearm (user's own description)", makeSerial: "Entered by user · S/N •••• 1192",
  lockedCase: true, segment: "AZ 610 MXP → JFK", deskConfirmation: "Firearm desk ref •••-4410",
  permitPhoto: true, ammunitionApart: true, importStatus: "Unknown" as "Unknown" | "Marked allowed" | "Marked restricted",
  status: "Declared" as WeaponStatus,
};
