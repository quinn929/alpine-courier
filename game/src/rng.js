// Deterministic randomness and the smooth noise the mountains are made of. Nothing here touches
// Math.random: every shot, every ridge line and every ring sits in the same place on every run.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (edge0, edge1, x) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};
export const damp = (current, target, rate, dt) => lerp(current, target, 1 - Math.exp(-rate * dt));
export const rad = (deg) => (deg * Math.PI) / 180;
export const deg = (r) => (r * 180) / Math.PI;

/** A wrap that keeps an angle in (-π, π], for headings and bank readouts. */
export function wrapPi(a) {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x <= -Math.PI) x += Math.PI * 2;
  return x;
}

/** 2-D integer hash in [0, 1). Cheap enough to call a million times while building the ground. */
export function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

/** Value noise with smooth interpolation, seeded so every octave differs. */
export function valueNoise2(x, y, seed = 0) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = fade(xf);
  const v = fade(yf);
  const a = hash2(xi + seed * 7919, yi - seed * 104729);
  const b = hash2(xi + 1 + seed * 7919, yi - seed * 104729);
  const c = hash2(xi + seed * 7919, yi + 1 - seed * 104729);
  const d = hash2(xi + 1 + seed * 7919, yi + 1 - seed * 104729);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

/** Fractal sum of value noise, normalised to roughly [0, 1]. */
export function fbm2(x, y, octaves = 4, lacunarity = 2.03, gain = 0.5, seed = 0) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let fx = x;
  let fy = y;
  for (let i = 0; i < octaves; i += 1) {
    sum += amp * valueNoise2(fx, fy, seed + i * 17);
    norm += amp;
    amp *= gain;
    fx *= lacunarity;
    fy *= lacunarity;
  }
  return sum / norm;
}

/** Ridged noise: sharp crests, the shape alpine rock actually makes. */
export function ridged2(x, y, octaves = 4, seed = 0) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let fx = x;
  let fy = y;
  for (let i = 0; i < octaves; i += 1) {
    const n = 1 - Math.abs(valueNoise2(fx, fy, seed + i * 31) * 2 - 1);
    sum += amp * n * n;
    norm += amp;
    amp *= 0.52;
    fx *= 2.11;
    fy *= 2.07;
  }
  return sum / norm;
}

/** A small ordered random source for scattering trees: even, not clumped. */
export function scatter(seed, count, radius) {
  const rand = mulberry32(seed);
  const points = [];
  for (let i = 0; i < count; i += 1) {
    const angle = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * radius;
    points.push({ x: Math.cos(angle) * r, z: Math.sin(angle) * r, r: rand() });
  }
  return points;
}
