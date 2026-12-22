export type NoisePaletteStop = {
  pos: number;
  rgb: readonly [number, number, number];
};

export function createSeededPrng(seed = 0x51a9d311): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function modInt(n: number, period: number): number {
  const m = n % period;
  return m < 0 ? m + period : m;
}

/**
 * Tileable 2D value noise over [0, 1) UV space with periodic wrapping at `period`.
 */
export function tileableValueNoise(u: number, v: number, period: number, seed = 101): number {
  const p = Math.max(1, Math.round(period));
  const x = u * p;
  const y = v * p;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = smoothstep(x - x0);
  const ty = smoothstep(y - y0);

  const ix0 = modInt(x0, p);
  const iy0 = modInt(y0, p);
  const ix1 = modInt(x0 + 1, p);
  const iy1 = modInt(y0 + 1, p);

  const n00 = hash2D(ix0, iy0, seed);
  const n10 = hash2D(ix1, iy0, seed);
  const n01 = hash2D(ix0, iy1, seed);
  const n11 = hash2D(ix1, iy1, seed);

  return lerp(lerp(n00, n10, tx), lerp(n01, n11, tx), ty);
}

/**
 * Tileable Fractional Brownian Motion (FBM) returning normalized values in [0, 1].
 */
export function tileableFbm(
  u: number,
  v: number,
  basePeriod = 4,
  octaves = 4,
  seed = 17,
  persistence = 0.5
): number {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let period = Math.max(1, Math.round(basePeriod));

  for (let i = 0; i < octaves; i++) {
    sum += tileableValueNoise(u, v, period, seed + i * 7919) * amp;
    norm += amp;
    amp *= persistence;
    period *= 2;
  }

  return norm > 0 ? sum / norm : 0;
}

/**
 * Tileable ridged multifractal noise returning values in [0, 1]. Great for magma cracks, stone seams, lightning veins.
 */
export function tileableRidgedFbm(
  u: number,
  v: number,
  basePeriod = 4,
  octaves = 4,
  seed = 53
): number {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let period = Math.max(1, Math.round(basePeriod));

  for (let i = 0; i < octaves; i++) {
    const n = tileableValueNoise(u, v, period, seed + i * 6271);
    const ridge = 1 - Math.abs(n * 2 - 1);
    sum += ridge * ridge * amp;
    norm += amp;
    amp *= 0.52;
    period *= 2;
  }

  return norm > 0 ? sum / norm : 0;
}

/**
 * Tileable Voronoi cellular noise returning closest distance F1, second closest F2, and edge distance (F2 - F1).
 */
export function tileableVoronoi(
  u: number,
  v: number,
  cells = 6,
  seed = 313,
  jitter = 0.86
): { f1: number; f2: number; edge: number; cellHash: number } {
  const n = Math.max(2, Math.round(cells));
  const px = u * n;
  const py = v * n;
  const cx = Math.floor(px);
  const cy = Math.floor(py);

  let d1 = 999;
  let d2 = 999;
  let bestHash = 0;

  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const gx = cx + ox;
      const gy = cy + oy;
      const wx = modInt(gx, n);
      const wy = modInt(gy, n);
      const hx = hash2D(wx, wy, seed);
      const hy = hash2D(wx, wy, seed + 4999);
      const sx = gx + 0.5 + (hx - 0.5) * jitter;
      const sy = gy + 0.5 + (hy - 0.5) * jitter;
      const dx = sx - px;
      const dy = sy - py;
      const dist = Math.hypot(dx, dy);

      if (dist < d1) {
        d2 = d1;
        d1 = dist;
        bestHash = hx;
      } else if (dist < d2) {
        d2 = dist;
      }
    }
  }

  const f1 = Math.min(1, d1);
  const f2 = Math.min(1.5, d2);
  const edge = Math.max(0, Math.min(1, f2 - f1));
  return { f1, f2, edge, cellHash: bestHash };
}

export function sampleColorRamp(stops: readonly NoisePaletteStop[], t: number): [number, number, number] {
  if (stops.length === 0) return [255, 255, 255];
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped <= stops[0].pos) return [stops[0].rgb[0], stops[0].rgb[1], stops[0].rgb[2]];
  for (let i = 1; i < stops.length; i++) {
    if (clamped <= stops[i].pos) {
      const a = stops[i - 1];
      const b = stops[i];
      const span = Math.max(1e-5, b.pos - a.pos);
      const k = (clamped - a.pos) / span;
      return [
        Math.round(lerp(a.rgb[0], b.rgb[0], k)),
        Math.round(lerp(a.rgb[1], b.rgb[1], k)),
        Math.round(lerp(a.rgb[2], b.rgb[2], k)),
      ];
    }
  }
  const last = stops[stops.length - 1];
  return [last.rgb[0], last.rgb[1], last.rgb[2]];
}

