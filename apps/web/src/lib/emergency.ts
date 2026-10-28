// Emergency line. Spec: product doc §5.14. Numbers are placeholders: the web demo never dials.

import { places, sched } from "./schedule";

export type ContactLabel = "Medical" | "Legal" | "Police / local emergency" | "Insurer" | "Airline" | "Card benefit" | "Consular";

export const localEmergency = {
  country: "Italy",
  number: "118",
  covers: "Ambulance · medical emergency",
};

export interface PartnerLine {
  id: string;
  name: string;
  labels: ContactLabel[];
  hours: string;
  covers: string;
  phone: string; // masked placeholder
  chat: boolean;
  facetime?: string; // published FaceTime endpoint, if any
  secureLink?: string; // partner's own link when there is no FaceTime
  assistanceDesk?: boolean; // contracted assistance desk, still not a dispatch
}

export const partnerLines: PartnerLine[] = [
  { id: "allianz-med", name: "Allianz Travel · Medical assistance", labels: ["Medical", "Insurer"], hours: "24/7",
    covers: "Doctor on call, hospital guarantee, repatriation", phone: "+39 02 •••• ••••", chat: true, facetime: "assist@allianz.example", assistanceDesk: true },
  { id: "allianz-legal", name: "Allianz Travel · Legal assistance", labels: ["Legal", "Insurer"], hours: "24/7 emergencies · Mon–Fri 08–20 CET",
    covers: "Lawyer referral, bail advance, legal costs up to policy limit", phone: "+39 02 •••• ••••", chat: true },
  { id: "amex", name: "Amex Platinum · Global Assist", labels: ["Card benefit"], hours: "24/7",
    covers: "Lost card, emergency cash, medical referral, travel disruption", phone: "+1 •••• ••• ••••", chat: true, secureLink: "Amex secure message" },
  { id: "ita", name: "ITA Airways · Special assistance", labels: ["Airline"], hours: "06:00–23:00 CET",
    covers: "Reduced mobility, medical clearance, unaccompanied items, rebooking", phone: "+39 06 •••• ••••", chat: true },
  { id: "consulate", name: "Consolato Generale d'Italia · New York", labels: ["Consular"], hours: "Mon–Fri 09–12 · emergency line after hours",
    covers: "Lost passport, arrest, serious accident, emergency travel document", phone: "+1 212 ••• ••••", chat: false, secureLink: "Consulate online form" },
];

// Nearest jail: where a detained traveller would be taken, so the consulate and the
// legal line can be pointed there. Sample data: verify with local police.
export interface Jail {
  id: string;
  when: string; // which leg it applies to
  name: string;
  address: string;
  near: string; // the place the distance is measured from
  driveMin: number; // sample Maps estimate
  distanceKm: number;
  authority: string;
  phone: string; // masked placeholder
}

export const nearestJails: Jail[] = [
  { id: "mxp", when: "Now · Malpensa", name: "Casa Circondariale di Busto Arsizio", address: places.jailMxp,
    near: "Malpensa T1", driveMin: sched.driveToJailMxpMin, distanceKm: 16, authority: "Ministero della Giustizia · DAP", phone: "+39 0331 ••• •••" },
  { id: "jfk", when: "On arrival · New York", name: "Queens Central Booking", address: places.jailJfk,
    near: "JFK T1", driveMin: sched.driveToJailJfkMin, distanceKm: 11, authority: "NYPD · arrest processing, then NYC DOC", phone: "+1 718 ••• ••••" },
];
