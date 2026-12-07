"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { FRAMES, PALETTES, SPRITE_H, SPRITE_W, type FrameName, type PaletteName } from "./sprites";

/*
 * Little pixel cats that wander the page and nap on headings and lines of text.
 * - Only the cats themselves take clicks; the layer around them ignores the pointer.
 * - Click a cat for a tiny game: pet, feed, play (it chases your cursor) or nap.
 * - Happiness and fullness are saved in localStorage. Cats can be hidden.
 * - With "reduce motion" on, cats sit still.
 */

const SCALE = 3;
const W = SPRITE_W * SCALE;
const H = SPRITE_H * SCALE;
const STORE_KEY = "cabin-pixel-cats";
const HEADER_H = 80;

type Mode = "walk" | "sit" | "sleep" | "eat" | "purr" | "play" | "menu";
type Sim = { x: number; y: number; tx: number; ty: number; mode: Mode; until: number; facing: 1 | -1 };
type Stats = { happiness: number; fullness: number; at: number };
type Store = { hidden: boolean; stats: Record<string, Stats> };
type Particle = { id: number; cat: string; emoji: string; dx: number };

const CATS: { key: string; name: string; palette: PaletteName }[] = [
  { key: "pixel", name: "Pixel", palette: "ginger" },
  { key: "smudge", name: "Smudge", palette: "smoke" },
];

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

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

/** A spot on top of a visible line of text, or on the "floor" of the viewport. */
function pickSpot(): { x: number; y: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const sx = window.scrollX;
  const sy = window.scrollY;
  if (Math.random() < 0.75) {
    const candidates = Array.from(document.querySelectorAll<HTMLElement>("main h1, main h2, main h3, main p"));
    const lines: DOMRect[] = [];
    for (const el of candidates) {
      const box = el.getBoundingClientRect();
      if (box.bottom < HEADER_H || box.top > vh) continue;
      const range = document.createRange();
      range.selectNodeContents(el);
      for (const r of Array.from(range.getClientRects())) {
        if (r.width > W + 10 && r.top > HEADER_H + H && r.top < vh - 20) lines.push(r);
      }
    }
    if (lines.length) {
      const r = pick(lines);
      return { x: r.left + sx + rand(0, r.width - W), y: r.top + sy - H + 4 };
    }
  }
  return { x: sx + rand(16, vw - W - 16), y: sy + vh - H - 10 };
}

