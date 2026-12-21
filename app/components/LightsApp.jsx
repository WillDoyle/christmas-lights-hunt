"use client";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, Clock, Crosshair, ExternalLink, Navigation, Search, X } from "lucide-react";
import { directionsUrl, displayStatus, distanceKm, formatDistance, linkLabel, photoUrl, sourceUrl, spots, STAR_LABELS, tagChips } from "@/lib/spots";
import { cn } from "@/lib/utils";
import img1 from "@/public/merry-christmas-1.webp";
import img2 from "@/public/merry-christmas-2.webp";
import img3 from "@/public/merry-christmas-3.webp";

const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-[#0a0a0a]" />,
});

const STORAGE_KEY = "clh-2026-hunted";
const TONES = { on: "text-green-400", soon: "text-amber-300", off: "text-white/40", unknown: "text-white/40" };
const FILTERS = [
  ["now", "On now"],
  ["top", "3★ only"],
  ["two", "2★ & up"],
  ["all", "All"],
  ["todo", "To visit"],
  ["done", "Hunted"],
];

// Phone bottom sheet. It is always laid out at full height and slid up/down with a transform,
// so it can follow your finger and animate smoothly.
//   min    = handle + search row (map almost full screen)
//   peek   = + a one-line bar for the selected street
//   detail = + the selected street's photo, times and links (what you get when you tap a pin)
//   half / full = + the list
const HANDLE_H = 28; // drag handle
const CONTROLS_H = 60; // search row (including its bottom padding)
const BAR_H = 68; // one-line selected bar (including margins)

function SpotPhoto({ spot }) {
  const [state, setState] = useState("loading");
  const src = photoUrl(spot);
  useEffect(() => setState("loading"), [spot.id]);
  if (!src || state === "failed") return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={`${spot.name || spot.street}, ${spot.suburb}`}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onLoad={() => setState("loaded")}
      onError={() => setState("failed")}
      className={cn(
        "mb-2.5 h-32 w-full rounded-xl bg-white/5 object-cover transition-opacity duration-500 md:h-44",
        state === "loaded" ? "opacity-100" : "opacity-0"
      )}
    />
  );
}

