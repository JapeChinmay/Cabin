"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { FOOT, FRAMES, PALETTES, SPRITE_H, SPRITE_W, type FrameName, type PaletteName } from "./sprites";

/*
 * Little pixel cats that live on the page. They perch on headings, resting their paws on
 * the tops of the letters, and walk along them, crouch and leap to another heading, sit,
 * lie down, groom, doze (breathing slowly), wake with a stretch, blink and flick their tails.
 * - The cat stays on the heading it's sitting on when the page reflows; if the heading goes
 *   away (another page, a resize), it jumps to a new one.
 * - Only the cats themselves take clicks; the layer around them ignores the pointer.
 * - Click a cat for a tiny game: pet, feed, play (it pounces at your cursor) or nap.
 * - Happiness and fullness are saved in localStorage. Cats can be hidden.
 * - With "reduce motion" on, cats sit still and move without animation.
 */

const SCALE = 3;
const W = SPRITE_W * SCALE;
const H = SPRITE_H * SCALE;
/** The part of the sprite that rests on the surface: back paws to front paws. */
const FOOT_L = FOOT.from * SCALE;
const FOOT_R = (FOOT.to + 1) * SCALE;
const FOOT_W = FOOT_R - FOOT_L;
const STORE_KEY = "cabin-pixel-cats";
const HEADER_H = 80;
const PERCHES = "main h1, main h2, main h3, main .card";
const MAX_LEAP = 650;

type Mode =
  | "rest" | "walk" | "crouch" | "jump" | "land" | "groom" | "sleep" | "stretch"
  | "eat" | "purr" | "play" | "menu";
/** One letter (or a card's top edge) the cat can stand on, relative to its element's box. */
type Seg = { l: number; r: number; top: number };
type Spot = { el: Element | null; segs: Seg[]; rx: number; x: number; y: number };
type Leap = { x0: number; y0: number; x1: number; y1: number; t0: number; dur: number; h: number };
type Sim = {
  /** What the cat is standing on, and where along it. Without an element, rx is the page x. */
  el: Element | null;
  segs: Seg[];
  rx: number;
  x: number;
  y: number;
  facing: 1 | -1;
  /** Out of sight until there's somewhere free to sit: no perch yet, or its perch went away. */
  away: boolean;
  mode: Mode;
  until: number;
  pose: "sit" | "loaf";
  walkTo: number | null;
  dest: Spot | null;
  leap: Leap | null;
  walked: number;
  movedAt: number;
  playUntil: number;
  pounceAt: number;
  /** Height of a playful pounce, in place of a leap to somewhere else. */
  hop: number;
  blinkAt: number;
  blinkUntil: number;
  tailAt: number;
  tailUntil: number;
};
type Stats = { happiness: number; fullness: number; at: number };
type Store = { hidden: boolean; stats: Record<string, Stats> };
type Particle = { id: number; cat: string; emoji: string; dx: number };

const CATS: { key: string; name: string; palette: PaletteName }[] = [
  { key: "pixel", name: "Pixel", palette: "ginger" },
  { key: "smudge", name: "Smudge", palette: "smoke" },
];

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const within = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

function loadStore(): Store {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw) as Store;
  } catch {}
  return { hidden: false, stats: {} };
}

/** Fullness drops by 1 every 2 minutes since it was last saved. */
function currentStats(s: Stats | undefined): Stats {
  const now = Date.now();
  if (!s) return { happiness: 60, fullness: 70, at: now };
  const decay = Math.floor((now - s.at) / 120_000);
  return { happiness: clamp(s.happiness - decay / 2), fullness: clamp(s.fullness - decay), at: now };
}

// ---------- surfaces ----------

let measureCtx: CanvasRenderingContext2D | null = null;
const surfaces = new WeakMap<Element, { width: number; segs: Seg[] }>();

/**
 * The letters on the first line of a heading, each with the top of its ink (not its line
 * box), so a cat stands on the letters themselves: on the capitals and ascenders where
 * they're tallest. A card is one flat surface along its top edge, inside the rounded corners.
 */
