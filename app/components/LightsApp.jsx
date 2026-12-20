"use client";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronUp, Clock, Crosshair, ExternalLink, Navigation, Search, X } from "lucide-react";
import { directionsUrl, displayStatus, distanceKm, formatDistance, photoUrl, sourceUrl, spots } from "@/lib/spots";
import { cn } from "@/lib/utils";
import img1 from "@/public/merry-christmas-1.webp";
import img2 from "@/public/merry-christmas-2.webp";
import img3 from "@/public/merry-christmas-3.webp";

const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-[#0b0b10]" />,
});

const STORAGE_KEY = "clh-2026-hunted";
const TONES = { on: "text-green-400", soon: "text-amber-300", off: "text-white/40", unknown: "text-white/40" };
const FILTERS = [
  ["now", "On now"],
  ["all", "All"],
  ["todo", "To visit"],
  ["done", "Hunted"],
];
// peek = just search + selected card, half/full = list visible (mobile bottom sheet only)
const SHEET = { peek: "h-auto", half: "h-[52dvh]", full: "h-[88dvh]" };

function SpotPhoto({ spot }) {
  const [failed, setFailed] = useState(false);
  const src = photoUrl(spot);
  useEffect(() => setFailed(false), [spot.id]);
  if (!src || failed) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={`${spot.name || spot.street}, ${spot.suburb}`}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="mb-2.5 h-32 w-full rounded-xl bg-white/5 object-cover md:h-44"
    />
  );
}

function SpotMeta({ spot }) {
  const st = displayStatus(spot);
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
      <span className={cn("font-medium", TONES[st.tone])}>{st.label}</span>
      {spot.times && <span className="flex items-center gap-1 text-white/60"><Clock className="h-3 w-3" />{spot.times}</span>}
    </div>
  );
}

