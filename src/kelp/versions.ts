// The look of the sea: the light coming down through the surface, the colour and clarity of the water, the swell, and
// what swims in it. One sea now; the others tried are shelved in the notes.

import { fromWorldDir, site, type Site } from "./site";

export type Version = "forest" | "lake" | "river" | "swamp";

export type School = {
  kind: "sardine" | "garibaldi" | "bass" | "chromis" | "tang" | "clown" | "parrot" | "yellowtail" | "cod" | "jack" | "mahi" | "seabass" | "shark" | "farshark" | "farjack";
  count: number;
};

export type Look = {
  label: string;
  swatch: string[];
  // The water looking up toward the surface, and looking down into the deep.
  shallow: string;
  deep: string;
  // The sun (or moon): its colour, strength and bearing in degrees.
  sun: string;
  power: number;
  bearing: number;
  // How high the sun is drawn under water, in degrees, lower than the surface would really bend it to.
  seen?: number;
  // How fast the water swallows light, per metre, and how much more it takes the reds than the blues.
  murk: number;
  absorb: [number, number, number];
  // Light wavering across everything: how bright, how big the cells are in metres, and how fast they move.
  caustics: number;
  cell: number;
  flicker: number;
  // Shafts of light down from the surface.
  shafts: number;
  // The swell: how high the waves are in metres and their period in seconds, and the way the steady current runs (its speed is the
  // visitor's Current setting).
  swell: number;
  period: number;
  current: [number, number];
  // The kelp's blades and stems.
  blade: string;
  stipe: string;
  floor: "rocky" | "coral";
  sand: string;
  schools: School[];
  jellies: number;
  // Specks in the water, and whether they glow when stirred.
  snow: number;
  glow: number;
  exposure: number;
  bloom: number;
};

export const LOOKS: Record<Version, Look> = {
  forest: {
    label: "Kelp forest",
    swatch: ["#9a7a2a", "#2d7f7a"],
    shallow: "#5fb3a4",
    deep: "#0a2730",
    sun: "#fff3d6",
    power: 3.2,
    bearing: -60,
    seen: 34,
    murk: 0.05,
    absorb: [2.4, 1, 0.85],
    caustics: 1.1,
    cell: 1.7,
    flicker: 1,
    shafts: 1.5,
    swell: 0.55,
    period: 9,
    current: [0.05, 0.02],
    blade: "#8a6a22",
    stipe: "#5a4518",
    floor: "rocky",
    sand: "#a8a090",
    schools: [
      { kind: "sardine", count: 80 },
      { kind: "sardine", count: 60 },
      { kind: "jack", count: 45 },
      { kind: "garibaldi", count: 6 },
      { kind: "bass", count: 8 },
      { kind: "yellowtail", count: 8 },
      { kind: "yellowtail", count: 6 },
      { kind: "seabass", count: 3 },
      { kind: "shark", count: 3 },
      { kind: "farshark", count: 2 },
      { kind: "farjack", count: 40 }
    ],
    jellies: 0,
    snow: 1,
    glow: 0,
    exposure: 1.05,
    bloom: 0.35
  },
  // A clear lake: green-teal water over pale silt, long pondweed, shoals of small silver fish and a few big perch.
  lake: {
    label: "Lake",
    swatch: ["#7d8a2c", "#3f8f82"],
    shallow: "#74b8a0",
    deep: "#0d2f2a",
    sun: "#fff2d2",
    power: 3,
    bearing: -60,
    seen: 36,
    murk: 0.068,
    absorb: [2.7, 1, 1.3],
    caustics: 1.05,
    cell: 1.5,
    flicker: 0.75,
    shafts: 1.5,
    swell: 0.12,
    period: 7,
    current: [0.04, 0.02],
    blade: "#84902e",
    stipe: "#505c1e",
    floor: "rocky",
    sand: "#9c9886",
    schools: [
      { kind: "sardine", count: 70 },
      { kind: "sardine", count: 50 },
      { kind: "jack", count: 24 },
      { kind: "bass", count: 8 },
      { kind: "bass", count: 5 },
      { kind: "cod", count: 4 },
      { kind: "seabass", count: 2 },
      { kind: "farjack", count: 30 }
    ],
    jellies: 0,
    snow: 1.1,
    glow: 0,
    exposure: 1.05,
    bloom: 0.35
  },
  // A river: olive water carrying silt over gravel, ribbon weed streaming one way, fish holding in the current.
  river: {
    label: "River",
    swatch: ["#5f8a2a", "#7d8a52"],
    shallow: "#9aa66a",
    deep: "#23260f",
    sun: "#fff0c8",
    power: 3,
    bearing: -60,
    seen: 38,
    murk: 0.125,
    absorb: [1.7, 1, 2.3],
    caustics: 1.3,
    cell: 1.2,
    flicker: 1.5,
    shafts: 1.1,
    swell: 0.18,
    period: 5,
    current: [0.05, 0.02],
    blade: "#62882a",
    stipe: "#40561a",
    floor: "rocky",
    sand: "#a89a7a",
    schools: [
      { kind: "sardine", count: 60 },
      { kind: "sardine", count: 40 },
      { kind: "jack", count: 30 },
      { kind: "bass", count: 7 },
      { kind: "cod", count: 3 },
      { kind: "farjack", count: 24 }
    ],
    jellies: 0,
    snow: 1.7,
    glow: 0,
    exposure: 1.05,
    bloom: 0.3
  },
  // A swamp: still blackwater stained the colour of tea over peat, dark weed, little moving in it.
  swamp: {
    label: "Wetland",
    swatch: ["#6a6a26", "#7a6030"],
    shallow: "#a48c4c",
    deep: "#1b1408",
    sun: "#ffe3ac",
    power: 2.5,
    bearing: -60,
    seen: 40,
    murk: 0.19,
    absorb: [0.95, 1.25, 2.9],
    caustics: 0.75,
    cell: 1.3,
    flicker: 0.45,
    shafts: 1.3,
    swell: 0.04,
    period: 8,
    current: [0.02, 0.01],
    blade: "#6c6c28",
    stipe: "#3e3716",
    floor: "rocky",
    sand: "#75644a",
    schools: [
      { kind: "sardine", count: 45 },
      { kind: "sardine", count: 25 },
      { kind: "bass", count: 5 },
      { kind: "cod", count: 3 }
    ],
    jellies: 0,
    snow: 2,
    glow: 0,
    exposure: 1,
    bloom: 0.3
  }
};