export interface HeightmapPbrBuffers {
  height: Float32Array;
  normalRgba: Uint8ClampedArray;
  roughnessRgba: Uint8ClampedArray;
}

/**
 * Generates deterministic heightfield + tangent-space normal RGBA + roughness RGBA buffers.
 * Normal channels strictly use linear [0..255] tangent space (Z always pointing outward > 128).
 */
export function buildPbrMapsFromHeightField(
  size: number,
  heightFn: (u: number, v: number) => number,
  normalStrength = 2.4,
  roughMin = 0.25,
  roughMax = 0.92
): HeightmapPbrBuffers {
  const total = size * size;
  const height = new Float32Array(total);
  const normalRgba = new Uint8ClampedArray(total * 4);
  const roughnessRgba = new Uint8ClampedArray(total * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const val = heightFn(u, v);
      height[y * size + x] = Number.isFinite(val) ? Math.max(0, Math.min(1, val)) : 0;
    }
  }

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = height[y * size + xm];
      const hR = height[y * size + xp];
      const hU = height[ym * size + x];
      const hD = height[yp * size + x];

      let nx = (hL - hR) * normalStrength;
      let ny = (hU - hD) * normalStrength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      normalRgba[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      normalRgba[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalRgba[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalRgba[idx + 3] = 255;

      const hC = height[y * size + x];
      // Cavities tend to be rougher than polished peaks
      const rVal = Math.round((roughMax - (roughMax - roughMin) * hC) * 255);
      roughnessRgba[idx] = rVal;
      roughnessRgba[idx + 1] = rVal;
      roughnessRgba[idx + 2] = rVal;
      roughnessRgba[idx + 3] = 255;
    }
  }

  return { height, normalRgba, roughnessRgba };
}

export type ElementalSurfaceKind =
  | 'fire'
  | 'water'
  | 'ice'
  | 'earth'
  | 'wind'
  | 'void'
  | 'magma'
  | 'crystal'
  | 'stone'
  | 'wood';

const FIRE_PALETTE: readonly NoisePaletteStop[] = [
  { pos: 0.0, rgb: [42, 6, 4] },
  { pos: 0.28, rgb: [158, 22, 10] },
  { pos: 0.55, rgb: [242, 92, 16] },
  { pos: 0.8, rgb: [253, 198, 55] },
  { pos: 1.0, rgb: [255, 252, 232] },
];

const WATER_PALETTE: readonly NoisePaletteStop[] = [
  { pos: 0.0, rgb: [8, 48, 88] },
  { pos: 0.35, rgb: [12, 118, 184] },
  { pos: 0.72, rgb: [56, 189, 248] },
  { pos: 0.9, rgb: [186, 238, 255] },
  { pos: 1.0, rgb: [245, 253, 255] },
];

const ICE_PALETTE: readonly NoisePaletteStop[] = [
  { pos: 0.0, rgb: [20, 74, 122] },
  { pos: 0.38, rgb: [64, 158, 220] },
  { pos: 0.72, rgb: [158, 228, 252] },
  { pos: 1.0, rgb: [244, 252, 255] },
];

const EARTH_PALETTE: readonly NoisePaletteStop[] = [
  { pos: 0.0, rgb: [38, 28, 20] },
  { pos: 0.32, rgb: [84, 62, 42] },
  { pos: 0.68, rgb: [132, 108, 78] },
  { pos: 1.0, rgb: [186, 164, 128] },
];

const WIND_PALETTE: readonly NoisePaletteStop[] = [
  { pos: 0.0, rgb: [24, 114, 174] },
  { pos: 0.45, rgb: [108, 204, 246] },
  { pos: 0.8, rgb: [208, 244, 255] },
  { pos: 1.0, rgb: [255, 255, 255] },
];

const VOID_PALETTE: readonly NoisePaletteStop[] = [
  { pos: 0.0, rgb: [6, 2, 16] },
  { pos: 0.38, rgb: [44, 12, 92] },
  { pos: 0.72, rgb: [138, 58, 232] },
  { pos: 0.92, rgb: [216, 168, 255] },
  { pos: 1.0, rgb: [252, 242, 255] },
];

/**
 * Synthesizes a seamless RGBA texture buffer for any elemental or architectural surface.
 */