function surfaceOf(el: Element): Seg[] {
  const box = el.getBoundingClientRect();
  const cached = surfaces.get(el);
  if (cached && cached.width === box.width) return cached.segs;
  let segs: Seg[] = [];
  if (el.classList.contains("card")) {
    segs = box.width > FOOT_W + 32 ? [{ l: 16, r: box.width - 16, top: 0 }] : [];
  } else {
    measureCtx ??= document.createElement("canvas").getContext("2d");
    const range = document.createRange();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let lineTop: number | null = null;
    outer: for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
      const parent = n.parentElement;
      if (!parent || !measureCtx) continue;
      const cs = getComputedStyle(parent);
      if (cs.visibility === "hidden") continue;
      measureCtx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const ascent = measureCtx.measureText("Hg").fontBoundingBoxAscent;
      const text = n.data;
      for (let i = 0; i < text.length && segs.length < 120; i++) {
        const code = text.codePointAt(i)!;
        const len = code > 0xffff ? 2 : 1;
        const ch = text.slice(i, i + len);
        if (len === 2) i++;
        if (!ch.trim()) continue;
        range.setStart(n, i + 1 - len);
        range.setEnd(n, i + 1);
        const r = range.getBoundingClientRect();
        if (!r.width) continue;
        lineTop ??= r.top;
        if (r.top > lineTop + r.height / 2) break outer; // second line
        const ink = r.top + ascent - measureCtx.measureText(ch).actualBoundingBoxAscent;
        segs.push({ l: r.left - box.left, r: r.right - box.left, top: ink - box.top });
      }
    }
  }
  surfaces.set(el, { width: box.width, segs });
  return segs;
}

/** Page y of the surface under a cat standing at rx, or null if there's nothing under its paws. */
function groundAt(el: Element, segs: Seg[], rx: number): number | null {
  if (!el.isConnected) return null;
  const box = el.getBoundingClientRect();
  if (!box.width) return null;
  let top = Infinity;
  for (const s of segs) if (s.r > rx + FOOT_L + 4 && s.l < rx + FOOT_R - 4) top = Math.min(top, s.top);
  return top === Infinity ? null : top + box.top + window.scrollY;
}

/** How far the cat can walk along a surface before its paws run out of letters. */
function extentOf(segs: Seg[]): [number, number] {
  const l = Math.min(...segs.map((s) => s.l)) - FOOT_L - FOOT_W * 0.15;
  const r = Math.max(...segs.map((s) => s.r)) - FOOT_R + FOOT_W * 0.15;
  return l <= r ? [l, r] : [(l + r) / 2, (l + r) / 2];
}

const originX = (el: Element | null) => (el ? el.getBoundingClientRect().left + window.scrollX : 0);

/** Every visible line of text, link, input and image in the page, in viewport coordinates. */
function busyBoxes(vh: number): { r: DOMRect; el: Element }[] {
  const boxes: { r: DOMRect; el: Element }[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const parent = n.parentElement;
    if (!n.textContent?.trim() || !parent || parent.closest("[data-cat-ui]")) continue;
    range.selectNodeContents(n);
    for (const r of Array.from(range.getClientRects())) if (r.bottom > 0 && r.top < vh) boxes.push({ r, el: parent });
  }
  // Filled boxes (cards, chips, callouts) are solid too: a cat needs headroom, not a gap.
  const solid = "img, svg, input, textarea, select, button, .leaflet-container, main .card, main [class*='bg-']";
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(solid))) {
    if (el.closest("[data-cat-ui]")) continue;
    const r = el.getBoundingClientRect();
    if (r.width && r.bottom > 0 && r.top < vh) boxes.push({ r, el });
  }
  return boxes;
}

type Box = { left: number; top: number; right: number; bottom: number };
const overlaps = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
/** The cat, give or take the tail tip, which way ever it faces. */
const bodyBox = (x: number, y: number): Box => ({ left: x + 2 * SCALE, top: y, right: x + W - 2 * SCALE, bottom: y + H - 2 });

/**
 * Somewhere to sit: on the letters of a heading, or on top of a card, with room above it
 * so the cat covers no text, button or picture, and away from the other cat. Nearby
 * places are likelier, the way a cat hops to the next shelf rather than across the room.
 */