export const KINDS = Object.keys(LOOKS) as Version[];
export const VERSIONS = KINDS.map((v) => ({ value: v, label: LOOKS[v].label, swatch: LOOKS[v].swatch }));

// How strong the visitor's Current is in each water: a lake barely moves, a river runs, a swamp stands.
export const CURRENT: Record<Version, number> = { forest: 0.3, lake: 0.14, river: 1.35, swamp: 0.04 };

const shade = (hex: string, k: number) => "#" + [1, 3, 5].map((o) => Math.round(Math.min(255, parseInt(hex.slice(o, o + 2), 16) * k)).toString(16).padStart(2, "0")).join("");
const looks = new WeakMap<Site, Look>();

// The look of the water at the dive site: its kind's colours, lit by the island's own sun where it stands in the sky
// (dim at dusk, moonlit at night), flowing the way the river runs.
export function siteLook(): Look {
  const s = site.current;
  const cached = looks.get(s);
  if (cached) return cached;
  const base = LOOKS[s.kind === "sea" ? "forest" : s.kind];
  const [sx, sz] = fromWorldDir(s.sun[0], s.sun[2]);
  const up = s.sun[1];
  const day = Math.min(1, Math.max(0.07, (up + 0.06) / 0.38));
  const elevation = (Math.asin(Math.min(1, Math.max(0.05, up))) * 180) / Math.PI;
  const [fx, fz] = fromWorldDir(s.flow[0], s.flow[1]);
  const run = Math.hypot(fx, fz);
  const look: Look = {
    ...base,
    bearing: (Math.atan2(sz, sx) * 180) / Math.PI,
    seen: Math.min(62, Math.max(24, elevation * 0.85)),
    power: base.power * day,
    shallow: shade(base.shallow, 0.16 + 0.84 * day),
    deep: shade(base.deep, 0.3 + 0.7 * day),
    caustics: base.caustics * Math.min(1, day * 1.3),
    shafts: base.shafts * day,
    current: run > 0.04 ? [(fx / run) * 0.05, (fz / run) * 0.05] : base.current
  };
  looks.set(s, look);
  return look;
}
