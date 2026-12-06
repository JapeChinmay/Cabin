/**
 * Small geo helpers, safe to use on the server and in the browser.
 *
 * Geohashes turn a 2-D position into a string where nearby places share a prefix.
 * That lets an ordinary B-tree index answer "who is near here?" with a few range
 * scans (`cell >= 'tek5' AND cell < 'tek5~'`) instead of reading every row.
 */

export type LatLng = { lat: number; lng: number };

const BASE32 = "0123456789bcdefghjkmnpqrstuvwxyz";

export function geohash({ lat, lng }: LatLng, precision = 7) {
  let latLo = -90, latHi = 90, lngLo = -180, lngHi = 180;
  let hash = "", bit = 0, ch = 0, even = true;
  while (hash.length < precision) {
    if (even) {
      const mid = (lngLo + lngHi) / 2;
      if (lng >= mid) { ch = (ch << 1) | 1; lngLo = mid; } else { ch <<= 1; lngHi = mid; }
    } else {
      const mid = (latLo + latHi) / 2;
      if (lat >= mid) { ch = (ch << 1) | 1; latLo = mid; } else { ch <<= 1; latHi = mid; }
    }
    even = !even;
    if (++bit === 5) { hash += BASE32[ch]; bit = 0; ch = 0; }
  }
  return hash;
}

/** The cell containing `p` and its 8 neighbours, at the given precision. */
export function geohashNeighbourhood(p: LatLng, precision: number) {
  const lngBits = Math.ceil((precision * 5) / 2);
  const latBits = Math.floor((precision * 5) / 2);
  const cellLat = 180 / 2 ** latBits;
  const cellLng = 360 / 2 ** lngBits;
  const cells = new Set<string>();
  for (const dLat of [-1, 0, 1]) {
    for (const dLng of [-1, 0, 1]) {
      const lat = Math.max(-90, Math.min(90, p.lat + dLat * cellLat));
      let lng = p.lng + dLng * cellLng;
      if (lng < -180) lng += 360;
      if (lng >= 180) lng -= 360;
      cells.add(geohash({ lat, lng }, precision));
    }
  }
  return [...cells];
}

/** Great-circle distance in kilometres. */
export function distanceKm(a: LatLng, b: LatLng) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Rounds to 2 decimal places: about 1.1 km north–south. Used to blur private locations. */
export const blur = ({ lat, lng }: LatLng): LatLng => ({ lat: Math.round(lat * 100) / 100, lng: Math.round(lng * 100) / 100 });

/** "about 3 km away". Never more precise than whole kilometres, and never below 2. */
export function describeDistance(km: number) {
  if (km < 2) return "less than 2 km away";
  return `about ${Math.round(km)} km away`;
}

export function parseLatLng(latRaw: unknown, lngRaw: unknown): LatLng | null {
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (latRaw === "" || lngRaw === "" || latRaw == null || lngRaw == null) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}
