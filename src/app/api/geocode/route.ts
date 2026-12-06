import { NextResponse } from "next/server";
import { db, getCurrentOwner } from "@/lib/data";
import { rateLimit } from "@/lib/rate-limit";

/**
 * Address search, proxied to OpenStreetMap's Nominatim so that:
 * - browsers never talk to a third party directly (the CSP only allows our own origin),
 * - we can follow Nominatim's usage policy: an identifying User-Agent, at most one
 *   request per second, and caching (results are kept for 30 days).
 * Policy: https://operations.osmfoundation.org/policies/nominatim/
 *
 * Set NOMINATIM_URL to use your own Nominatim server or a commercial one.
 */
const NOMINATIM = process.env.NOMINATIM_URL ?? "https://nominatim.openstreetmap.org";
const USER_AGENT = "Cabin/0.1 (open-source cat meetups; +https://github.com/JapeChinmay/Cabin)";

export type GeocodeResult = { name: string; lat: number; lng: number };

const globalForGeo = globalThis as unknown as { cabinNominatimNext?: number };

/** Waits so requests to Nominatim from this server are at least a second apart. */
async function takeTurn() {
  const now = Date.now();
  const at = Math.max(now, globalForGeo.cabinNominatimNext ?? 0);
  globalForGeo.cabinNominatimNext = at + 1100;
  if (at > now) await new Promise((r) => setTimeout(r, at - now));
}

export async function GET(request: Request) {
  const owner = await getCurrentOwner();
  if (!owner) return NextResponse.json({ error: "Sign in to search places." }, { status: 401 });

  const q = new URL(request.url).searchParams.get("q")?.trim().replace(/\s+/g, " ").slice(0, 120) ?? "";
  if (q.length < 3) return NextResponse.json({ results: [] });

  const key = q.toLowerCase();
  const cached = db().prepare("SELECT results FROM geocode_cache WHERE query = ?").get(key) as { results: string } | undefined;
  if (cached) return NextResponse.json({ results: JSON.parse(cached.results) });

  if (!rateLimit(`geocode:owner:${owner.id}`, 30, 60 * 60)) {
    return NextResponse.json({ error: "Lots of searching! Try dropping the pin on the map instead." }, { status: 429 });
  }

  await takeTurn();
  const url = new URL("/search", NOMINATIM);
  url.search = new URLSearchParams({ q, format: "jsonv2", limit: "5", addressdetails: "0" }).toString();
  let results: GeocodeResult[];
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, "Accept-Language": request.headers.get("accept-language") ?? "en" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Nominatim responded ${res.status}`);
    const data = (await res.json()) as { display_name?: unknown; lat?: unknown; lon?: unknown }[];
    // Treat the response as untrusted: keep only well-formed fields.
    results = data
      .map((r) => ({ name: String(r.display_name ?? "").slice(0, 200), lat: Number(r.lat), lng: Number(r.lon) }))
      .filter((r) => r.name && Number.isFinite(r.lat) && Number.isFinite(r.lng));
  } catch (e) {
    console.error("Geocoding failed:", e);
    return NextResponse.json({ error: "Place search isn't working right now. Drop the pin on the map instead." }, { status: 502 });
  }

  db()
    .prepare("INSERT OR REPLACE INTO geocode_cache (query, results) VALUES (?, ?)")
    .run(key, JSON.stringify(results));
  return NextResponse.json({ results });
}
