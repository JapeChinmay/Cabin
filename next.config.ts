import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

/** Origin of the map tile server, so the Content Security Policy can allow its images. */
const tileOrigin = new URL(
  (process.env.NEXT_PUBLIC_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png").replace(/\{[a-z]\}/g, "a"),
).origin;

/**
 * Content Security Policy: only our own scripts, no plugins, no framing, and images only
 * from us, the map tiles and Google profile pictures. Inline scripts are still allowed
 * because Next.js streams data with them; a nonce-based policy would need every page to
 * be rendered per request. See node_modules/next/dist/docs/app/guides/content-security-policy.md
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${tileOrigin} https://*.googleusercontent.com`,
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  // OpenStreetMap's tile servers need to see which site is asking, so not "no-referrer".
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Location only for our own pages (the "Use my location" button); nothing else.
  { key: "Permissions-Policy", value: "geolocation=(self), camera=(), microphone=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // The floating dev badge sits on top of the phone tab bar; build errors still show as an overlay.
  devIndicators: false,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
