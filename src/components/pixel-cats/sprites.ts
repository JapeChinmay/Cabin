/**
 * Original pixel-art cat, drawn facing right on a 20×11 grid.
 * Characters map to palette colours; "." is transparent.
 *   o outline   f fur   s stripe   l light belly   p pink nose   e eye
 */
export const SPRITE_W = 20;
export const SPRITE_H = 11;

const BODY_TOP = [
  "..............o..o..",
  "o............ofoofo.",
  "oo..........offffffo",
  ".oo.........offffefo",
  "..o.ooooooooffffffpo",
  "...offffffffffffffo.",
  "...ofsfsfsffffffffo.",
  "...offflllllllffffo.",
  "...oooooooooooooooo.",
];

/** Same cat with its eye closed. */
const SLEEPY_TOP = BODY_TOP.map((row) => row.replace("e", "o"));

export const FRAMES = {
  walkA: [...BODY_TOP, "....o.o.......o.o...", "....o.o.......o.o..."],
  walkB: [...BODY_TOP, "...o...o.....o...o..", "...o...o.....o...o.."],
  sit: [...BODY_TOP, "....oo........oo....", "...................."],
  sleep: [...SLEEPY_TOP, "....................", "...................."],
} as const;

export type FrameName = keyof typeof FRAMES;

export const PALETTES = {
  ginger: { o: "#3b2a24", f: "#f4a259", s: "#d9792b", l: "#fde2c0", p: "#ff8fa3", e: "#2a2342" },
  smoke: { o: "#2f2a3d", f: "#aaa4bd", s: "#7d778f", l: "#ebe8f2", p: "#ff9fb3", e: "#1f1a30" },
  midnight: { o: "#14111f", f: "#3d3654", s: "#2a2440", l: "#8a82a6", p: "#ff9fb3", e: "#ffd166" },
} as const;

export type PaletteName = keyof typeof PALETTES;
