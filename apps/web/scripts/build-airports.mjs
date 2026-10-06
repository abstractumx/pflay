// Regenerates src/lib/airports.json from OurAirports (public domain): every open airport with an IATA code.
// Run: npm run data:airports
import { writeFileSync } from "node:fs";

const src = "https://davidmegginson.github.io/ourairports-data/airports.csv";
const text = await (await fetch(src)).text();

// Minimal RFC 4180 parser: quoted fields may hold commas and doubled quotes.
function parse(csv) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (quoted) {
      if (ch === '"' && csv[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (ch !== "\r") field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const [head, ...rows] = parse(text);
const col = Object.fromEntries(head.map((h, i) => [h, i]));
// Rank for the picker: 0 = large with scheduled service … 3 = no scheduled service.
const rank = (type, scheduled) =>
  scheduled !== "yes" ? 3 : type === "large_airport" ? 0 : type === "medium_airport" ? 1 : 2;
const round = (n) => Math.round(Number(n) * 100) / 100;

const out = rows
  .filter((r) => r[col.iata_code]?.trim() && r[col.type] !== "closed")
  .map((r) => [
    r[col.iata_code].trim().toUpperCase(),
    r[col.name],
    r[col.municipality],
    r[col.iso_country],
    round(r[col.longitude_deg]),
    round(r[col.latitude_deg]),
    rank(r[col.type], r[col.scheduled_service]),
    r[col.keywords], // aliases used by search: "TYO, Tokyo", "NYC", "LON, Londres"
  ])
  .sort((a, b) => a[6] - b[6] || a[0].localeCompare(b[0]));

writeFileSync(new URL("../src/lib/airports.json", import.meta.url), JSON.stringify(out));
console.log(`${out.length} airports`);
