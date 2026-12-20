import { locations } from "@/app/components/location";
import coords from "./coords.json";

// Flat list of every street with its pre-computed coordinates (see scripts/geocode.mjs).
export const spots = Object.entries(locations).flatMap(([suburb, streets]) =>
  streets.map((street) => {
    const id = `${suburb}|${street}`;
    const c = coords[id];
    return { id, suburb, street, lat: c ? c[0] : null, lon: c ? c[1] : null };
  })
);

export function distanceKm(a, b) {
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatDistance(km) {
  return km < 1 ? `${Math.round(km * 10) * 100} m` : `${km.toFixed(km < 10 ? 1 : 0)} km`;
}

export function directionsUrl(spot) {
  const dest = spot.lat != null ? `${spot.lat},${spot.lon}` : encodeURIComponent(`${spot.street}, ${spot.suburb} QLD, Australia`);
  return `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=driving`;
}
