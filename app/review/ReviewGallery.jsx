"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { photoUrl, sourceUrl, spots, tagChips } from "@/lib/spots";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 24;
const PHOTO_LABELS = ["Limited view", "Modest display", "Elaborate display", "Standout display"];
const photoNumber = new Map(spots.filter((spot) => spot.img).map((spot, index) => [spot.id, index + 1]));
const FILTERS = [
  ["photos", "With photos", spots.filter((spot) => spot.img).length],
  ["changed", "Upgraded", spots.filter((spot) => spot.stars > spot.descriptionStars).length],
  ["all", "All locations", spots.length],
  ["no-photo", "No photo", spots.filter((spot) => !spot.img).length],
];

function Stars({ value }) {
  return <span aria-label={`${value} out of 3 stars`} className="whitespace-nowrap text-sm tracking-wide text-amber-300">{"★".repeat(value)}<span className="text-white/20">{"★".repeat(3 - value)}</span></span>;
}

function ReviewCard({ spot }) {
  const [failed, setFailed] = useState(false);
  const upgraded = spot.stars > spot.descriptionStars;
  const tags = tagChips(spot);

  return (
    <article className="overflow-hidden rounded-xl border border-white/10 bg-[#191919]">
      {spot.img && !failed ? (
        <a href={photoUrl(spot)} target="_blank" rel="noopener noreferrer" className="relative block aspect-[4/3] overflow-hidden bg-black" aria-label={`Open full photo of ${spot.street}, ${spot.suburb}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoUrl(spot)} alt={`${spot.street}, ${spot.suburb}`} referrerPolicy="no-referrer" decoding="async" className="h-full w-full object-contain" onError={() => setFailed(true)} />
          <span className="absolute left-2 top-2 rounded bg-black/80 px-1.5 py-0.5 text-xs tabular-nums text-white">{photoNumber.get(spot.id)}</span>
        </a>
      ) : (
        <div className="flex aspect-[4/3] items-center justify-center bg-black/30 text-sm text-white/40">
          {spot.img ? <button onClick={() => setFailed(false)} className="px-3 text-center underline underline-offset-2">Photo {photoNumber.get(spot.id)} unavailable. Retry</button> : "No listing photo"}
        </div>
      )}
      <div className="p-3">
        <a href={sourceUrl(spot)} target="_blank" rel="noopener noreferrer" className="block truncate text-sm font-semibold hover:underline" title={`${spot.street}, ${spot.suburb}`}>{spot.street}</a>
        <p className="truncate text-xs text-white/60" title={spot.name || spot.suburb}>{spot.suburb}{spot.name && ` · ${spot.name}`}</p>
        <div className="mt-2 flex items-center gap-2">
          <Stars value={spot.descriptionStars} />
          <span className="text-xs text-white/35">→</span>
          <Stars value={spot.stars} />
          {upgraded && <span className="ml-auto text-[11px] font-semibold text-green-400">+{spot.stars - spot.descriptionStars}</span>}
        </div>
        <p className="mt-1 text-xs text-white/60">{spot.photoStars === null ? (spot.img ? "Awaiting photo review" : "Description only") : `Photo · ${PHOTO_LABELS[spot.photoStars]}`}</p>
        {tags.length > 0 && <p className="mt-1 line-clamp-2 min-h-8 text-[11px] leading-4 text-white/45" title={tags.join(", ")}>{tags.join(" · ")}</p>}
      </div>
    </article>
  );
}

export default function ReviewGallery() {
  const [filter, setFilter] = useState("photos");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const search = query.trim().toLowerCase();
  const rows = spots.filter((spot) => {
    const matches = !search || `${spot.street} ${spot.suburb} ${spot.name}`.toLowerCase().includes(search);
    return matches && (filter === "all" || (filter === "photos" && spot.img) || (filter === "no-photo" && !spot.img) || (filter === "changed" && spot.stars > spot.descriptionStars));
  });
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const visible = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const reviewed = spots.filter((spot) => spot.photoStars !== null).length;

  const changePage = (nextPage) => {
    setPage(nextPage);
    window.scrollTo({ top: 0 });
  };

  const pager = (
    <div className="flex items-center gap-2 text-sm tabular-nums">
      <button onClick={() => changePage(page - 1)} disabled={page === 0} aria-label="Previous page" className="rounded-lg border border-white/10 p-2 disabled:opacity-25"><ChevronLeft className="h-4 w-4" /></button>
      <span>{page + 1} / {pageCount}</span>
      <button onClick={() => changePage(page + 1)} disabled={page >= pageCount - 1} aria-label="Next page" className="rounded-lg border border-white/10 p-2 disabled:opacity-25"><ChevronRight className="h-4 w-4" /></button>
    </div>
  );

  return (
    <main className="min-h-dvh bg-[#101010] text-white">
      <div className="mx-auto max-w-[1800px] px-4 py-5 sm:px-6">
        <header className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <Link href="/" className="mb-2 inline-flex items-center gap-1.5 text-xs text-white/60 hover:text-white"><ArrowLeft className="h-3.5 w-3.5" /> Light Hunt map</Link>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Christmas lights photo review</h1>
            <p className="mt-1 text-sm text-white/60">Description rating → combined rating · {reviewed} of {photoNumber.size} photos assessed</p>
          </div>
          <label className="relative block w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
            <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} placeholder="Search address or suburb" aria-label="Search address or suburb" className="h-10 w-full rounded-lg border border-white/10 bg-white/5 pl-9 pr-3 text-sm outline-none focus:border-white/50" />
          </label>
        </header>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-y border-white/10 py-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter photos">
            {FILTERS.map(([key, label, count]) => <button key={key} onClick={() => { setFilter(key); setPage(0); }} aria-pressed={filter === key} className={cn("rounded-lg px-3 py-1.5 text-xs font-medium", filter === key ? "bg-white text-black" : "bg-white/5 text-white/70 hover:bg-white/10")}>{label} <span className="opacity-60">{count}</span></button>)}
          </div>
          {pager}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {visible.map((spot) => <ReviewCard key={spot.id} spot={spot} />)}
        </div>
        {visible.length === 0 && <p className="py-20 text-center text-white/50">No matching locations.</p>}
        <div className="mt-4 flex items-center justify-between text-xs text-white/50">
          <span>{rows.length ? page * PAGE_SIZE + 1 : 0}–{Math.min((page + 1) * PAGE_SIZE, rows.length)} of {rows.length} locations</span>
          {pager}
        </div>
        <footer className="mt-5 border-t border-white/10 py-4 text-xs leading-relaxed text-white/50">
          <p>Photos and listing features from <a href="https://brisbanekids.com.au/christmas-lights-brisbane/" target="_blank" rel="noopener noreferrer" className="text-white/80 underline">Brisbane Kids</a>. The combined rating uses the higher of the description and photo scores. A single photo may show only part of a display, so limited views keep the description score.</p>
          <p className="mt-2">★ Modest display · ★★ Elaborate house or garden · ★★★ Standout coverage, detail or visual impact</p>
        </footer>
      </div>
    </main>
  );
}