function pickSpot(from: { x: number; y: number } | null, others: Box[]): Spot | null {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const bottom = vh - (vw < 768 ? 80 : 8);
  const sx = window.scrollX;
  const sy = window.scrollY;
  const busy = busyBoxes(vh);
  const spots: (Spot & { weight: number })[] = [];

  for (const el of Array.from(document.querySelectorAll(PERCHES))) {
    if (el.closest("[data-cat-ui], dialog")) continue;
    const box = el.getBoundingClientRect();
    if (!box.width || box.top < HEADER_H + H || box.top > bottom) continue;
    const segs = surfaceOf(el);
    if (!segs.length) continue;
    const [a, b] = extentOf(segs);
    const card = el.classList.contains("card");
    for (let i = 0; i < 4; i++) {
      const rx = rand(a, b);
      const ground = groundAt(el, segs, rx);
      if (ground === null) continue;
      const x = box.left + rx;
      const y = ground - sy - H;
      // The paws need letters under both ends, not a gap between words.
      const under = segs.filter((s) => s.r > rx + FOOT_L && s.l < rx + FOOT_R);
      const covered = Math.min(rx + FOOT_R, Math.max(...under.map((s) => s.r))) - Math.max(rx + FOOT_L, Math.min(...under.map((s) => s.l)));
      if (covered < FOOT_W * 0.6) continue;
      const body = bodyBox(x, y);
      if (body.top < HEADER_H || body.bottom > bottom || body.left < 4 || body.right > vw - 4) continue;
      if (busy.some((o) => !el.contains(o.el) && !o.el.contains(el) && overlaps(body, o.r))) continue;
      if (others.some((o) => overlaps({ ...body, left: body.left - 24, right: body.right + 24 }, o))) continue;
      const dist = from ? Math.hypot(x + sx - from.x, y + sy - from.y) : 0;
      if (dist > MAX_LEAP && from) continue;
      const weight = (card ? 1 : el.tagName === "H3" ? 2 : 3) / (1 + dist / 250);
      spots.push({ el, segs, rx, x: x + sx, y: y + sy, weight });
    }
  }
  if (!spots.length) return null;
  let roll = Math.random() * spots.reduce((t, s) => t + s.weight, 0);
  for (const s of spots) if ((roll -= s.weight) <= 0) return s;
  return spots[spots.length - 1];
}

/**
 * The surface gives under a cat's weight: it dips, squashes a little and tilts toward the
 * side the cat landed on, then springs back with a damped wobble. `impact` (0 to about 1.5)
 * is how hard it came down: speed times weight. Text is springy; a card is stiffer.
 * Composited on top of whatever transform the element already has (hover lifts and so on).
 */
function thud(el: Element, catCenterX: number, impact: number) {
  if (!(el instanceof HTMLElement) || impact < 0.05 || typeof el.animate !== "function") return;
  const box = el.getBoundingClientRect();
  const side = within((catCenterX - window.scrollX - (box.left + box.width / 2)) / (box.width / 2 || 1), -1, 1);
  const card = el.classList.contains("card");
  const dip = card ? 1 + 3 * impact : 2 + 5 * impact;
  const squash = (card ? 0.012 : 0.05) * impact;
  const tilt = (card ? 0.5 : 1.6) * impact * side;
  const at = (k: number) => ({
    transform: `translateY(${(dip * k).toFixed(2)}px) scaleY(${(1 - squash * k).toFixed(4)}) skewY(${(tilt * k).toFixed(2)}deg)`,
  });
  el.style.transformOrigin ||= "50% 100%"; // gives from the base, like a shelf under load
  el.animate(
    [
      { offset: 0, ...at(0) },
      { offset: 0.16, ...at(1) },
      { offset: 0.42, ...at(-0.35) },
      { offset: 0.68, ...at(0.12) },
      { offset: 0.86, ...at(-0.04) },
      { offset: 1, ...at(0) },
    ],
    { duration: card ? 480 : 560, easing: "ease-out", composite: "add" },
  );
}

const offscreen = (x: number, y: number) =>
  y + H < window.scrollY || y > window.scrollY + window.innerHeight || x + W < 0 || x > document.documentElement.clientWidth;

function newSim(spot: Spot | null, fallback: { x: number; y: number }, now: number): Sim {
  return {
    el: spot?.el ?? null,
    segs: spot?.segs ?? [],
    rx: spot ? spot.rx : fallback.x,
    x: spot?.x ?? fallback.x,
    y: spot?.y ?? fallback.y,
    facing: Math.random() < 0.5 ? 1 : -1,
    away: !spot,
    mode: "rest",
    until: now + rand(1500, 5000),
    pose: Math.random() < 0.5 ? "sit" : "loaf",
    walkTo: null,
    dest: null,
    leap: null,
    walked: 0,
    movedAt: 0,
    playUntil: 0,
    pounceAt: 0,
    hop: 0,
    blinkAt: now + rand(1000, 4000),
    blinkUntil: 0,
    tailAt: now + rand(1000, 4000),
    tailUntil: 0,
  };
}

