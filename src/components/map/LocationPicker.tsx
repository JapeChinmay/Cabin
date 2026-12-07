"use client";

import { useState } from "react";
import type { LatLng } from "@/lib/geo";
import { CabinMap } from "./CabinMap";

type Result = { name: string; lat: number; lng: number };

/**
 * Pick a place: search an address, use the device's location, or click the map.
 * Submits as hidden `lat` and `lng` inputs inside the surrounding form.
 * With `approximate`, the choice is drawn as a ~1 km circle, because that's all we keep.
 */
export function LocationPicker({
  initial,
  center,
  approximate = false,
  label = "Location",
}: {
  initial?: LatLng | null;
  /** Where to look when nothing is picked yet. Never submitted unless the user picks it. */
  center?: LatLng | null;
  approximate?: boolean;
  label?: string;
}) {
  const [point, setPoint] = useState<LatLng | null>(initial ?? null);
  const [fitKey, setFitKey] = useState(0);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const choose = (p: LatLng, refit: boolean) => {
    setPoint(p);
    if (refit) setFitKey((k) => k + 1);
  };

  async function search() {
    if (query.trim().length < 3) return setStatus("Type at least 3 letters.");
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(query.trim())}`);
      const data = (await res.json()) as { results?: Result[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Search failed.");
      const found = data.results ?? [];
      if (!found.length) {
        setResults([]);
        setStatus("No places found. Try a nearby landmark, or tap the map.");
        return;
      }
      // Jump straight to the best match; the others stay listed in case it's the wrong one.
      const [best, ...others] = found;
      choose({ lat: best.lat, lng: best.lng }, true);
      setResults(others);
      setStatus(`📍 ${best.name}${others.length ? ". Not the right spot? Pick another from the list, or tap the map." : ""}`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Search failed.");
    } finally {
      setBusy(false);
    }
  }

  function locateMe() {
    if (!navigator.geolocation) return setStatus("Your browser can't share its location. Tap the map instead.");
    setStatus("Finding you…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        choose({ lat: pos.coords.latitude, lng: pos.coords.longitude }, true);
        setStatus(null);
      },
      () => setStatus("Couldn't get your location. Search or tap the map instead."),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 5 * 60 * 1000 },
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="place-search">Search for a place</label>
        <input
          id="place-search"
          className="input min-w-0 flex-1"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            // Enter searches instead of submitting the surrounding form.
            if (e.key === "Enter") {
              e.preventDefault();
              void search();
            }
          }}
          placeholder="Search an address or landmark"
          maxLength={120}
          autoComplete="off"
        />
        <button type="button" className="btn-ghost" onClick={search} disabled={busy}>
          {busy ? "Sniffing around…" : "Search"}
        </button>
        <button type="button" className="btn-ghost" onClick={locateMe}>
          📍 Use my location
        </button>
      </div>

      {results.length > 0 && (
        <ul className="card max-h-48 space-y-1 overflow-auto p-2 text-sm">
          {results.map((r) => (
            <li key={`${r.lat},${r.lng}`}>
              <button
                type="button"
                className="w-full rounded-xl px-3 py-2 text-left transition hover:bg-primary-soft"
                onClick={() => {
                  choose({ lat: r.lat, lng: r.lng }, true);
                  setResults([]);
                  setStatus(`📍 ${r.name}`);
                }}
              >
                {r.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {status && <p className="text-xs text-muted" role="status">{status}</p>}

      <CabinMap
        label={`${label} map. Click to choose a spot.`}
        pins={point && !approximate ? [point] : undefined}
        area={point && approximate ? { ...point, radiusM: 1000 } : undefined}
        center={center ?? undefined}
        onPick={(p) => choose(p, false)}
        fitKey={fitKey}
        className="h-64"
      />
      <p className="text-xs text-muted">
        {point
          ? approximate
            ? "Got it. We only keep this rough area (about 1 km), never your exact spot."
            : "Pin dropped! Drag the map and tap again to adjust."
          : "Tap the map to drop a pin."}
      </p>
      <input type="hidden" name="lat" value={point ? point.lat.toFixed(6) : ""} />
      <input type="hidden" name="lng" value={point ? point.lng.toFixed(6) : ""} />
    </div>
  );
}
