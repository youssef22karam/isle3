// The dive site: which water the forest stands in, and the shape of its bed.
//
// The scene was made for one sea floor at about y = 0 under a surface at y = 8.5. Here the surface stays where it is
// and the floor comes from the island: a grid of real water depths sampled round the point where the diver went in
// (the lake, river or wetland bed with its basins, pools and hummocks), so the floor rises to the banks and falls away
// into the deep, and everything rooted on it (floorAt) follows. Whatever grows up toward the surface is as long as the
// water over it is deep.

export type WaterKind = "sea" | "lake" | "river" | "swamp";

export type Site = {
  kind: WaterKind;
  name: string;
  // Where the eye's start lies in the island's world, and how the scene is turned in it (radians about y).
  vx: number;
  vz: number;
  phi: number;
  // Water depths in metres over a square of the world centred on (vx, vz), n by n, size metres wide.
  n: number;
  size: number;
  depths: Float32Array;
  // The way the water flows and the way to the sun, in the world's frame.
  flow: [number, number];
  sun: [number, number, number];
  seed: number;
  quality: string;
};

// The height of the surface, as in water.ts (kept apart from it so nothing here pulls the shaders in).
const TOP = 8.5;
// Where the eye starts, on the floor's plan, and the way it looks: the scene is composed round this.
export const EYE: [number, number] = [0.9, 7.6];
export const EYE_YAW = Math.atan2(-2, 6.1);

// How much deeper than the island says the water is drawn, so there is room to swim in a marsh or a stream.
const ROOM: Record<WaterKind, [number, number]> = { sea: [1, 0], lake: [1, 0], river: [1.1, 0.2], swamp: [1.2, 0.3] };

function fallback(kind: WaterKind): Site {
  const n = 48;
  const depths = new Float32Array(n * n);
  const deep = kind === "lake" ? 6.5 : kind === "river" ? 3.2 : kind === "swamp" ? 1.6 : 8;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1) - 0.5) * 120;
      const z = (j / (n - 1) - 0.5) * 120;
      depths[j * n + i] = deep * (0.8 + 0.25 * Math.sin(x * 0.11 + 1) * Math.cos(z * 0.09) + 0.12 * Math.sin(x * 0.3 - z * 0.23));
    }
  return { kind, name: "", vx: 0, vz: 0, phi: 0, n, size: 120, depths, flow: [1, 0.3], sun: [0.4, 0.7, -0.5], seed: 48271, quality: "balanced" };
}

export const site: { current: Site; made: Float32Array; cos: number; sin: number } = { current: fallback("sea"), made: new Float32Array(0), cos: 1, sin: 0 };

// Depths past a few metres are drawn in: the surface is 8.5 m up, and a lake 17 m deep still has its floor in sight.
const fit = (d: number) => (d <= 5 ? d : 5 + 4.4 * (1 - Math.exp(-(d - 5) / 5)));

export function setSite(next: Site) {
  site.current = next;
  site.cos = Math.cos(next.phi);
  site.sin = Math.sin(next.phi);
  const [gain, more] = ROOM[next.kind];
  const made = new Float32Array(next.depths.length);
  for (let i = 0; i < made.length; i++) {
    const d = next.depths[i];
    // Banks and dry land come up to just under the surface and no further.
    made[i] = d <= 0.2 ? Math.max(0.28, 0.28 + d * 0.1) : Math.max(0.3, fit(d * gain + more * Math.min(1, d)));
  }
  site.made = made;
}
setSite(site.current);

// From the scene's plan to the world's and back: the scene is turned by phi about the eye's start.
export function toWorld(x: number, z: number): [number, number] {
  const dx = x - EYE[0];
  const dz = z - EYE[1];
  return [site.current.vx + dx * site.cos + dz * site.sin, site.current.vz - dx * site.sin + dz * site.cos];
}
// A direction in the world's plan, as the scene sees it.
export function fromWorldDir(wx: number, wz: number): [number, number] {
  return [wx * site.cos - wz * site.sin, wx * site.sin + wz * site.cos];
}

const cubic = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

// The water over a point of the scene's plan, in metres, smooth between the grid's points.
export function depthAt(x: number, z: number) {
  const s = site.current;
  const made = site.made;
  const n = s.n;
  const dx = x - EYE[0];
  const dz = z - EYE[1];
  const wx = dx * site.cos + dz * site.sin;
  const wz = -dx * site.sin + dz * site.cos;
  const fx = Math.min(n - 2.001, Math.max(1, (wx / s.size + 0.5) * (n - 1)));
  const fz = Math.min(n - 2.001, Math.max(1, (wz / s.size + 0.5) * (n - 1)));
  const i = Math.floor(fx);
  const j = Math.floor(fz);
  const tx = fx - i;
  const tz = fz - j;
  let rows0 = 0;
  let rows1 = 0;
  let rows2 = 0;
  let rows3 = 0;
  for (let r = 0; r < 4; r++) {
    const o = (j - 1 + r) * n + i - 1;
    const v = cubic(made[o], made[o + 1], made[o + 2], made[o + 3], tx);
    if (r === 0) rows0 = v;
    else if (r === 1) rows1 = v;
    else if (r === 2) rows2 = v;
    else rows3 = v;
  }
  const d = cubic(rows0, rows1, rows2, rows3, tz);
  // The bed's own small heave: low swells and ripples of ground the island's grid is too coarse to carry.
  const heave = 0.22 * Math.sin(0.21 * x + 0.4) * Math.cos(0.17 * z - 0.2) + 0.12 * Math.sin(0.5 * x - 0.37 * z + 1.3) + 0.05 * Math.sin(1.3 * x + 0.9 * z);
  return Math.min(TOP + 1.2, Math.max(0.26, d + heave * Math.min(1, d * 0.5)));
}

// Where the floor is, for rooting things.
export function floorAt(x: number, z: number) {
  return TOP - depthAt(x, z);
}

// The swimmer: where the eye is and the way it looks, kept here so it outlives the scene being grown again further on.
export const swimmer = { x: EYE[0], y: 1, z: EYE[1], yaw: EYE_YAW, pitch: 0.12, depth: 0, water: 0, speed: 0 };

// What the hands are doing: a stick to swim by, up and down, and a turn of the head. Written by the controls on the
// page and the keys, read by the scene every frame.
export const swimInput = { x: 0, y: 0, rise: 0, lookX: 0, lookY: 0, fast: false };
