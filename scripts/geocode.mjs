// Builds lib/coords.json from app/components/location.js using OpenStreetMap Nominatim.
// Run whenever streets change:  node scripts/geocode.mjs
// Existing results are kept (rerun only looks up new ones); entries no longer in location.js are pruned.
// Tries the full address first, then the street without its house number. ~1 request/sec (Nominatim policy).
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const { locations } = await import(pathToFileURL(path.join(root, "app/components/location.js")).href);
const outFile = path.join(root, "lib/coords.json");
const prev = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, "utf8")) : {};
const coords = {};
const missing = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Reject results far outside South East Queensland (wrong state / same street name elsewhere)
const inSEQ = (lat, lon) => lat < -26.5 && lat > -28.4 && lon > 152.0 && lon < 153.7;

async function lookup(q) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=au&q=${encodeURIComponent(q)}`;
  await sleep(1100);
  try {
    const res = await fetch(url, { headers: { "User-Agent": "christmas-lights-hunt-geocoder/1.0" } });
    const data = await res.json();
    if (data[0]) {
      const lat = parseFloat(data[0].lat), lon = parseFloat(data[0].lon);
      if (inSEQ(lat, lon)) return [Number(lat.toFixed(5)), Number(lon.toFixed(5))];
    }
  } catch {}
  return null;
}

for (const [suburb, streets] of Object.entries(locations)) {
  for (const street of streets) {
    const key = `${suburb}|${street}`;
    if (prev[key]) { coords[key] = prev[key]; continue; }
    // "1/90 Cirrus Way" -> "90 Cirrus Way"; "44-48 X" -> "44 X"; strip number entirely as last resort
    const simple = street.replace(/^\d+[a-zA-Z]?\//, "").replace(/^(\d+)[a-zA-Z]?-\d+/, "$1");
    const bare = street.replace(/^[\d/\-a-zA-Z]*\d[\d/\-a-zA-Z]*\s+(?=[A-Za-z])/, "");
    let hit = await lookup(`${simple}, ${suburb}, Queensland, Australia`);
    if (!hit && bare !== simple) hit = await lookup(`${bare}, ${suburb}, Queensland, Australia`);
    if (hit) coords[key] = hit; else missing.push(key);
  }
}
fs.writeFileSync(outFile, JSON.stringify(coords, null, 1));
console.log(`resolved ${Object.keys(coords).length}, missing ${missing.length}`);
if (missing.length) console.log("missing:\n" + missing.join("\n"));