const Sprite = memo(function Sprite({ frame, palette }: { frame: FrameName; palette: PaletteName }) {
  const colors = PALETTES[palette] as Record<string, string>;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${SPRITE_W} ${SPRITE_H}`} shapeRendering="crispEdges" aria-hidden>
      {FRAMES[frame].flatMap((row, y) =>
        Array.from(row).map((ch, x) =>
          ch === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={colors[ch]} />,
        ),
      )}
    </svg>
  );
});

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

  // ---------- setup ----------
  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const store = loadStore();
    const s: Record<string, Stats> = {};
    CATS.forEach((c, i) => {
      s[c.key] = currentStats(store.stats[c.key]);
      const start = reduced.current
        ? { x: window.innerWidth - W * (i + 1) - 24 * (i + 1), y: window.scrollY + window.innerHeight - H - 10 }
        : pickSpot();
      sims.current[c.key] = { ...start, tx: start.x, ty: start.y, mode: "sit", until: performance.now() + rand(1500, 5000), facing: 1 };
    });
    // localStorage is only readable after hydration, so state is filled in here.
    setStats(s);
    setHidden(store.hidden);
    setMounted(true);
    const onMove = (e: PointerEvent) => (pointer.current = { x: e.pageX, y: e.pageY });
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  // ---------- persistence ----------
  useEffect(() => {
    if (!mounted) return;
    localStorage.setItem(STORE_KEY, JSON.stringify({ hidden, stats } satisfies Store));
  }, [hidden, stats, mounted]);

  const setMode = useCallback((key: string, mode: Mode, ms = 0) => {
    const sim = sims.current[key];
    if (!sim) return;
    sim.mode = mode;
    sim.until = performance.now() + ms;
    setModes((m) => ({ ...m, [key]: mode }));
  }, []);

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

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let changed = false;

      for (const c of CATS) {
        const sim = sims.current[c.key];
        const el = els.current[c.key];
        if (!sim || !el) continue;

        if (sim.mode !== "menu" && !reduced.current) {
          if (sim.mode === "play") {
            sim.tx = pointer.current.x - W / 2;
            sim.ty = pointer.current.y - H + 6;
            if (now > sim.until) setMode(c.key, "sit", rand(3000, 6000));
          }
          const moving = sim.mode === "walk" || sim.mode === "play";
          if (moving) {
            const dx = sim.tx - sim.x;
            const dy = sim.ty - sim.y;
            const dist = Math.hypot(dx, dy);
            const speed = sim.mode === "play" ? 260 : dist > 900 ? 520 : 110;
            if (dist > 3) {
              const step = Math.min(dist, speed * dt);
              sim.x += (dx / dist) * step;
              sim.y += (dy / dist) * step;
              if (Math.abs(dx) > 2) sim.facing = dx > 0 ? 1 : -1;
            } else if (sim.mode === "walk") {
              setMode(c.key, "sit", rand(4000, 9000));
            }
          } else if (now > sim.until && (sim.mode === "sit" || sim.mode === "sleep" || sim.mode === "eat" || sim.mode === "purr")) {
            if (sim.mode === "sit" && Math.random() < 0.3) {
              setMode(c.key, "sleep", rand(8000, 15000));
            } else {
              const spot = pickSpot();
              sim.tx = spot.x;
              sim.ty = spot.y;
              setMode(c.key, "walk");
            }
          }
        }

        const moving =
          (sim.mode === "walk" || sim.mode === "play") && Math.hypot(sim.tx - sim.x, sim.ty - sim.y) > 3;
        const frame: FrameName = moving
          ? Math.floor(now / 140) % 2 === 0 ? "walkA" : "walkB"
          : sim.mode === "sleep" ? "sleep" : "sit";
        if (shown[c.key] !== frame) {
          shown[c.key] = frame;
          changed = true;
        }
        el.style.transform = `translate3d(${sim.x}px, ${sim.y}px, 0)`;
        const sprite = el.firstElementChild as HTMLElement | null;
        if (sprite) sprite.style.transform = `scaleX(${sim.facing})`;
      }

      if (changed) setFrames({ ...shown });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mounted, hidden, setMode]);

  // ---------- menu ----------
  const closeMenu = useCallback((key: string, restoreFocus = false) => {
    setMenuFor(null);
    if (sims.current[key]?.mode === "menu") setMode(key, "sit", rand(2000, 4000));
    if (restoreFocus) catButtons.current[key]?.focus({ preventScroll: true });
  }, [setMode]);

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
    if (menuFor) setMode(menuFor, "sit", 2000);
    const sim = sims.current[key];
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
        const mode = modes[c.key] ?? "sit";
        const s = stats[c.key] ?? currentStats(undefined);
        return (
          <div
            key={c.key}
            ref={(el) => {
              els.current[c.key] = el;
            }}
            className="absolute left-0 top-0 will-change-transform"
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
              className={`pointer-events-auto block cursor-pointer rounded-lg drop-shadow-[0_3px_0_rgb(42_35_66/0.15)] outline-none transition-[filter] hover:brightness-110 focus-visible:ring-4 focus-visible:ring-primary/40 ${mode === "purr" ? "animate-wiggle" : ""}`}
            >
              <Sprite frame={frames[c.key] ?? "sit"} palette={c.palette} />
            </button>

            {mode === "sleep" && (
              <span aria-hidden className="pointer-events-none absolute -top-4 right-0 animate-[float-up_2s_ease-out_infinite] text-sm">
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