const Sprite = memo(function Sprite({ frame, palette }: { frame: FrameName; palette: PaletteName }) {
  const colors = PALETTES[palette] as Record<string, string>;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${SPRITE_W} ${SPRITE_H}`} shapeRendering="crispEdges" aria-hidden className="block">
      {FRAMES[frame].flatMap((row, y) =>
        Array.from(row).map((ch, x) =>
          ch === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={colors[ch]} />,
        ),
      )}
    </svg>
  );
});

const WALK: FrameName[] = ["walk1", "walk2", "walk3", "walk4"];

function frameFor(sim: Sim, now: number): FrameName {
  const blinking = now < sim.blinkUntil;
  // The legs cycle with the distance walked, so the paws don't slide.
  const stepping = WALK[Math.floor(sim.walked / 7) % 4];
  switch (sim.mode) {
    case "walk":
      return stepping;
    case "play":
      return now - sim.movedAt < 120 ? stepping : blinking ? "blink" : "sit";
    case "crouch":
    case "land":
      return "loaf";
    case "jump":
      return "jump";
    case "sleep":
      return Math.floor(now / 1100) % 2 ? "sleepIn" : "sleep";
    case "stretch":
      return "stretch";
    case "groom":
      return Math.floor(now / 260) % 2 ? "groomA" : "groomB";
    case "eat":
      return Math.floor(now / 380) % 2 ? "eat" : "loaf";
    case "purr":
      return "blink"; // eyes shut, content
    case "rest":
      if (sim.pose === "loaf") return blinking ? "loafBlink" : "loaf";
      return blinking ? "blink" : now < sim.tailUntil ? "tail" : "sit";
    default:
      return blinking ? "blink" : "sit";
  }
}

export function PixelCats() {
  const [mounted, setMounted] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [frames, setFrames] = useState<Record<string, FrameName>>({});
  const [modes, setModes] = useState<Record<string, Mode>>({});
  const [stats, setStats] = useState<Record<string, Stats>>({});
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [menuBelow, setMenuBelow] = useState(false);
  const [particles, setParticles] = useState<Particle[]>([]);

  const catButtons = useRef<Record<string, HTMLButtonElement | null>>({});
  const dialogEl = useRef<HTMLDivElement | null>(null);
  const firstAction = useRef<HTMLButtonElement | null>(null);
  const showButton = useRef<HTMLButtonElement | null>(null);
  const visibilityFocus = useRef(false);
  const sims = useRef<Record<string, Sim>>({});
  const els = useRef<Record<string, HTMLDivElement | null>>({});
  const pointer = useRef({ x: 0, y: 0 });
  const reduced = useRef(false);
  /** How heavy each cat is: a well-fed cat lands harder. */
  const weight = useRef<Record<string, number>>({});

  // ---------- setup ----------
  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const store = loadStore();
    const s: Record<string, Stats> = {};
    const now = performance.now();
    const taken: Box[] = [];
    CATS.forEach((c, i) => {
      s[c.key] = currentStats(store.stats[c.key]);
      const corner = { x: window.innerWidth - W * (i + 1) - 24 * (i + 1), y: window.scrollY + window.innerHeight - H - 10 };
      const spot = pickSpot(null, taken);
      if (spot) taken.push(bodyBox(spot.x - window.scrollX, spot.y - window.scrollY));
      sims.current[c.key] = newSim(spot, corner, now);
    });
    // localStorage is only readable after hydration, so state is filled in here.
    setStats(s);
    setHidden(store.hidden);
    setMounted(true);
    const onMove = (e: PointerEvent) => (pointer.current = { x: e.pageX, y: e.pageY });
    // Text reflows when the window resizes or the web fonts arrive: re-read the letters.
    const remeasure = () => {
      for (const sim of Object.values(sims.current)) if (sim.el) sim.segs = surfaceOf(sim.el);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("resize", remeasure);
    document.fonts?.ready.then(remeasure);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", remeasure);
    };
  }, []);

  // ---------- persistence ----------
  useEffect(() => {
    for (const [k, v] of Object.entries(stats)) weight.current[k] = 0.75 + (v.fullness / 100) * 0.6;
    if (!mounted) return;
    localStorage.setItem(STORE_KEY, JSON.stringify({ hidden, stats } satisfies Store));
  }, [hidden, stats, mounted]);

  const setMode = useCallback((key: string, mode: Mode, ms = 0) => {
    const sim = sims.current[key];
    if (!sim) return;
    sim.mode = mode;
    sim.until = performance.now() + ms;
    if (mode === "play") sim.playUntil = sim.until;
    setModes((m) => (m[key] === mode ? m : { ...m, [key]: mode }));
  }, []);

  const rest = useCallback(
    (key: string, pose: "sit" | "loaf" = "sit", ms = rand(3000, 7000)) => {
      const sim = sims.current[key];
      if (sim) sim.pose = pose;
      setMode(key, "rest", ms);
    },
    [setMode],
  );

  const burst = useCallback((cat: string, emoji: string, count = 4) => {
    const fresh = Array.from({ length: count }, (_, i) => ({ id: Math.random(), cat, emoji, dx: (i - (count - 1) / 2) * 12 }));
    setParticles((p) => [...p, ...fresh]);
    setTimeout(() => setParticles((p) => p.filter((x) => !fresh.includes(x))), 1400);
  }, []);

  // ---------- behaviour loop ----------
  useEffect(() => {
    if (!mounted || hidden) return;
    let raf = 0;
    let last = performance.now();
    const shown: Record<string, FrameName> = {};

    /** Where the other cats are and are heading, in viewport coordinates. */
    const othersThan = (key: string): Box[] =>
      CATS.flatMap((c) => {
        const o = sims.current[c.key];
        if (c.key === key || !o) return [];
        const at = [bodyBox(o.x - window.scrollX, o.y - window.scrollY)];
        if (o.dest) at.push(bodyBox(o.dest.x - window.scrollX, o.dest.y - window.scrollY));
        return at;
      });

    const settle = (sim: Sim, spot: Spot) => {
      sim.el = spot.el;
      sim.segs = spot.segs;
      sim.rx = spot.el ? spot.rx : spot.x;
      sim.x = spot.x;
      sim.y = spot.y;
      sim.away = false;
      sim.dest = null;
      sim.walkTo = null;
    };

    const crouch = (key: string, sim: Sim, ms: number) => {
      if (sim.dest && Math.abs(sim.dest.x - sim.x) > 2) sim.facing = sim.dest.x > sim.x ? 1 : -1;
      setMode(key, "crouch", ms);
    };

    /** Walk along this surface if the spot is on it; otherwise walk to its edge, crouch and leap. */
    const goTo = (key: string, sim: Sim, spot: Spot) => {
      if (sim.away || reduced.current || offscreen(sim.x, sim.y) || offscreen(spot.x, spot.y)) {
        settle(sim, spot); // nobody sees it move, or nobody wants to
        rest(key);
        return;
      }
      if (sim.el && spot.el === sim.el) {
        sim.walkTo = spot.rx;
        setMode(key, "walk");
        return;
      }
      sim.dest = spot;
      if (sim.el && sim.segs.length) {
        const [a, b] = extentOf(sim.segs);
        const edge = within(spot.x - originX(sim.el), a, b);
        if (Math.abs(edge - sim.rx) > 12 && Math.abs(spot.x - sim.x) > 160) {
          sim.walkTo = edge;
          setMode(key, "walk");
          return;
        }
      }
      crouch(key, sim, rand(350, 750));
    };

    const wander = (key: string, sim: Sim) => {
      const spot = pickSpot(sim.away ? null : { x: sim.x, y: sim.y }, othersThan(key));
      if (spot) goTo(key, sim, spot);
      else rest(key, sim.pose, sim.away ? rand(1000, 2500) : undefined);
      return !!spot;
    };

    const leap = (key: string, sim: Sim, now: number) => {
      const dest = sim.dest;
      if (!dest) return rest(key);
      if (dest.el) {
        const ground = groundAt(dest.el, dest.segs, dest.rx);
        if (ground === null) {
          sim.dest = null;
          return wander(key, sim);
        }
        dest.x = originX(dest.el) + dest.rx;
        dest.y = ground - H;
      }
      const dx = dest.x - sim.x;
      const dy = dest.y - sim.y;
      // A real jump: straight across at a steady pace while gravity draws the arc. Jumping
      // up needs enough lift to come down onto the ledge, not scrape up its face.
      const h = sim.hop || (dy < 0 ? Math.max(18 + Math.abs(dx) * 0.15, -dy * 0.5 + 22) : 12 + Math.abs(dx) * 0.1);
      const dur = sim.hop ? 0.42 : within(0.28 + Math.sqrt(Math.hypot(dx, dy)) * 0.022, 0.3, 0.9);
      sim.leap = { x0: sim.x, y0: sim.y, x1: dest.x, y1: dest.y, t0: now, dur: dur * 1000, h };
      // Pushing off presses the surface down a little.
      if (sim.el) thud(sim.el, sim.x + W / 2, 0.3 * (weight.current[key] ?? 1));
      sim.hop = 0;
      setMode(key, "jump");
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let changed = false;
      const vw = document.documentElement.clientWidth;

      for (const c of CATS) {
        const sim = sims.current[c.key];
        const el = els.current[c.key];
        if (!sim || !el) continue;
        const k = c.key;

        // ----- stay on whatever it's standing on -----
        if (sim.mode !== "jump") {
          if (sim.el) {
            const ground = groundAt(sim.el, sim.segs, sim.rx);
            if (ground === null) {
              // The heading went away (another page, a reflow): find somewhere else.
              sim.el = null;
              sim.rx = sim.x;
              sim.segs = [];
              if (sim.mode !== "menu" && !wander(k, sim)) sim.away = true;
            } else {
              sim.x = originX(sim.el) + sim.rx;
              sim.y = ground - H;
            }
          } else if (sim.mode === "rest" && now > sim.until && !wander(k, sim)) {
            sim.away = true;
          }
        }

        if (!reduced.current) {
          switch (sim.mode) {
            case "walk":
            case "play": {
              let target = sim.walkTo;
              const speed = sim.mode === "play" ? 150 : 62;
              if (sim.mode === "play") {
                if (now > sim.playUntil) {
                  rest(k);
                  break;
                }
                const [a, b] = sim.el ? extentOf(sim.segs) : [0, vw - W - 4];
                target = within(pointer.current.x - W / 2 - originX(sim.el), a, b);
                const cx = sim.x + W / 2;
                const near =
                  Math.abs(pointer.current.x - cx) < 70 && pointer.current.y < sim.y + H && pointer.current.y > sim.y - 200;
                if (near && now > sim.pounceAt) {
                  sim.pounceAt = now + rand(900, 1500);
                  sim.hop = within(sim.y + H * 0.4 - pointer.current.y, 18, 90);
                  sim.dest = { el: sim.el, segs: sim.segs, rx: sim.rx, x: sim.x, y: sim.y };
                  if (Math.abs(pointer.current.x - cx) > 2) sim.facing = pointer.current.x > cx ? 1 : -1;
                  setMode(k, "crouch", rand(180, 320)); // the butt wiggle before the pounce
                  break;
                }
              }
              if (target === null) break;
              const d = target - sim.rx;
              if (Math.abs(d) > 1.5) {
                const step = Math.min(Math.abs(d), speed * dt);
                sim.rx += Math.sign(d) * step;
                sim.x += Math.sign(d) * step;
                sim.walked += step;
                sim.movedAt = now;
                sim.facing = d > 0 ? 1 : -1;
              } else if (sim.mode === "walk") {
                sim.walkTo = null;
                if (sim.dest) crouch(k, sim, rand(350, 750));
                else rest(k, "sit", rand(4000, 9000));
              }
              break;
            }
            case "crouch":
              if (now > sim.until) leap(k, sim, now);
              break;
            case "jump": {
              const j = sim.leap;
              if (!j) break;
              const t = Math.min(1, (now - j.t0) / j.dur);
              sim.x = j.x0 + (j.x1 - j.x0) * t;
              sim.y = j.y0 + (j.y1 - j.y0) * t - 4 * j.h * t * (1 - t);
              if (t >= 1) {
                // Falling speed at touchdown, from the arc: dy/dt at t = 1.
                const fall = Math.max(0, (j.y1 - j.y0 + 4 * j.h) / (j.dur / 1000));
                sim.leap = null;
                if (sim.dest) settle(sim, sim.dest);
                if (sim.el) thud(sim.el, sim.x + W / 2, within(fall / 450, 0.2, 1.2) * (weight.current[k] ?? 1));
                setMode(k, "land", 200); // absorbs the landing, low and squashed
              }
              break;
            }
            case "land":
              if (now > sim.until) {
                if (now < sim.playUntil) setMode(k, "play", sim.playUntil - now);
                else rest(k);
              }
              break;
            case "rest":
              if (now < sim.until) break;
              if (sim.pose === "sit") {
                const r = Math.random();
                if (r < 0.18) setMode(k, "groom", rand(2500, 4500));
                else if (r < 0.42) rest(k, "loaf", rand(6000, 12000));
                else if (r < 0.55) {
                  sim.facing = sim.facing === 1 ? -1 : 1; // looks the other way
                  rest(k, "sit", rand(2000, 5000));
                } else wander(k, sim);
              } else {
                const r = Math.random();
                if (r < 0.45) setMode(k, "sleep", rand(12000, 22000));
                else if (r < 0.7) rest(k, "sit");
                else wander(k, sim);
              }
              break;
            case "sleep":
              if (now > sim.until) setMode(k, "stretch", 1300); // wakes up with a big stretch
              break;
            case "groom":
            case "stretch":
            case "eat":
            case "purr":
              if (now > sim.until) rest(k);
              break;
          }

          // Blinks and tail flicks while it's awake and still.
          if (now > sim.blinkAt) {
            sim.blinkUntil = now + 140;
            sim.blinkAt = now + rand(2500, 6500);
          }
          if (now > sim.tailAt) {
            sim.tailUntil = now + rand(250, 500);
            sim.tailAt = now + rand(1200, 4500);
          }
        }

        const frame = frameFor(sim, now);
        if (shown[k] !== frame) {
          shown[k] = frame;
          changed = true;
        }
        const shuffle = sim.mode === "crouch" ? (Math.floor(now / 90) % 2 ? 1 : -1) : 0;
        el.style.transform = `translate3d(${Math.round(sim.x + shuffle)}px, ${Math.round(sim.y)}px, 0)`;
        el.style.visibility = sim.away ? "hidden" : "";
        el.dataset.facing = sim.facing === 1 ? "right" : "left";
        const sprite = el.firstElementChild as HTMLElement | null;
        if (sprite) sprite.style.transform = `scaleX(${sim.facing})`;
      }

      if (changed) setFrames({ ...shown });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mounted, hidden, setMode, rest]);

  // ---------- menu ----------
  const closeMenu = useCallback((key: string, restoreFocus = false) => {
    setMenuFor(null);
    if (sims.current[key]?.mode === "menu") rest(key, "sit", rand(2000, 4000));
    if (restoreFocus) catButtons.current[key]?.focus({ preventScroll: true });
  }, [rest]);

  useLayoutEffect(() => {
    if (!menuFor) return;
    const place = () => {
      const dialog = dialogEl.current;
      const anchor = els.current[menuFor];
      if (!dialog || !anchor) return;
      const rect = anchor.getBoundingClientRect();
      const width = dialog.offsetWidth;
      const centered = rect.left + (rect.width - width) / 2;
      const viewport = document.documentElement.clientWidth;
      const left = Math.max(8, Math.min(centered, viewport - width - 8));
      dialog.style.left = `${left - rect.left}px`;
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [menuFor]);

  useEffect(() => {
    if (!menuFor) return;
    firstAction.current?.focus({ preventScroll: true });
    const closeOutside = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest("[data-cat-ui]")) return;
      closeMenu(menuFor);
    };
    window.addEventListener("pointerdown", closeOutside);
    return () => window.removeEventListener("pointerdown", closeOutside);
  }, [menuFor, closeMenu]);

  // Only move focus after the user invokes Hide or Bring back, not on page load.
  useEffect(() => {
    if (!visibilityFocus.current) return;
    visibilityFocus.current = false;
    if (hidden) showButton.current?.focus({ preventScroll: true });
    else catButtons.current.pixel?.focus({ preventScroll: true });
  }, [hidden]);

  const open = (key: string) => {
    if (menuFor === key) {
      closeMenu(key, true);
      return;
    }
    if (menuFor) rest(menuFor, "sit", 2000);
    const sim = sims.current[key];
    if (sim) {
      // Stop where it is; a cat caught mid-leap finishes the landing first.
      const dest = sim.mode === "jump" ? sim.dest : null;
      if (dest) Object.assign(sim, { el: dest.el, segs: dest.segs, rx: dest.el ? dest.rx : dest.x, x: dest.x, y: dest.y });
      Object.assign(sim, { dest: null, walkTo: null, leap: null, hop: 0, playUntil: 0 });
    }
    setMenuBelow(sim ? sim.y - window.scrollY < 260 : false);
    setMode(key, "menu");
    setMenuFor(key);
  };

  const act = (key: string, action: "pet" | "feed" | "play" | "nap") => {
    closeMenu(key, true);
    setStats((all) => {
      const s = currentStats(all[key]);
      if (action === "pet") s.happiness = clamp(s.happiness + 15);
      if (action === "feed") s.fullness = 100;
      if (action === "play") {
        s.happiness = clamp(s.happiness + 10);
        s.fullness = clamp(s.fullness - 5);
      }
      return { ...all, [key]: s };
    });
    if (action === "pet") {
      setMode(key, "purr", 2200);
      burst(key, "💖");
    } else if (action === "feed") {
      setMode(key, "eat", 2600);
      burst(key, "🐟", 1);
      setTimeout(() => burst(key, "✨", 3), 700);
    } else if (action === "play") {
      const sim = sims.current[key];
      if (sim && pointer.current.x === 0 && pointer.current.y === 0) {
        pointer.current = { x: sim.x + W / 2, y: sim.y + H }; // no mouse yet (e.g. touch): stay put
      }
      setMode(key, reduced.current ? "purr" : "play", 6000);
      burst(key, "🧶", 1);
    } else {
      setMode(key, "sleep", 15000);
      burst(key, "💤", 2);
    }
  };

  if (!mounted) return null;

  if (hidden) {
    return (
      <button
        type="button"
        ref={showButton}
        onClick={() => {
          visibilityFocus.current = true;
          setHidden(false);
        }}
        className="fixed bottom-4 right-4 z-40 flex h-10 w-10 animate-pop items-center justify-center rounded-full bg-surface text-lg shadow-lift transition hover:scale-110"
        aria-label="Bring the pixel cats back"
        title="Bring the pixel cats back"
      >
        🐾
      </button>
    );
  }

  return (
    <div role="group" aria-label="Pixel cats" className="pointer-events-none absolute left-0 top-0 z-20 h-0 w-0">
      {CATS.map((c) => {
        const mode = modes[c.key] ?? "rest";
        const s = stats[c.key] ?? currentStats(undefined);
        return (
          <div
            key={c.key}
            ref={(el) => {
              els.current[c.key] = el;
            }}
            className="group absolute left-0 top-0 will-change-transform"
          >
            <button
              type="button"
              data-cat-ui
              ref={(el) => { catButtons.current[c.key] = el; }}
              onClick={() => open(c.key)}
              onKeyDown={(e) => {
                if (e.key !== "Escape" || menuFor !== c.key) return;
                e.stopPropagation();
                closeMenu(c.key, true);
              }}
              onBlur={(e) => {
                const next = e.relatedTarget;
                if (menuFor === c.key && next instanceof Node && !dialogEl.current?.contains(next)) {
                  closeMenu(c.key);
                }
              }}
              aria-label={`Play with ${c.name} the pixel cat`}
              aria-haspopup="dialog"
              aria-expanded={menuFor === c.key}
              aria-controls={menuFor === c.key ? `pixel-cat-actions-${c.key}` : undefined}
              className="pointer-events-auto block cursor-pointer rounded-lg drop-shadow-[0_3px_0_rgb(42_35_66/0.15)] outline-none transition-[filter] hover:brightness-110 focus-visible:ring-4 focus-visible:ring-primary/40"
            >
              <Sprite frame={frames[c.key] ?? "sit"} palette={c.palette} />
            </button>

            {mode === "sleep" && (
              <span aria-hidden className="pointer-events-none absolute -top-4 right-1 animate-[float-up_2s_ease-out_infinite] text-sm group-data-[facing=left]:left-1 group-data-[facing=left]:right-auto">
                z
              </span>
            )}

            {particles
              .filter((p) => p.cat === c.key)
              .map((p) => (
                <span
                  key={p.id}
                  aria-hidden
                  className="pointer-events-none absolute left-1/2 top-0 animate-[float-up_1.3s_ease-out_forwards] text-lg"
                  style={{ marginLeft: p.dx - 9 }}
                >
                  {p.emoji}
                </span>
              ))}

            {menuFor === c.key && (
              <div
                data-cat-ui
                id={`pixel-cat-actions-${c.key}`}
                ref={dialogEl}
                role="dialog"
                aria-label={`Play with ${c.name}`}
                onKeyDown={(e) => {
                  if (e.key !== "Escape") return;
                  e.stopPropagation();
                  closeMenu(c.key, true);
                }}
                onBlur={(e) => {
                  const next = e.relatedTarget;
                  if (next instanceof Node && next !== catButtons.current[c.key] && !e.currentTarget.contains(next)) {
                    closeMenu(c.key);
                  }
                }}
                className={`pointer-events-auto absolute w-56 max-w-[calc(100vw-1rem)] animate-pop rounded-3xl bg-surface p-4 shadow-lift ${menuBelow ? "top-full mt-3" : "bottom-full mb-3"}`}
              >
                <div className="flex items-center justify-between">
                  <p className="font-display text-lg font-bold">{c.name}</p>
                  <span className="text-xs text-muted">
                    {s.fullness < 30 ? "Hungry 🥺" : s.happiness > 70 ? "Very happy 😻" : "Content 🐱"}
                  </span>
                </div>
                <Meter label="Happiness" value={s.happiness} color="bg-primary" />
                <Meter label="Fullness" value={s.fullness} color="bg-good" />
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {(
                    [
                      ["pet", "🤚", "Pet"],
                      ["feed", "🐟", "Feed"],
                      ["play", "🧶", "Play"],
                      ["nap", "💤", "Nap"],
                    ] as const
                  ).map(([action, icon, label], i) => (
                    <button
                      key={action}
                      type="button"
                      ref={i === 0 ? firstAction : undefined}
                      onClick={() => act(c.key, action)}
                      className="flex items-center justify-center gap-1.5 rounded-2xl bg-canvas px-3 py-2 text-sm font-semibold transition hover:-translate-y-0.5 hover:bg-primary-soft hover:text-primary active:scale-95"
                    >
                      <span aria-hidden>{icon}</span> {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    visibilityFocus.current = true;
                    closeMenu(c.key);
                    setHidden(true);
                  }}
                  className="mt-3 w-full text-center text-xs text-muted hover:text-ink"
                >
                  Hide the pixel cats
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Meter({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="mt-2">
      <div aria-hidden className="flex justify-between text-[11px] text-muted">
        <span>{label}</span>
        <span>{value}%</span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-valuetext={`${value}%`}
        className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-line"
      >
        <div className={`h-full rounded-full ${color} transition-all duration-500`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
