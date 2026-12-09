/**
 * Original pixel-art cat, drawn facing right on a 22×14 grid.
 * Characters map to palette colours; "." is transparent.
 *   o outline   f fur   s stripe   l light belly   p pink nose   e eye
 *
 * Every pose stands on the bottom row, so a sprite placed with its bottom edge on a
 * surface looks like it's resting on it. The head sits in the same columns in every
 * pose, so switching poses doesn't make the cat jump sideways.
 */
export const SPRITE_W = 22;
export const SPRITE_H = 14;

/** Pads a drawing to the full grid: bottom-aligned, `left` columns in from the left. */
function place(art: string[], left = 2): string[] {
  const rows = art.map((r) => (".".repeat(left) + r).padEnd(SPRITE_W, ".").slice(0, SPRITE_W));
  while (rows.length < SPRITE_H) rows.unshift(".".repeat(SPRITE_W));
  return rows;
}

const closeEyes = (art: string[]) => art.map((r) => r.replace("e", "o"));
const swap = (art: string[], row: number, text: string) => art.map((r, i) => (i === row ? text : r));

// Sitting upright, tail lying along the surface behind, tip curled up.
const SIT = [
  "..............o..o..",
  ".............ofoofo.",
  "............offffffo",
  "............offffefo",
  "............offfffpo",
  "...........offfffo..",
  "..........offfffllo.",
  ".........offsfffllo.",
  "........offsfsffllo.",
  "........offsfsffofo.",
  "o.......offfsfffofo.",
  "o......offffffffofo.",
  ".ooooooooooooooooooo",
];

// Same, front paw raised to the mouth: the paw moves up and down as it licks.
const GROOM_A = closeEyes(
  swap(swap(swap(SIT, 5, "...........offfffolo."), 9, "........offsfsffflo."), 10, "o.......offfsffffo.."),
);
const GROOM_B = closeEyes(
  swap(swap(swap(SIT, 6, "..........offfffflo."), 9, "........offsfsffflo."), 10, "o.......offfsffffo.."),
);

// Lying down with paws tucked in, head up.
const LOAF = [
  "..............o..o..",
  ".............ofoofo.",
  "............offffffo",
  "............offffefo",
  "...oooooooooofffffpo",
  "..offsfsfsffffffffo.",
  ".offfsfsfsffffffllo.",
  ".offffffffffffllllo.",
  "oooooooooooooooooo..",
];

// Curled up asleep, head down on the paws.
const SLEEP = [
  "..............o..o..",
  "....ooooooooofoofo..",
  "...offsfsfsfoffffffo",
  "..offfsfsfsfofffoofo",
  ".offffsfsffffffffpo.",
  "offfffffffffffllllo.",
  "oooooooooooooooooo..",
];
// Breathing in: the body rises a pixel.
const SLEEP_IN = [...SLEEP.slice(0, 5), SLEEP[5], ...SLEEP.slice(5)];
// Head down at the bowl, eyes open.
const EAT = swap(SLEEP, 3, "..offfsfsfsfoffffefo");

// Standing body for walking.
const BODY = [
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
const legs = (back: string, front: string) => {
  const row = `...${back}......${front}..`;
  return [...BODY, row, row];
};

// In the air: stretched long, front paws reaching forward, back legs trailing.
const JUMP = [
  "................o..o..",
  "...............ofoofo.",
  "..............offffffo",
  "..............offffefo",
  "o...oooooooooooffffpo.",
  ".o.offsfsfsfsffffffo..",
  "..oofffffffffflllllo..",
  "..ooooooooooooooooo...",
  ".o.................o..",
  "o...................o.",
];

// The big stretch: front legs out flat, chest down, back end up.
const STRETCH = [
  "o.....................",
  ".o....................",
  "..oooooo..............",
  "..offsffooo...........",
  "..offsfsfffooo..o..o..",
  "..offffsfsfffooofoofo.",
  "..offffffffffooffffffo",
  "..offo..oooooooffffefo",
  "..offo........offfffpo",
  "..oooo......oooooooooo",
];

export const FRAMES = {
  sit: place(SIT),
  blink: place(closeEyes(SIT)),
  tail: place(swap(SIT, 10, "........offfsfffofo.")),
  groomA: place(GROOM_A),
  groomB: place(GROOM_B),
  loaf: place(LOAF),
  loafBlink: place(closeEyes(LOAF)),
  sleep: place(SLEEP),
  sleepIn: place(SLEEP_IN),
  eat: place(EAT),
  walk1: place(legs("o...o", ".o.o.")),
  walk2: place(legs(".o.o.", ".o.o.")),
  walk3: place(legs(".o.o.", "o...o")),
  walk4: place(legs("o...o", "o...o")),
  jump: place(JUMP, 0),
  stretch: place(STRETCH, 0),
} as const;

export type FrameName = keyof typeof FRAMES;

/** Columns that must rest on something: the middle of the body, the same whichever way the cat faces. */
export const FOOT = { from: 5, to: 16 } as const;

export const PALETTES = {
  ginger: { o: "#3b2a24", f: "#f4a259", s: "#d9792b", l: "#fde2c0", p: "#ff8fa3", e: "#2a2342" },
  smoke: { o: "#2f2a3d", f: "#aaa4bd", s: "#7d778f", l: "#ebe8f2", p: "#ff9fb3", e: "#1f1a30" },
  midnight: { o: "#14111f", f: "#3d3654", s: "#2a2440", l: "#8a82a6", p: "#ff9fb3", e: "#ffd166" },
} as const;

export type PaletteName = keyof typeof PALETTES;
