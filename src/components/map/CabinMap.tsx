"use client";

import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { useEffect, useRef, useState } from "react";
import type { LatLng } from "@/lib/geo";

/**
 * OpenStreetMap tiles by default. They're free for light use under the OSMF tile policy
 * (https://operations.osmfoundation.org/policies/tiles/). For a busy deployment, point
 * NEXT_PUBLIC_MAP_TILE_URL at another provider or your own tile server.
 */
const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export type MapPin = LatLng & { title?: string; subtitle?: string; href?: string };

type Props = {
  /** Accessible name for the map. */
  label: string;
  pins?: MapPin[];
  /** An approximate area, drawn as a circle instead of a pin. */
  area?: LatLng & { radiusM: number };
  /** Shown when there's nothing to fit the view to. */
  center?: LatLng;
  zoom?: number;
  /** Makes the map a picker: clicking it calls this. */
  onPick?: (p: LatLng) => void;
  /** The view refits to the pins only when this changes (so picking doesn't keep zooming). */
  fitKey?: string | number;
  className?: string;
};

/** Builds popup content with textContent, never HTML, so titles can't inject markup. */
function popupContent(p: MapPin) {
  const box = document.createElement("div");
  const title = document.createElement(p.href ? "a" : "strong");
  title.textContent = p.title ?? "";
  if (p.href && title instanceof HTMLAnchorElement) {
    title.href = p.href;
    title.className = "cabin-popup-title";
  }
  box.append(title);
  if (p.subtitle) {
    const sub = document.createElement("div");
    sub.className = "cabin-popup-sub";
    sub.textContent = p.subtitle;
    box.append(sub);
  }
  return box;
}

export function CabinMap({ label, pins, area, center, zoom, onPick, fitKey, className = "h-72" }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<{ L: typeof Leaflet; map: Leaflet.Map; layer: Leaflet.LayerGroup } | null>(null);
  const [ready, setReady] = useState(false);
  const onPickRef = useRef(onPick);
  const lastFit = useRef<string | number | undefined>(undefined);

  useEffect(() => {
    onPickRef.current = onPick;
  });

  // Leaflet touches `window` when it loads, so load it only in the browser.
  useEffect(() => {
    let cancelled = false;
    let map: Leaflet.Map | undefined;
    import("leaflet").then((mod) => {
      const L = (mod as unknown as { default?: typeof Leaflet }).default ?? (mod as typeof Leaflet);
      if (cancelled || !el.current) return;
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      map = L.map(el.current, {
        scrollWheelZoom: false, // don't hijack page scrolling
        zoomAnimation: !calm,
        fadeAnimation: !calm,
        markerZoomAnimation: !calm,
      });
      L.tileLayer(TILE_URL, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(map);
      map.on("click", (e: Leaflet.LeafletMouseEvent) => onPickRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
      mapRef.current = { L, map, layer: L.layerGroup().addTo(map) };
      setReady(true);
    });
    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    const { L, map, layer } = m;
    layer.clearLayers();

    const icon = L.divIcon({
      className: "cabin-pin",
      html: "<span>🐾</span>",
      iconSize: [36, 36],
      iconAnchor: [18, 34],
      popupAnchor: [0, -30],
    });
    const points: Leaflet.LatLngTuple[] = [];
    for (const p of pins ?? []) {
      const marker = L.marker([p.lat, p.lng], { icon, title: p.title ?? "", alt: p.title ?? "Location", keyboard: true });
      if (p.title) marker.bindPopup(popupContent(p));
      marker.addTo(layer);
      points.push([p.lat, p.lng]);
    }
    if (area) {
      L.circle([area.lat, area.lng], { radius: area.radiusM, color: "#ff6f4f", weight: 2, fillOpacity: 0.15 }).addTo(layer);
      points.push([area.lat, area.lng]);
    }

    const key = fitKey ?? JSON.stringify(points);
    if (lastFit.current === key) return;
    lastFit.current = key;
    if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15 });
    else if (points.length === 1) map.setView(points[0], zoom ?? (area ? 13 : 15));
    else map.setView(center ? [center.lat, center.lng] : [20, 0], zoom ?? (center ? 12 : 2));
  }, [ready, pins, area, center, zoom, fitKey]);

  return (
    <div
      ref={el}
      role="region"
      aria-label={label}
      className={`isolate overflow-hidden rounded-3xl border border-line bg-primary-soft/40 ${onPick ? "cursor-crosshair" : ""} ${className}`}
    />
  );
}
