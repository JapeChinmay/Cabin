/** A point on the map, in degrees. */
export type LatLng = { lat: number; lng: number };

/** A pin on a Cabin map, with an optional popup and link. */
export type MapPin = LatLng & { title?: string; subtitle?: string; href?: string };

/** One address match from /api/geocode. */
export type GeocodeResult = { name: string; lat: number; lng: number };