function Rating({ spot }) {
  const chips = tagChips(spot);
  if (!spot.stars && chips.length === 0) return null;
  return (
    <div className="mt-2.5 border-t border-white/10 pt-2.5">
      {spot.stars > 0 && (
        <div className="mb-1.5 flex items-center gap-2 text-xs">
          <span className="tracking-widest text-white" aria-label={`${spot.stars} out of 3 stars`}>{"★".repeat(spot.stars)}<span className="text-white/20">{"★".repeat(3 - spot.stars)}</span></span>
          <span className="font-medium text-white">{STAR_LABELS[spot.stars]}</span>
        </div>
      )}
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <span key={c} className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-secondary-foreground">{c}</span>
          ))}
        </div>
      )}
      <p className="mt-2 text-[11px] leading-snug text-white/40">{spot.photoStars > 0 ? "Our own score based on the listing features and display photo." : "Our own score based on the listing features."}</p>
    </div>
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
  const [listSelection, setListSelection] = useState(false);
  const [userPos, setUserPos] = useState(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState("");
  const [sheet, setSheet] = useState("half");
  const [dragDy, setDragDy] = useState(null); // px the handle has moved while dragging (down = positive)
  const [vh, setVh] = useState(800);
  const [safe, setSafe] = useState(0);
  const [detailH, setDetailH] = useState(340);
  const [isDesktop, setIsDesktop] = useState(false);
  const dragRef = useRef(null);
  const scroller = useRef(null);
  const probe = useRef(null);
  const cardWrap = useRef(null);
  const filters = useRef(null);
  const expandedRow = useRef(null);
  const listAnchor = useRef(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const measure = () => {
      setIsDesktop(mq.matches);
      setVh(window.innerHeight);
      setSafe(parseFloat(getComputedStyle(probe.current).paddingBottom) || 0);
    };
    measure();
    mq.addEventListener("change", measure);
    window.addEventListener("resize", measure);
    return () => {
      mq.removeEventListener("change", measure);
      window.removeEventListener("resize", measure);
    };
  }, []);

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

  // Map pins and nearby locations open the map's details view.
  const select = useCallback((id) => {
    setSelectedId(id);
    setListSelection(false);
    setSheet("detail");
  }, []);

  const rememberListRow = (row, reveal) => {
    if (!row || !scroller.current) return;
    listAnchor.current = {
      row,
      offset: row.getBoundingClientRect().top - scroller.current.getBoundingClientRect().top,
      reveal,
    };
  };

  const clearSelection = () => {
    if (listSelection) {
      rememberListRow(expandedRow.current, false);
      expandedRow.current?.focus({ preventScroll: true });
    } else {
      setSheet((s) => (s === "detail" || s === "peek" ? "min" : s));
    }
    setSelectedId(null);
    setListSelection(false);
  };

  const selectListRow = (id, row) => {
    if (listSelection && selectedId === id) {
      clearSelection();
      return;
    }
    rememberListRow(row, true);
    setSelectedId(id);
    setListSelection(true);
    setSheet((s) => (s === "full" ? s : "half"));
  };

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
      .filter((s) => !q || s.street.toLowerCase().includes(q) || s.suburb.toLowerCase().includes(q) || s.name.toLowerCase().includes(q))
      .filter((s) => (filter === "all" ? true : filter === "now" ? displayStatus(s).on : filter === "top" ? s.stars === 3 : filter === "two" ? s.stars >= 2 : filter === "done" ? hunted.has(s.id) : !hunted.has(s.id)))
      .map((s) => ({ ...s, km: userPos && s.lat != null ? distanceKm(userPos, s) : null }));
    if (userPos) list.sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9));
    return list;
  }, [query, filter, hunted, userPos]);

  const selected = selectedId ? spots.find((s) => s.id === selectedId) : null;
  const total = spots.length;
  const done = useMemo(() => spots.filter((s) => hunted.has(s.id)).length, [hunted]);

  // --- Sheet geometry (phone) ---
  const H = Math.round(vh * 0.9);
  const visibleFor = {
    min: HANDLE_H + CONTROLS_H + safe,
    peek: HANDLE_H + CONTROLS_H + BAR_H + safe,
    detail: Math.min(detailH, Math.round(vh * 0.72)),
    half: Math.round(vh * 0.55),
    full: H,
  };
  const mapSelection = selected && !listSelection;
  const steps = mapSelection ? ["min", "peek", "detail", "half", "full"] : ["min", "half", "full"];
  const cur = steps.includes(sheet) ? sheet : "min";
  const visible = Math.min(H, Math.max(visibleFor.min, visibleFor[cur] - (dragDy ?? 0)));
  const sheetY = H - visible;

  // Size "detail" to the details card.
  useEffect(() => {
    const el = cardWrap.current;
    if (!el || listSelection) return;
    const ro = new ResizeObserver(() => setDetailH(HANDLE_H + CONTROLS_H + el.offsetHeight + 12 + safe));
    ro.observe(el);
    return () => ro.disconnect();
  }, [selectedId, listSelection, safe, isDesktop]);

  // Anchor the tapped row when a card opens or closes. Grow the phone sheet
  // if the expanded row would not fit in its current view.
  useLayoutEffect(() => {
    const anchor = listAnchor.current;
    const el = scroller.current;
    if (!anchor || !el) return;
    if (!anchor.row.isConnected) {
      listAnchor.current = null;
      return;
    }

    const filterHeight = filters.current?.offsetHeight ?? 0;
    const suburbHeading = anchor.row.parentElement.previousElementSibling;
    const topOffset = filterHeight + (suburbHeading?.offsetHeight ?? 0);
    let offset = Math.max(topOffset, anchor.offset);
    if (anchor.reveal && cardWrap.current) {
      const viewportHeight = el.clientHeight - parseFloat(getComputedStyle(el).paddingBottom);
      const expandedHeight = anchor.row.offsetHeight + cardWrap.current.offsetHeight;
      if (!isDesktop && cur !== "full" && expandedHeight > viewportHeight - topOffset) {
        setSheet("full");
        return;
      }
      offset = Math.max(topOffset, Math.min(offset, viewportHeight - expandedHeight));
    }

    // Compensate for a previous card being removed above this row before paint.
    const currentOffset = anchor.row.getBoundingClientRect().top - el.getBoundingClientRect().top;
    el.scrollTop += currentOffset - anchor.offset;
    const anchoredOffset = anchor.row.getBoundingClientRect().top - el.getBoundingClientRect().top;
    const adjustment = anchoredOffset - offset;
    if (Math.abs(adjustment) > 1) {
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollBy({ top: adjustment, behavior: reducedMotion ? "auto" : "smooth" });
    }
    listAnchor.current = null;
  }, [selectedId, listSelection, cur, isDesktop]);

  // Only map selections use the details card at the top of the drawer.
  useEffect(() => {
    if (!isDesktop && mapSelection && cur === "detail") scroller.current?.scrollTo({ top: 0 });
  }, [mapSelection, isDesktop, cur]);

  // --- Drag the handle: the sheet follows your finger, then snaps with momentum ---
  const onPointerDown = (e) => {
    dragRef.current = { y: e.clientY, t: performance.now(), dy: 0 };
    setDragDy(0);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    d.dy = e.clientY - d.y;
    setDragDy(d.dy);
  };
  const endDrag = (e, cancelled) => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    setDragDy(null);
    if (cancelled) return;
    const dt = Math.max(1, performance.now() - d.t);
    if (Math.abs(d.dy) < 8 && dt < 400) {
      // tap: collapse, or open
      setSheet(cur === "min" || cur === "peek" ? (mapSelection ? "detail" : "half") : "min");
      return;
    }
    const velocity = d.dy / dt; // px per ms, down = positive
    const projected = visibleFor[cur] - d.dy - velocity * 220;
    let best = steps[0];
    for (const s of steps) if (Math.abs(visibleFor[s] - projected) < Math.abs(visibleFor[best] - projected)) best = s;
    setSheet(best);
  };

  const card = selected && (
    <div key={selected.id} ref={cardWrap} className={cn("card-in mb-3 rounded-2xl border border-border bg-white/[0.04] p-3", listSelection ? "mx-2" : "mx-4")}>
      <SpotPhoto spot={selected} />
      <div className="mb-2.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-medium">{selected.name || selected.street}</div>
          <div className="text-sm text-white/60">{selected.name ? `${selected.street}, ` : ""}{selected.suburb}</div>
          <SpotMeta spot={selected} />
        </div>
        <button onClick={clearSelection} aria-label="Close" className="-m-2 flex h-10 w-10 shrink-0 items-center justify-center text-white/60 active:scale-90">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mb-3 -mt-0.5"><Rating spot={selected} /></div>
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
        {selected.link && (
          <a href={selected.link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 font-medium text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white">
            {linkLabel(selected.link)} <ExternalLink className="h-3 w-3" />
          </a>
        )}
        <a href={sourceUrl(selected)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-white/50 underline-offset-2 hover:underline">
          More on Brisbane Kids <ExternalLink className="h-3 w-3" />
        </a>
      </div>
      <div className="flex gap-2">
        <a
          href={directionsUrl(selected)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-white text-sm font-semibold text-black transition-transform active:scale-95"
        >
          <Navigation className="h-4 w-4" /> Navigate
        </a>
        <button
          onClick={() => toggleHunted(selected.id)}
          aria-pressed={hunted.has(selected.id)}
          className={cn(
            "flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-all active:scale-95",
            hunted.has(selected.id) ? "bg-green-500 text-black" : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
          )}
        >
          <Check className="h-4 w-4" /> {hunted.has(selected.id) ? "Hunted!" : "Mark hunted"}
        </button>
      </div>
    </div>
  );

  const showTitle = cur === "half" || cur === "full";
  const collapsed = cur === "min" || cur === "peek";

  return (
    <div className="relative h-dvh w-full overflow-clip bg-[#0a0a0a] text-white md:flex">
      <div ref={probe} aria-hidden className="pointer-events-none fixed left-0 top-0 h-0 w-0 pb-[env(safe-area-inset-bottom)]" />

      <div className="absolute inset-0 md:static md:order-2 md:flex-1">
        <MapView spots={spots} hunted={hunted} selectedId={selectedId} userPos={userPos} onSelect={select} bottomInset={isDesktop ? 0 : visibleFor.detail} />
      </div>

      <section
        style={{ "--sheet-h": `${H}px`, "--sheet-y": `${sheetY}px` }}
        className={cn(
          "absolute inset-x-0 bottom-0 z-[1000] flex h-[var(--sheet-h)] translate-y-[var(--sheet-y)] flex-col rounded-t-[28px] border-t border-white/10 bg-[#141414]/95 shadow-[0_-10px_40px_rgba(0,0,0,.55)] backdrop-blur-xl will-change-transform",
          "transition-transform duration-[380ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
          dragDy !== null && "!transition-none",
          "md:static md:order-1 md:!h-full md:w-[400px] md:translate-y-0 md:rounded-none md:border-r md:border-t-0 md:shadow-none"
        )}
        aria-label="Light locations"
      >
        <div
          className="flex shrink-0 touch-none cursor-grab select-none items-start justify-center pt-3 md:hidden"
          style={{ height: HANDLE_H }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => endDrag(e, false)}
          onPointerCancel={(e) => endDrag(e, true)}
          role="button"
          aria-label="Resize panel"
        >
          <span className="h-1.5 w-10 rounded-full bg-white/25" />
        </div>

        <div className={cn("shrink-0 px-4 pt-1 md:block md:pt-5", !showTitle && "max-md:hidden")}>
          <div className="mb-2.5 flex items-baseline justify-between">
            <h1 className="text-lg font-semibold tracking-tight">🎄 Light Hunt <span className="text-red-400">2026</span></h1>
            <div className="flex items-baseline gap-2">
              <Link href="/review" className="text-xs font-medium text-white/70 underline-offset-2 hover:underline" aria-label="Review location photos and ratings">Photos</Link>
              <span className="whitespace-nowrap text-xs text-white/60" aria-live="polite">{done}/{total} hunted</span>
            </div>
          </div>
          <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-red-400 to-green-400 transition-all duration-500" style={{ width: `${(done / total) * 100}%` }} />
          </div>
        </div>

        <div className="shrink-0 px-4 pb-3" style={isDesktop ? undefined : { height: CONTROLS_H }}>
          <div className="flex gap-2">
            <label className="relative flex-1">
              <span className="sr-only">Search streets or suburbs</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50" />
              <input
                type="search"
                inputMode="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => setSheet((s) => (s === "min" || s === "peek" || s === "detail" ? "half" : s))}
                placeholder="Search street or suburb"
                className="h-11 w-full rounded-xl bg-white/10 pl-9 pr-9 text-base outline-none transition-shadow placeholder:text-white/40 focus:ring-2 focus:ring-red-400/60"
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
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-blue-500 px-3.5 text-sm font-medium transition-transform active:scale-95 disabled:opacity-60"
            >
              <Crosshair className={cn("h-4 w-4", locating && "animate-spin")} />
              Near me
            </button>
          </div>
          {geoError && <p className="mt-2 text-xs text-amber-300" role="alert">{geoError}</p>}
        </div>

        {/* One-line bar for the selected street (phone, collapsed) */}
        {selected && cur === "peek" && (
          <div className="card-in mx-3 mb-3 flex shrink-0 items-center gap-1 rounded-2xl border border-border bg-white/[0.04] p-1.5 md:hidden">
            <button onClick={() => setSheet("detail")} className="min-w-0 flex-1 px-2 py-1 text-left" aria-label="Show details">
              <div className="truncate text-sm font-medium">{selected.name || selected.street}</div>
              <div className="truncate text-xs text-white/60">
                <span className={TONES[displayStatus(selected).tone]}>{displayStatus(selected).label}</span>
                {selected.times ? ` · ${selected.times}` : ""}
              </div>
            </button>
            <a
              href={directionsUrl(selected)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Navigate"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-black transition-transform active:scale-90"
            >
              <Navigation className="h-5 w-5" />
            </a>
            <button
              onClick={() => toggleHunted(selected.id)}
              aria-pressed={hunted.has(selected.id)}
              aria-label={hunted.has(selected.id) ? "Unmark hunted" : "Mark hunted"}
              className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-all active:scale-90", hunted.has(selected.id) ? "bg-green-500 text-black" : "bg-secondary text-secondary-foreground hover:bg-secondary/80")}
            >
              <Check className="h-5 w-5" />
            </button>
            <button onClick={clearSelection} aria-label="Close" className="flex h-11 w-9 shrink-0 items-center justify-center text-white/60">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {isDesktop && !listSelection && card}

        {/* Details + list. Off-screen parts of the sheet are padded so every row can scroll into view. */}
        <div
          ref={scroller}
          className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain md:!pb-0", collapsed && "max-md:invisible")}
          style={{ paddingBottom: isDesktop ? 0 : Math.max(0, H - visibleFor[cur]) + safe }}
        >
          {!isDesktop && !listSelection && card}

          <div ref={filters} className="sticky top-0 z-10 flex gap-2 overflow-x-auto bg-[#141414] px-4 pb-2 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filter">
            {FILTERS.map(([key, label]) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                aria-pressed={filter === key}
                className={cn("h-9 shrink-0 whitespace-nowrap rounded-full px-4 text-sm transition-colors duration-200", filter === key ? "bg-white text-black" : "bg-white/10 text-white/80")}
              >
                {label}
              </button>
            ))}
          </div>

          <ul className="px-2 pb-6">
            {rows.length === 0 && <li className="px-3 py-8 text-center text-sm text-white/50">No matches.</li>}
            {rows.map((s, i) => {
              const isDone = hunted.has(s.id);
              const isExpanded = listSelection && s.id === selectedId;
              const showSuburb = !userPos && (i === 0 || rows[i - 1].suburb !== s.suburb);
              return (
                <li key={s.id}>
                  {showSuburb && <div className="sticky top-12 bg-[#141414] px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wider text-white/40">{s.suburb}</div>}
                  <div className={cn("flex items-center rounded-xl transition-colors duration-200", s.id === selectedId && "bg-accent")}>
                    <button ref={isExpanded ? expandedRow : null} onClick={(e) => selectListRow(s.id, e.currentTarget)} aria-expanded={isExpanded} className="flex min-h-12 min-w-0 flex-1 flex-col justify-center rounded-xl px-3 py-1.5 text-left transition-colors active:bg-white/10">
                      <span className={cn("truncate text-[15px]", isDone && "text-white/50 line-through")}>{s.name ? `${s.name} · ${s.street}` : s.street}</span>
                      <span className="truncate text-xs text-white/50">
                        {userPos ? `${s.suburb}${s.km != null ? ` · ${formatDistance(s.km)}` : ""} · ` : ""}
                        {s.stars > 0 && <span className="text-white/80">{"★".repeat(s.stars)} · </span>}
                        <span className={TONES[displayStatus(s).tone]}>{displayStatus(s).label}</span>
                        {s.times ? ` · ${s.times}` : ""}
                        {s.lat == null ? " · pin not found" : ""}
                      </span>
                    </button>
                    <button
                      onClick={() => toggleHunted(s.id)}
                      aria-label={isDone ? `Unmark ${s.street}` : `Mark ${s.street} hunted`}
                      aria-pressed={isDone}
                      className="flex h-12 w-12 shrink-0 items-center justify-center active:scale-90"
                    >
                      <span className={cn("flex h-7 w-7 items-center justify-center rounded-full border transition-all duration-200", isDone ? "scale-105 border-green-400 bg-green-400 text-black" : "border-white/30")}>
                        {isDone && <Check className="h-4 w-4" />}
                      </span>
                    </button>
                  </div>
                  {isExpanded && card}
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
      </section>
    </div>
  );
}
