# Christmas Light Hunt 2026

Mobile-first map of Christmas light streets around Brisbane. Next.js 15, Tailwind, Leaflet.

- Map-first layout with a swipeable bottom sheet on phones, sidebar on desktop
- Search, "Near me" (sorts by distance), one-tap Navigate, and a "hunted" checklist saved on the device
- Street coordinates are pre-computed in `lib/coords.json`, so there are no live geocoding calls

## Adding streets

1. Add suburbs/streets to `app/components/location.js`
2. Run `node scripts/geocode.mjs` (looks up only the new ones, ~1 second each)
3. Streets it can't find are listed; they still appear in the list and Navigate falls back to a text search

## Develop

```bash
npm install
npm run dev
```