export default function LightsApp() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("now");
  const [hunted, setHunted] = useState(() => new Set());
  const [selectedId, setSelectedId] = useState(null);
  const [userPos, setUserPos] = useState(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState("");
  const [sheet, setSheet] = useState("half");
  const dragY = useRef(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      setHunted(new Set(saved));
    } catch {}
  }, []);

  const toggleHunted = useCallback((id) => {
    setHunted((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...next])); } catch {}
      return next;
    });
  }, []);

  const select = useCallback((id) => {
    setSelectedId(id);
    setSheet((s) => (window.matchMedia("(min-width: 768px)").matches ? s : "peek"));
  }, []);

  const locate = () => {
    if (!navigator.geolocation) return setGeoError("Location isn't available on this device.");
    setLocating(true);
    setGeoError("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const pos = { lat: coords.latitude, lon: coords.longitude };
        setUserPos(pos);
        setLocating(false);
        const nearest = spots
          .filter((s) => s.lat != null && !hunted.has(s.id))
          .map((s) => [s, distanceKm(pos, s)])
          .sort((a, b) => a[1] - b[1])[0];
        if (nearest) select(nearest[0].id);
      },
      () => {
        setLocating(false);
        setGeoError("Couldn't get your location. Check location permission.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = spots
      .filter((s) => !q || s.street.toLowerCase().includes(q) || s.suburb.toLowerCase().includes(q))
      .filter((s) => (filter === "all" ? true : filter === "now" ? displayStatus(s).on : filter === "done" ? hunted.has(s.id) : !hunted.has(s.id)))
      .map((s) => ({ ...s, km: userPos && s.lat != null ? distanceKm(userPos, s) : null }));
    if (userPos) list.sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9));
    return list;
  }, [query, filter, hunted, userPos]);

  const selected = selectedId ? spots.find((s) => s.id === selectedId) : null;
  const total = spots.length;
  const done = useMemo(() => spots.filter((s) => hunted.has(s.id)).length, [hunted]);

  // Swipe the handle up/down to resize the sheet.
  const onPointerDown = (e) => { dragY.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); };
  const onPointerUp = (e) => {
    if (dragY.current == null) return;
    const dy = e.clientY - dragY.current;
    dragY.current = null;
    const order = ["peek", "half", "full"];
    const i = order.indexOf(sheet);
    if (dy < -30) setSheet(order[Math.min(i + 1, 2)]);
    else if (dy > 30) setSheet(order[Math.max(i - 1, 0)]);
    else setSheet(order[(i + 1) % 3]);
  };

  const listVisible = sheet !== "peek";

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#0b0b10] text-white md:flex">
      <div className="absolute inset-0 md:static md:order-2 md:flex-1">
        <MapView spots={spots} hunted={hunted} selectedId={selectedId} userPos={userPos} onSelect={select} />
      </div>

      <section
        className={cn(
          "absolute inset-x-0 bottom-0 z-[1000] flex flex-col rounded-t-3xl border-t border-white/10 bg-[#14141c]/95 shadow-[0_-8px_30px_rgba(0,0,0,.5)] backdrop-blur-xl transition-[height] duration-200",
          "pb-[env(safe-area-inset-bottom)]",
          SHEET[sheet],
          "md:static md:order-1 md:!h-full md:w-[400px] md:rounded-none md:border-r md:border-t-0 md:shadow-none"
        )}
        aria-label="Light locations"
      >
        <div
          className="flex shrink-0 touch-none cursor-grab justify-center pb-1 pt-2.5 md:hidden"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          role="button"
          aria-label="Resize list"
        >
          <span className="h-1.5 w-10 rounded-full bg-white/25" />
        </div>

        <div className="shrink-0 px-4 pb-3 pt-1 md:pt-5">
          <div className="mb-2.5 flex items-baseline justify-between">
            <h1 className="text-lg font-semibold tracking-tight">🎄 Light Hunt <span className="text-red-400">2026</span></h1>
            <span className="text-xs text-white/60" aria-live="polite">{done}/{total} hunted</span>
          </div>
          <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-red-400 to-green-400 transition-all" style={{ width: `${(done / total) * 100}%` }} />
          </div>
          <div className="flex gap-2">
            <label className="relative flex-1">
              <span className="sr-only">Search streets or suburbs</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50" />
              <input
                type="search"
                inputMode="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => setSheet((s) => (s === "peek" ? "half" : s))}
                placeholder="Search street or suburb"
                className="h-11 w-full rounded-xl bg-white/10 pl-9 pr-9 text-base outline-none placeholder:text-white/40 focus:ring-2 focus:ring-red-400/60"
              />
              {query && (
                <button onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center text-white/60">
                  <X className="h-4 w-4" />
                </button>
              )}
            </label>
            <button
              onClick={locate}
              disabled={locating}
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-blue-500 px-3.5 text-sm font-medium active:scale-95 disabled:opacity-60"
            >
              <Crosshair className={cn("h-4 w-4", locating && "animate-spin")} />
              Near me
            </button>
          </div>
          {geoError && <p className="mt-2 text-xs text-amber-300" role="alert">{geoError}</p>}
        </div>

        {selected && (
          <div className="mx-4 mb-3 shrink-0 rounded-2xl border border-amber-300/30 bg-amber-300/10 p-3">
            <SpotPhoto spot={selected} />
            <div className="mb-2.5 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-medium">{selected.name || selected.street}</div>
                <div className="text-sm text-white/60">{selected.name ? `${selected.street}, ` : ""}{selected.suburb}</div>
                <SpotMeta spot={selected} />
              </div>
              <button onClick={() => setSelectedId(null)} aria-label="Close" className="-m-2 flex h-10 w-10 items-center justify-center text-white/60">
                <X className="h-4 w-4" />
              </button>
            </div>
            <a href={sourceUrl(selected)} target="_blank" rel="noopener noreferrer" className="mb-2.5 flex items-center gap-1 text-xs text-white/50 underline-offset-2 hover:underline">
              Photos &amp; more info on Brisbane Kids <ExternalLink className="h-3 w-3" />
            </a>
            <div className="flex gap-2">
              <a
                href={directionsUrl(selected)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-white text-sm font-semibold text-black active:scale-95"
              >
                <Navigation className="h-4 w-4" /> Navigate
              </a>
              <button
                onClick={() => toggleHunted(selected.id)}
                aria-pressed={hunted.has(selected.id)}
                className={cn(
                  "flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold active:scale-95",
                  hunted.has(selected.id) ? "bg-green-500 text-black" : "bg-white/15"
                )}
              >
                <Check className="h-4 w-4" /> {hunted.has(selected.id) ? "Hunted!" : "Mark hunted"}
              </button>
            </div>
          </div>
        )}

        <div className={cn("flex min-h-0 flex-1 flex-col", !listVisible && "max-md:hidden")}>
            <div className="flex shrink-0 gap-2 px-4 pb-2" role="group" aria-label="Filter">
              {FILTERS.map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setFilter(key)}
                  aria-pressed={filter === key}
                  className={cn("h-9 rounded-full px-4 text-sm", filter === key ? "bg-white text-black" : "bg-white/10 text-white/80")}
                >
                  {label}
                </button>
              ))}
            </div>

            <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4">
              {rows.length === 0 && <li className="px-3 py-8 text-center text-sm text-white/50">No matches.</li>}
              {rows.map((s, i) => {
                const isDone = hunted.has(s.id);
                const showSuburb = !userPos && (i === 0 || rows[i - 1].suburb !== s.suburb);
                return (
                  <li key={s.id}>
                    {showSuburb && <div className="sticky top-0 bg-[#14141c] px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wider text-white/40">{s.suburb}</div>}
                    <div className={cn("flex items-center rounded-xl", s.id === selectedId && "bg-amber-300/10")}>
                      <button onClick={() => select(s.id)} className="flex min-h-12 min-w-0 flex-1 flex-col justify-center px-3 py-1.5 text-left">
                        <span className={cn("truncate text-[15px]", isDone && "text-white/50 line-through")}>{s.name ? `${s.name} · ${s.street}` : s.street}</span>
                        <span className="truncate text-xs text-white/50">
                          {userPos ? `${s.suburb}${s.km != null ? ` · ${formatDistance(s.km)}` : ""} · ` : ""}
                          <span className={TONES[displayStatus(s).tone]}>{displayStatus(s).label}</span>
                          {s.times ? ` · ${s.times}` : ""}
                          {s.lat == null ? " · pin not found" : ""}
                        </span>
                      </button>
                      <button
                        onClick={() => toggleHunted(s.id)}
                        aria-label={isDone ? `Unmark ${s.street}` : `Mark ${s.street} hunted`}
                        aria-pressed={isDone}
                        className="flex h-12 w-12 shrink-0 items-center justify-center"
                      >
                        <span className={cn("flex h-7 w-7 items-center justify-center rounded-full border", isDone ? "border-green-400 bg-green-400 text-black" : "border-white/30")}>
                          {isDone && <Check className="h-4 w-4" />}
                        </span>
                      </button>
                    </div>
                  </li>
                );
              })}
              <li className="mt-4 px-3">
                <details className="rounded-2xl bg-white/5 p-3">
                  <summary className="cursor-pointer text-sm font-medium">Santa&apos;s Helpers 🎅</summary>
                  <div className="mt-3 flex snap-x snap-mandatory gap-2 overflow-x-auto">
                    {[img1, img2, img3].map((src, i) => (
                      <Image key={i} src={src} alt={`Santa's Helpers photo ${i + 1}`} loading="lazy" placeholder="blur" sizes="320px" className="h-40 w-auto shrink-0 snap-center rounded-xl object-cover" />
                    ))}
                  </div>
                </details>
              </li>
            </ul>
        </div>
        {!listVisible && (
          <button onClick={() => setSheet("half")} className="flex shrink-0 md:hidden items-center justify-center gap-1 pb-3 text-xs text-white/50">
            <ChevronUp className="h-4 w-4" /> Show all {total} streets
          </button>
        )}
      </section>
    </div>
  );
}
