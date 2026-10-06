// Regenerates src/lib/places.json from GeoNames cities15000 (CC BY 4.0): every city over 15,000 people
// plus named areas inside cities (feature code PPLX: Brera, Shibuya, SoHo…), each area tagged with its city.
// Run: npm run data:places   (needs curl and unzip)
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const tsv = execSync("curl -sSfL https://download.geonames.org/export/dump/cities15000.zip | funzip", { maxBuffer: 1 << 28 }).toString();
const rows = tsv.split("\n").filter(Boolean).map((l) => l.split("\t"));
const round = (n) => Math.round(Number(n) * 10000) / 10000;
const latin = (s) => /^[\p{Script=Latin}\s'’.-]+$/u.test(s);

const cities = rows.filter((r) => r[7] !== "PPLX");
// An area's city: the most populous city within 25 km.
function parentOf(r) {
  const [lat, lon] = [Number(r[4]), Number(r[5])];
  let best = null;
  for (const c of cities) {
    const dLat = (Number(c[4]) - lat) * 111, dLon = (Number(c[5]) - lon) * 111 * Math.cos((lat * Math.PI) / 180);
    if (dLat * dLat + dLon * dLon <= 625 && (!best || Number(c[14]) > Number(best[14]))) best = c;
  }
  return best ? best[1] : "";
}

const out = rows.map((r) => {
  const pop = Number(r[14]) || 0;
  const area = r[7] === "PPLX";
  // A few Latin-script alternate names for big cities ("Milano", "München", "Roma").
  const alts = pop >= 500_000 ? [...new Set(r[3].split(",").filter((a) => a && a !== r[1] && latin(a) && a.length < 30))].slice(0, 25).join(",") : "";
  return [r[1], r[8], round(r[4]), round(r[5]), area ? 1 : 0, pop, area ? parentOf(r) : "", alts];
}).sort((a, b) => b[5] - a[5]);

writeFileSync(new URL("../src/lib/places.json", import.meta.url), JSON.stringify(out));
console.log(`${out.length} places (${out.filter((p) => p[4]).length} areas)`);
