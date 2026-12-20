"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

const COLORS = { todo: "#f87171", hunted: "#4ade80", selected: "#fafafa" };

// Leaflet is imported lazily inside the effect so it never blocks first paint.
export default function MapView({ spots, hunted, selectedId, userPos, onSelect, bottomInset = 0 }) {
  const el = useRef(null);
  const state = useRef({ L: null, map: null, markers: new Map(), user: null });
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const insetRef = useRef(bottomInset);
  insetRef.current = bottomInset;
  const latest = useRef({ hunted, selectedId });
  latest.current = { hunted, selectedId };

  function paint() {
    const { hunted: h, selectedId: sel } = latest.current;
    state.current.markers.forEach((m, id) => {
      const isSel = id === sel;
      const color = isSel ? COLORS.selected : h.has(id) ? COLORS.hunted : COLORS.todo;
      m.setStyle({ fillColor: color, color: "#0a0a0a", weight: isSel ? 4 : 2 });
      m.setRadius(isSel ? 13 : 8);
      if (isSel) m.bringToFront();
    });
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current) return;
      const map = L.map(el.current, { zoomControl: false, preferCanvas: true });
      L.control.zoom({ position: "topright" }).addTo(map);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        className: "dark-tiles",
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);

      const located = spots.filter((s) => s.lat != null);
      located.forEach((s) => {
        const m = L.circleMarker([s.lat, s.lon], { radius: 8, weight: 2, color: "#0a0a0a", fillOpacity: 0.95 });
        m.on("click", () => onSelectRef.current(s.id));
        m.addTo(map);
        state.current.markers.set(s.id, m);
      });
      if (located.length) map.fitBounds(L.latLngBounds(located.map((s) => [s.lat, s.lon])), { padding: [30, 30] });
      else map.setView([-27.4698, 153.0251], 11);

      state.current.L = L;
      state.current.map = map;
      paint();
      setTimeout(() => map.invalidateSize(), 0);
    })();
    return () => {
      cancelled = true;
      state.current.map?.remove();
      state.current = { L: null, map: null, markers: new Map(), user: null };
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    paint();
  }, [hunted, selectedId]);

  useEffect(() => {
    const { map, markers } = state.current;
    const m = selectedId && markers.get(selectedId);
    if (map && m) {
      // Centre the pin in the part of the map that isn't covered by the bottom sheet.
      const z = Math.max(map.getZoom(), 16);
      const target = map.unproject(map.project(m.getLatLng(), z).add([0, insetRef.current / 2]), z);
      map.flyTo(target, z, { duration: 0.8 });
    }
  }, [selectedId]);

  useEffect(() => {
    const { L, map } = state.current;
    if (!L || !map || !userPos) return;
    state.current.user?.remove();
    state.current.user = L.circleMarker([userPos.lat, userPos.lon], {
      radius: 8, weight: 3, color: "#fff", fillColor: "#3b82f6", fillOpacity: 1,
    }).addTo(map);
  }, [userPos]);

  return <div ref={el} className="h-full w-full bg-[#0a0a0a]" aria-label="Map of Christmas light streets" />;
}
