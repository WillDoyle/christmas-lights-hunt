import { locations } from "@/app/components/location";
import coords from "./coords.json";
import details from "./details.json";
import photoRatings from "./photo-ratings.json";

// Flat list of every street with its pre-computed coordinates (see scripts/geocode.mjs).
export const spots = Object.entries(locations).flatMap(([suburb, streets]) =>
  streets.map((street) => {
    const id = `${suburb}|${street}`;
    const c = coords[id];
    const d = details[id] || {};
    const descriptionStars = d.q || 0;
    const review = photoRatings[id];
    const photoStars = review && review.image === d.i ? review.stars : null;
    return { id, suburb, street, lat: c ? c[0] : null, lon: c ? c[1] : null, name: d.n || "", start: d.s || "", end: d.e || "", times: d.t || "", region: d.r || "", img: d.i || "", link: d.l || "", tags: d.g ? d.g.split(",") : [], descriptionStars, photoStars, stars: Math.max(descriptionStars, photoStars ?? 0) };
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

const fmt = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-AU", { day: "numeric", month: "short" });
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// Date-based status (the listing's own start/end dates). tone: on | soon | off | unknown
export function displayStatus(spot, today = todayIso()) {
  if (!spot.start && !spot.end) return { label: "Dates unconfirmed", tone: "unknown", on: false };
  if (spot.start && today < spot.start) return { label: `Starts ${fmt(spot.start)}`, tone: "soon", on: false };
  if (spot.end && today > spot.end) return { label: "Finished", tone: "off", on: false };
  const daysLeft = spot.end ? Math.round((new Date(spot.end) - new Date(today)) / 864e5) : null;
  if (daysLeft != null && daysLeft <= 3) return { label: daysLeft === 0 ? "Last night" : `On · ends ${fmt(spot.end)}`, tone: "soon", on: true };
  return { label: spot.end ? `On now · to ${fmt(spot.end)}` : "On now", tone: "on", on: true };
}

export function sourceUrl(spot) {
  return spot.region ? `https://brisbanekids.com.au/christmas-lights-${spot.region}/` : "https://brisbanekids.com.au/christmas-lights-brisbane/";
}

export function photoUrl(spot) {
  return spot.img ? `https://brisbanekids.com.au/wp-content/uploads/${spot.img}` : "";
}

export function linkLabel(url) {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    if (h.includes("facebook.com")) return "Facebook page";
    if (h.includes("instagram.com")) return "Instagram";
    if (h.includes("youtu")) return "Video";
    if (h.includes("fundraise") || h.includes("somethingbrilliant")) return "Fundraiser";
    return h;
  } catch {
    return "More info";
  }
}

const TAG_LABELS = {
  "walk-through": "Walk-through",
  synchronised: "Music & light show",
  music: "Music & light show",
  "whole-street": "Whole street",
  "multi-house": "Several houses",
  santa: "Santa",
  animated: "Animated figures",
  projection: "Projections",
  tunnel: "Light tunnel",
  snow: "Snow",
  award: "Award winner",
  interactive: "Kids activities",
  "free-treats": "Free treats",
  inflatables: "Inflatables",
  charity: "Supports charity",
  big: "Large display",
};
export function tagChips(spot) {
  return [...new Set(spot.tags.map((t) => TAG_LABELS[t]).filter(Boolean))];
}
export const STAR_LABELS = ["", "Worth a look", "Great stop", "Top pick"];