export function synthesizeSurfaceRgba(size: number, kind: ElementalSurfaceKind): Uint8ClampedArray {
  const data = new Uint8ClampedArray(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;

      if (kind === 'fire') {
        const warpU = u + (tileableFbm(u, v, 4, 3, 11) - 0.5) * 0.18;
        const warpV = v + (tileableFbm(u + 0.37, v + 0.19, 4, 3, 29) - 0.5) * 0.18;
        const ridge = tileableRidgedFbm(warpU, warpV, 5, 4, 41);
        const fbm = tileableFbm(warpU, warpV, 6, 4, 73);
        const heat = Math.min(1, ridge * 0.62 + fbm * 0.48);
        const [r, g, b] = sampleColorRamp(FIRE_PALETTE, heat);
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      } else if (kind === 'magma') {
        const warpU = u + (tileableFbm(u, v, 3, 3, 91) - 0.5) * 0.14;
        const warpV = v + (tileableFbm(u + 0.5, v + 0.25, 3, 3, 97) - 0.5) * 0.14;
        const vor = tileableVoronoi(warpU, warpV, 6, 107, 0.9);
        const crack = Math.max(0, 1 - vor.edge * 6.2);
        const ember = tileableRidgedFbm(u, v, 8, 3, 131) * 0.35;
        const crust = tileableFbm(u, v, 8, 3, 151);
        if (crack > 0.18) {
          const [r, g, b] = sampleColorRamp(FIRE_PALETTE, Math.min(1, crack * 1.1 + ember));
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
        } else {
          const shade = 16 + Math.round(crust * 26);
          data[idx] = shade + 10;
          data[idx + 1] = Math.round(shade * 0.7);
          data[idx + 2] = Math.round(shade * 0.65);
        }
        data[idx + 3] = 255;
      } else if (kind === 'water') {
        const warpU = u + (tileableFbm(u, v, 3, 3, 211) - 0.5) * 0.12;
        const warpV = v + (tileableFbm(u + 0.2, v + 0.6, 3, 3, 223) - 0.5) * 0.12;
        const vor1 = tileableVoronoi(warpU, warpV, 6, 239, 0.85);
        const vor2 = tileableVoronoi(warpU + 0.17, warpV + 0.31, 9, 251, 0.85);
        const caustic = Math.pow(Math.min(1, vor1.f1 * 0.72 + vor2.f1 * 0.45), 1.45);
        const shimmer = tileableFbm(u, v, 8, 3, 263) * 0.25;
        const [r, g, b] = sampleColorRamp(WATER_PALETTE, Math.min(1, caustic * 0.88 + shimmer));
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      } else if (kind === 'ice' || kind === 'crystal') {
        const vor = tileableVoronoi(u, v, kind === 'crystal' ? 7 : 6, 307, 0.92);
        const edgeGlow = Math.pow(Math.max(0, 1 - vor.edge * 4.5), 1.6);
        const facet = vor.cellHash * 0.45 + 0.28 + edgeGlow * 0.48;
        const frost = tileableRidgedFbm(u, v, 6, 3, 317) * 0.22;
        const [r, g, b] = sampleColorRamp(ICE_PALETTE, Math.min(1, facet + frost));
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      } else if (kind === 'earth' || kind === 'stone') {
        const base = tileableFbm(u, v, 6, 4, 401);
        const vor = tileableVoronoi(u, v, kind === 'stone' ? 6 : 5, 419, 0.82);
        const seam = Math.max(0, 1 - vor.edge * 7.5);
        const grit = tileableFbm(u, v, 16, 2, 431) * 0.16;
        const tone = Math.max(0, Math.min(1, base * 0.65 + vor.cellHash * 0.22 + grit - seam * 0.55));
        if (kind === 'stone') {
          const lum = 68 + Math.round(tone * 82);
          data[idx] = lum;
          data[idx + 1] = lum;
          data[idx + 2] = Math.max(0, lum - 6);
        } else {
          const [r, g, b] = sampleColorRamp(EARTH_PALETTE, tone);
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
        }
        data[idx + 3] = 255;
      } else if (kind === 'wind') {
        const streak = tileableFbm(u * 2, v * 0.5 + Math.sin(u * Math.PI * 2) * 0.08, 4, 4, 503);
        const ridge = tileableRidgedFbm(u, v * 0.5, 5, 3, 521);
        const t = Math.min(1, streak * 0.62 + ridge * 0.52);
        const [r, g, b] = sampleColorRamp(WIND_PALETTE, t);
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      } else if (kind === 'wood') {
        const grain = Math.sin((u * 14 + tileableFbm(u, v, 4, 3, 601) * 2.6) * Math.PI * 2) * 0.5 + 0.5;
        const fine = tileableFbm(u * 4, v, 8, 2, 613);
        const tone = grain * 0.72 + fine * 0.28;
        data[idx] = Math.round(lerp(56, 134, tone));
        data[idx + 1] = Math.round(lerp(33, 84, tone));
        data[idx + 2] = Math.round(lerp(18, 46, tone));
        data[idx + 3] = 255;
      } else {
        // void / arcane
        const dx = u - 0.5;
        const dy = v - 0.5;
        const dist = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx) / (Math.PI * 2) + dist * 0.75;
        const swirl = tileableRidgedFbm(ang, dist * 2, 6, 4, 701);
        const neb = tileableFbm(u, v, 5, 4, 719);
        const val = Math.min(1, swirl * 0.65 + neb * 0.45);
        const [r, g, b] = sampleColorRamp(VOID_PALETTE, val);
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }
  }

  return data;
}
