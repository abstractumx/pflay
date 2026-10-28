// Profile sample data. Spec: product doc §5.9.

export const account = {
  name: "Sebastiano Moretti",
  relayEmail: "s•••@privaterelay.appleid.com",
  lastSync: "12s ago",
  devices: [
    { name: "iPhone 17 Pro", last: "now" },
    { name: "Apple Watch Ultra 3", last: "1m ago" },
    { name: "MacBook Pro", last: "2h ago" },
  ],
  homeStation: "eu:8490", // Milano Centrale (station directory id); sits first in train From / To boxes
};

// Status only: numbers are never shown in lists.
export const documents = [
  { name: "Passport · IT", status: "Valid", detail: "Expires Mar 2031", level: "onTime" as const },
  { name: "ESTA · US", status: "Approved", detail: "Valid until Jun 2027", level: "onTime" as const },
  { name: "Global Entry", status: "None", detail: "Not on file", level: "info" as const },
];

export const loyalty = [
  { program: "ITA Volare", tier: "Executive", number: "•••• 4821", alliance: "SkyTeam" },
  { program: "Flying Blue", tier: "Silver", number: "•••• 0937", alliance: "SkyTeam" },
  { program: "Marriott Bonvoy", tier: "Gold", number: "•••• 5512", alliance: "Hotel" },
];

export const companions = [
  { name: "Elena Rossi", relation: "Partner · shares trips" },
  { name: "Daniel Ortiz", relation: "Colleague · shared calendar" },
];

export type PermissionStatus = "Granted" | "Limited" | "Off" | "Not asked";

export const permissions: { service: string; status: PermissionStatus; feeds: string; note?: string }[] = [
  { service: "Wallet", status: "Granted", feeds: "Transit and stay nodes · passes, hotel keys" },
  { service: "Calendar", status: "Granted", feeds: "Trip blocks · node write-back · companions" },
  { service: "Contacts", status: "Limited", feeds: "Encounter nodes · companions", note: "Picker only" },
  { service: "Photos", status: "Limited", feeds: "Note nodes · location enrichment", note: "Picker only" },
  { service: "Reminders", status: "Granted", feeds: "Packing, documents, follow-ups" },
  { service: "Maps & Location", status: "Granted", feeds: "Milestones · saved places", note: "While using" },
  { service: "Weather", status: "Granted", feeds: "Every location node", note: "No prompt" },
  { service: "Health", status: "Off", feeds: "Sleep and stress on travel days", note: "Read-only" },
];
