// Builds lib/coords.json from app/components/location.js using OpenStreetMap Nominatim.
// Run once whenever you add streets:  node scripts/geocode.mjs
// Already-resolved streets are kept, so reruns only look up new ones (1 request/sec per Nominatim policy).
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const { locations } = await import(pathToFileURL(path.join(root, "app/components/location.js")).href);
const outFile = path.join(root, "lib/coords.json");
const coords = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, "utf8")) : {};
const missing = [];

for (const [suburb, streets] of Object.entries(locations)) {
  for (const street of streets) {
    const key = `${suburb}|${street}`;
    if (coords[key]) continue;
    const q = encodeURIComponent(`${street}, ${suburb}, Queensland, Australia`);
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=au&q=${q}`;
    try {
      const res = await fetch(url, { headers: { "User-Agent": "christmas-lights-hunt-geocoder/1.0" } });
      const data = await res.json();
      if (data[0]) coords[key] = [Number(parseFloat(data[0].lat).toFixed(5)), Number(parseFloat(data[0].lon).toFixed(5))];
      else missing.push(key);
    } catch (e) {
      missing.push(key);
    }
    await new Promise((r) => setTimeout(r, 1100));
  }
}
fs.writeFileSync(outFile, JSON.stringify(coords, null, 1));
console.log(`resolved ${Object.keys(coords).length}, missing ${missing.length}`);
if (missing.length) console.log("missing:\n" + missing.join("\n"));
