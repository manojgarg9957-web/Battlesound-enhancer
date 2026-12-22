import * as THREE from 'three';
import {
  buildPbrMapsFromHeightField,
  synthesizeSurfaceRgba,
  tileableFbm,
  tileableRidgedFbm,
  tileableVoronoi,
  type ElementalSurfaceKind,
} from './proceduralNoise';
import {
  createEnergyBeamMaterial as _createEnergyBeamMaterial,
  createFresnelPlasmaMaterial as _createFresnelPlasmaMaterial,
  updateAllShaderTimes,
} from './shaders';

const rnd = Math.random;

export function createProceduralSurfaceTexture(
  kind: ElementalSurfaceKind,
  size = 256,
  anisotropy = 8,
  repX = 1,
  repY = 1
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const rgba = synthesizeSurfaceRgba(size, kind);
  const img = new ImageData(new Uint8ClampedArray(rgba), size, size);
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repX, repY);
  t.anisotropy = anisotropy;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createProceduralPbrMaps(
  kind: 'stone' | 'wood' | 'earth' | 'ice',
  size = 256,
  repX = 1,
  repY = 1,
  anisotropy = 8
): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const { normalRgba, roughnessRgba } = buildPbrMapsFromHeightField(
    size,
    (u, v) => {
      if (kind === 'stone') {
        const vor = tileableVoronoi(u, v, 6, 419, 0.82);
        const seam = Math.max(0, 1 - vor.edge * 7.5);
        return Math.max(0, Math.min(1, tileableFbm(u, v, 6, 4, 401) * 0.65 + 0.25 - seam * 0.6));
      }
      if (kind === 'wood') {
        return Math.sin((u * 14 + tileableFbm(u, v, 4, 3, 601) * 2.6) * Math.PI * 2) * 0.35 + 0.5;
      }
      if (kind === 'ice') {
        const vor = tileableVoronoi(u, v, 6, 307, 0.92);
        return Math.min(1, vor.cellHash * 0.45 + 0.3 + Math.max(0, 1 - vor.edge * 4.5) * 0.3);
      }
      return tileableRidgedFbm(u, v, 6, 3, 191) * 0.7 + tileableFbm(u, v, 8, 3, 211) * 0.3;
    },
    kind === 'stone' ? 2.8 : 2.1,
    kind === 'ice' ? 0.08 : 0.45,
    kind === 'ice' ? 0.36 : 0.94
  );

  const mkDataTex = (buf: Uint8ClampedArray) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(buf), size, size), 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repX, repY);
    t.anisotropy = anisotropy;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.colorSpace = THREE.NoColorSpace;
    return t;
  };

  return { normalMap: mkDataTex(normalRgba), roughnessMap: mkDataTex(roughnessRgba) };
}

export function mkTex(
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  size = 256,
  anisotropy = 8,
  isColor = true
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

function mkRuneTex(draw: (ctx: CanvasRenderingContext2D, S: number) => void): THREE.CanvasTexture {
  return mkTex((x, actualSize) => {
    x.save();
    x.scale(actualSize / 256, actualSize / 256);
    x.shadowColor = 'rgba(255, 255, 255, 0.92)';
    x.shadowBlur = 9;
    draw(x, 256);
    // Crisp second core pass for razor-sharp rune edges + natural HDR bloom
    x.shadowColor = 'rgba(255, 255, 255, 0.55)';
    x.shadowBlur = 2.5;
    draw(x, 256);
    x.restore();
  }, 512, 8, true);
}

export function bumpGeo(g: THREE.BufferGeometry, amp: number, seed: number): THREE.BufferGeometry {
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(
      1 +
        amp *
          (Math.sin(v.x * 7 + seed) * Math.cos(v.y * 6 + seed * 2) +
            Math.sin(v.z * 8 + seed * 3)) *
          0.5
    );
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export function createNormalFromHeight(
  drawHeight: (ctx: CanvasRenderingContext2D, size: number) => void,
  size = 256,
  strength = 2.2,
  repX = 1,
  repY = 1,
  anisotropy = 8
): THREE.CanvasTexture {
  const hCanvas = document.createElement('canvas');
  hCanvas.width = hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;
  drawHeight(hCtx, size);
  const src = hCtx.getImageData(0, 0, size, size).data;

  const nCanvas = document.createElement('canvas');
  nCanvas.width = nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d')!;
  const out = nCtx.createImageData(size, size);
  const dst = out.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return src[(wy * size + wx) * 4] / 255;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dX;
      const ny = -dY;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const idx = (y * size + x) * 4;
      dst[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  nCtx.putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(nCanvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

export function createRoughnessTex(
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  size = 256,
  repX = 1,
  repY = 1,
  anisotropy = 8
): THREE.CanvasTexture {
  const tex = mkTex(draw, size, anisotropy, false);
  tex.repeat.set(repX, repY);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

export function createClothTex(
  base: string,
  c1: string,
  c2: string,
  rep: number,
  embroideryHex?: string
): THREE.CanvasTexture {
  const t = mkTex((x, S) => {
    const grad = x.createLinearGradient(0, 0, 0, S);
    grad.addColorStop(0, c2);
    grad.addColorStop(0.55, base);
    grad.addColorStop(1, c1);
    x.fillStyle = grad;
    x.fillRect(0, 0, S, S);

    // Rich dyed wool/velvet tonal mottling
    for (let i = 0; i < 1800; i++) {
      x.fillStyle = [c1, c2, base][i % 3];
      x.globalAlpha = 0.2;
      x.beginPath();
      x.arc(rnd() * S, rnd() * S, 3 + rnd() * 20, 0, 6.3);
      x.fill();
    }

    // Crisp woven warp & weft threads
    x.globalAlpha = 0.16;
    x.strokeStyle = '#000000';
    x.lineWidth = 1;
    for (let i = 0; i < S; i += 4) {
      x.beginPath();
      x.moveTo(i, 0);
      x.lineTo(i, S);
      x.stroke();
      x.beginPath();
      x.moveTo(0, i);
      x.lineTo(S, i);
      x.stroke();
    }

    // Diagonal twill sheen threads
    x.globalAlpha = 0.1;
    x.strokeStyle = '#ffffff';
    for (let i = -S; i < S * 2; i += 8) {
      x.beginPath();
      x.moveTo(i, 0);
      x.lineTo(i + S, S);
      x.stroke();
    }

    // Subtle vertical cloth drape shadow folds
    x.globalAlpha = 0.24;
    x.strokeStyle = c1;
    x.lineWidth = 3;
    for (let i = 0; i < 28; i++) {
      x.beginPath();
      const px = rnd() * S;
      const py = rnd() * S;
      x.moveTo(px, py);
      x.bezierCurveTo(px + 38, py + 70, px - 30, py + 150, px + 14, py + 240);
      x.stroke();
    }

    // Optional delicate filigree trim motifs subtly woven into the fabric
    if (embroideryHex) {
      x.globalAlpha = 0.42;
      x.strokeStyle = embroideryHex;
      x.lineWidth = 2;
      const step = S / 8;
      for (let gx = step * 0.5; gx < S; gx += step) {
        for (let gy = step * 0.5; gy < S; gy += step) {
          x.beginPath();
          x.moveTo(gx, gy - 12);
          x.lineTo(gx + 10, gy);
          x.lineTo(gx, gy + 12);
          x.lineTo(gx - 10, gy);
          x.closePath();
          x.stroke();
        }
      }
    }
    x.globalAlpha = 1;
  }, 512, 8);
  t.repeat.set(rep, rep);
  return t;
}

export function createLeatherTex(base: string, c1: string): THREE.CanvasTexture {
  return mkTex((x, S) => {
    const grad = x.createLinearGradient(0, 0, S, S);
    grad.addColorStop(0, base);
    grad.addColorStop(0.5, c1);
    grad.addColorStop(1, base);
    x.fillStyle = grad;
    x.fillRect(0, 0, S, S);

    // Organic pebbled hide grain & burnished wear
    for (let i = 0; i < 2200; i++) {
      x.fillStyle = [c1, base, '#00000044', '#ffffff14'][i % 4];
      x.globalAlpha = 0.25;
      x.beginPath();
      x.arc(rnd() * S, rnd() * S, 1.2 + rnd() * 6.5, 0, 6.3);
      x.fill();
    }

    // Scuff & crease grain lines
    x.globalAlpha = 0.22;
    x.strokeStyle = '#180e07';
    x.lineWidth = 1.4;
    for (let i = 0; i < 52; i++) {
      const y = rnd() * S;
      x.beginPath();
      x.moveTo(0, y);
      x.bezierCurveTo(S * 0.3, y + (rnd() - 0.5) * 18, S * 0.7, y + (rnd() - 0.5) * 18, S, y);
      x.stroke();
    }

    // Double edge saddle-stitching & brass rivets
    x.globalAlpha = 0.72;
    x.strokeStyle = '#e7d5ad';
    x.setLineDash([9, 7]);
    x.lineWidth = 2.4;
    [16, 26, S - 26, S - 16].forEach((yPos) => {
      x.beginPath();
      x.moveTo(0, yPos);
      x.lineTo(S, yPos);
      x.stroke();
    });
    x.setLineDash([]);
    for (let rx = 48; rx < S; rx += 96) {
      [21, S - 21].forEach((ry) => {
        x.fillStyle = '#d6b057';
        x.beginPath();
        x.arc(rx, ry, 3.8, 0, 6.3);
        x.fill();
      });
    }
    x.globalAlpha = 1;
  }, 512, 8);
}

let sharedClothNormal: THREE.CanvasTexture | null = null;
let sharedClothRough: THREE.CanvasTexture | null = null;
let sharedLeatherNormal: THREE.CanvasTexture | null = null;
let sharedLeatherRough: THREE.CanvasTexture | null = null;
let sharedStoneNormal: THREE.CanvasTexture | null = null;
let sharedStoneRough: THREE.CanvasTexture | null = null;
let sharedTileNormal: THREE.CanvasTexture | null = null;
let sharedDirtNormal: THREE.CanvasTexture | null = null;
let sharedWoodNormal: THREE.CanvasTexture | null = null;
let sharedSoftShadowTex: THREE.CanvasTexture | null = null;
const irisTexCache = new Map<string, THREE.CanvasTexture>();

export function getSharedClothMaps(rep = 2, anisotropy = 8): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  if (!sharedClothNormal) {
    sharedClothNormal = createNormalFromHeight(
      (ctx, S) => {
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, S, S);
        for (let y = 0; y < S; y += 4) {
          for (let x = 0; x < S; x += 4) {
            const odd = ((x >> 2) + (y >> 2)) & 1;
            const v = odd ? 168 : 96;
            ctx.fillStyle = `rgb(${v},${v},${v})`;
            ctx.fillRect(x, y, 3, 3);
          }
        }
        ctx.globalAlpha = 0.25;
        for (let i = 0; i < 30; i++) {
          const px = (i * 37) % S;
          const g = ctx.createLinearGradient(px, 0, px + 24, 0);
          g.addColorStop(0, '#555');
          g.addColorStop(0.5, '#bbb');
          g.addColorStop(1, '#555');
          ctx.fillStyle = g;
          ctx.fillRect(px, 0, 24, S);
        }
        ctx.globalAlpha = 1;
      },
      256,
      1.9,
      rep,
      rep,
      anisotropy
    );
  }
  if (!sharedClothRough) {
    sharedClothRough = createRoughnessTex(
      (ctx, S) => {
        ctx.fillStyle = '#cfcfcf';
        ctx.fillRect(0, 0, S, S);
        for (let i = 0; i < 600; i++) {
          const v = 185 + (i % 50);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.globalAlpha = 0.25;
          ctx.fillRect((i * 29) % S, (i * 53) % S, 6, 6);
        }
        ctx.globalAlpha = 1;
      },
      256,
      rep,
      rep,
      anisotropy
    );
  }
  return { normalMap: sharedClothNormal, roughnessMap: sharedClothRough };
}

export function getSharedLeatherMaps(anisotropy = 8): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  if (!sharedLeatherNormal) {
    sharedLeatherNormal = createNormalFromHeight(
      (ctx, S) => {
        ctx.fillStyle = '#888888';
        ctx.fillRect(0, 0, S, S);
        for (let i = 0; i < 1600; i++) {
          const px = (i * 73) % S;
          const py = (i * 131) % S;
          const r = 2 + (i % 4);
          ctx.fillStyle = i % 2 ? '#b4b4b4' : '#585858';
          ctx.beginPath();
          ctx.arc(px, py, r, 0, 6.3);
          ctx.fill();
        }
        ctx.strokeStyle = '#ececec';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([8, 6]);
        [14, S - 14].forEach((yPos) => {
          ctx.beginPath();
          ctx.moveTo(0, yPos);
          ctx.lineTo(S, yPos);
          ctx.stroke();
        });
        ctx.setLineDash([]);
      },
      256,
      2.6,
      1,
      1,
      anisotropy
    );
  }
  if (!sharedLeatherRough) {
    sharedLeatherRough = createRoughnessTex(
      (ctx, S) => {
        ctx.fillStyle = '#a0a0a0';
        ctx.fillRect(0, 0, S, S);
        for (let i = 0; i < 1200; i++) {
          const v = 128 + (i % 68);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect((i * 47) % S, (i * 89) % S, 4, 4);
        }
      },
      256,
      1,
      1,
      anisotropy
    );
  }
  return { normalMap: sharedLeatherNormal, roughnessMap: sharedLeatherRough };
}

export function getSharedArenaEnvironmentMaps(anisotropy = 8): {
  stoneNormal: THREE.CanvasTexture;
  stoneRough: THREE.CanvasTexture;
  tileNormal: THREE.CanvasTexture;
  dirtNormal: THREE.CanvasTexture;
  woodNormal: THREE.CanvasTexture;
} {
  if (!sharedStoneNormal) {
    sharedStoneNormal = createNormalFromHeight(
      (ctx, S) => {
        ctx.fillStyle = '#9c9c9c';
        ctx.fillRect(0, 0, S, S);
        for (let i = 0; i < 1600; i++) {
          const v = 110 + (i % 90);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.globalAlpha = 0.35;
          ctx.beginPath();
          ctx.arc((i * 97) % S, (i * 59) % S, 2 + (i % 7), 0, 6.3);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#242424';
        ctx.lineWidth = 5;
        const rows = 4;
        const rowH = S / rows;
        for (let r = 0; r <= rows; r++) {
          const y = r * rowH;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(S, y);
          ctx.stroke();
          if (r < rows) {
            const offset = r % 2 ? S / 4 : 0;
            for (let c = 0; c < 2; c++) {
              const vx = (c * (S / 2) + offset) % S;
              ctx.beginPath();
              ctx.moveTo(vx, y);
              ctx.lineTo(vx, y + rowH);
              ctx.stroke();
            }
          }
        }
      },
      256,
      2.8,
      1,
      1,
      anisotropy
    );
  }

  if (!sharedStoneRough) {
    sharedStoneRough = createRoughnessTex(
      (ctx, S) => {
        ctx.fillStyle = '#d4d4d4';
        ctx.fillRect(0, 0, S, S);
        for (let i = 0; i < 900; i++) {
          const v = 180 + (i % 65);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect((i * 53) % S, (i * 71) % S, 8, 8);
        }
      },
      256,
      1,
      1,
      anisotropy
    );
  }

  if (!sharedTileNormal) {
    sharedTileNormal = createNormalFromHeight(
      (ctx, S) => {
        ctx.fillStyle = '#a4a4a4';
        ctx.fillRect(0, 0, S, S);
        const n = 8;
        const w = S / n;
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            const v = 152 + ((r * 17 + c * 31) % 24);
            ctx.fillStyle = `rgb(${v},${v},${v})`;
            ctx.fillRect(c * w + 3, r * w + 3, w - 6, w - 6);
            ctx.strokeStyle = '#323232';
            ctx.lineWidth = 3;
            ctx.strokeRect(c * w + 1, r * w + 1, w - 2, w - 2);
          }
        }
      },
      256,
      2.5,
      24,
      24,
      anisotropy
    );
  }

  if (!sharedDirtNormal) {
    sharedDirtNormal = createNormalFromHeight(
      (ctx, S) => {
        ctx.fillStyle = '#8a8a8a';
        ctx.fillRect(0, 0, S, S);
        for (let i = 0; i < 2400; i++) {
          const v = 90 + (i % 105);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.globalAlpha = 0.35;
          ctx.beginPath();
          ctx.arc((i * 83) % S, (i * 41) % S, 1.5 + (i % 5), 0, 6.3);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      },
      256,
      2.1,
      7,
      7,
      anisotropy
    );
  }

  if (!sharedWoodNormal) {
    sharedWoodNormal = createNormalFromHeight(
      (ctx, S) => {
        ctx.fillStyle = '#888888';
        ctx.fillRect(0, 0, S, S);
        for (let i = 0; i < 80; i++) {
          const px = (i * 19) % S;
          ctx.strokeStyle = i % 2 ? '#b8b8b8' : '#4a4a4a';
          ctx.lineWidth = 2 + (i % 3);
          ctx.beginPath();
          ctx.moveTo(px, 0);
          ctx.bezierCurveTo(px + 12, S * 0.3, px - 12, S * 0.7, px + 4, S);
          ctx.stroke();
        }
      },
      256,
      2.0,
      1,
      1,
      anisotropy
    );
  }

  return {
    stoneNormal: sharedStoneNormal,
    stoneRough: sharedStoneRough,
    tileNormal: sharedTileNormal,
    dirtNormal: sharedDirtNormal,
    woodNormal: sharedWoodNormal,
  };
}

export function getIrisTexture(irisHex: number, anisotropy = 8): THREE.CanvasTexture {
  const key = irisHex.toString(16);
  const cached = irisTexCache.get(key);
  if (cached) return cached;

  const base = new THREE.Color(irisHex);
  const darkLimbal = base.clone().multiplyScalar(0.28);
  const brightFibers = base.clone().lerp(new THREE.Color(0xffffff), 0.36);

  const tex = mkTex((ctx, S) => {
    const c = S / 2;
    const g = ctx.createRadialGradient(c, c, S * 0.06, c, c, S * 0.49);
    g.addColorStop(0, '#07070c');
    g.addColorStop(0.24, '#07070c');
    g.addColorStop(0.32, '#' + brightFibers.getHexString());
    g.addColorStop(0.66, '#' + base.getHexString());
    g.addColorStop(0.92, '#' + darkLimbal.getHexString());
    g.addColorStop(1, '#090910');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);

    ctx.lineWidth = 1.6;
    for (let k = 0; k < 44; k++) {
      const a = (k / 44) * Math.PI * 2;
      ctx.strokeStyle = k % 2 === 0 ? '#' + brightFibers.getHexString() : '#' + darkLimbal.getHexString();
      ctx.globalAlpha = 0.36;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * S * 0.16, c + Math.sin(a) * S * 0.16);
      ctx.lineTo(c + Math.cos(a) * S * 0.43, c + Math.sin(a) * S * 0.43);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }, 128, anisotropy, true);
  irisTexCache.set(key, tex);
  return tex;
}

export function getSoftShadowTexture(anisotropy = 8): THREE.CanvasTexture {
  if (sharedSoftShadowTex) return sharedSoftShadowTex;
  sharedSoftShadowTex = mkTex((ctx, S) => {
    const c = S / 2;
    const g = ctx.createRadialGradient(c, c, S * 0.06, c, c, S * 0.48);
    g.addColorStop(0, 'rgba(10, 12, 18, 0.56)');
    g.addColorStop(0.45, 'rgba(12, 14, 20, 0.32)');
    g.addColorStop(0.8, 'rgba(14, 16, 22, 0.10)');
    g.addColorStop(1, 'rgba(14, 16, 22, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
  }, 128, anisotropy, true);
  return sharedSoftShadowTex;
}

export interface SpellCircleSpec {
  o: number;
  c1: number;
  c2: number;
  s: number;
  r1: number;
  r2: number;
  i: number;
}

export const MAGIC_CIRCLE_SPECS: Record<string, SpellCircleSpec> = {
  'Fireball': { o: 0, c1: 0xff5a1f, c2: 0xffd36b, s: 1.5, r1: 1.8, r2: -2.4, i: 0.62 },
  'Smoke screen': { o: 1, c1: 0x8a9098, c2: 0xd0d6dc, s: 1.9, r1: 0.5, r2: -0.8, i: 0.7 },
  'Steam attack': { o: 2, c1: 0xcfe6f5, c2: 0xffffff, s: 1.6, r1: 0.9, r2: -1.4, i: 0.6 },
  'Mud attack': { o: 3, c1: 0x8a6a45, c2: 0xd9b78e, s: 1.5, r1: 0.7, r2: -0.7, i: 0.65 },
  'Wind dash': { o: 4, c1: 0x8fd3ff, c2: 0xe8f8ff, s: 1.8, r1: 2.6, r2: -3.4, i: 0.6 },
  'Stone pillar': { o: 5, c1: 0xc9b98a, c2: 0xf0e6bc, s: 1.5, r1: 0.4, r2: -0.4, i: 0.68 },
  'Tree root attack': { o: 6, c1: 0x4fa04a, c2: 0xa8e070, s: 1.7, r1: 0.6, r2: -1, i: 0.62 },
  'Ice spike': { o: 7, c1: 0x7cc8ee, c2: 0xeafaff, s: 1.6, r1: -0.5, r2: 1.2, i: 0.6 },
  'Fire dragon': { o: 8, c1: 0xff8a1a, c2: 0xffd25a, s: 2.0, r1: 1.2, r2: -1.6, i: 0.6 },
  'Rock drill': { o: 9, c1: 0xb98a4a, c2: 0xe0c58a, s: 1.4, r1: 3, r2: -5, i: 0.55 },
  'Lightning strike': { o: 10, c1: 0xfff3a0, c2: 0x9fd0ff, s: 1.7, r1: -2, r2: 2.5, i: 0.62 },
  'Wind burst': { o: 11, c1: 0xcfefff, c2: 0xffffff, s: 2.0, r1: 1.5, r2: -2.2, i: 0.6 },
  'Spike field': { o: 12, c1: 0xc9a46a, c2: 0xe8d8a0, s: 1.6, r1: 0.8, r2: -0.8, i: 0.66 },
  'Grave hands': { o: 13, c1: 0x7a3fd0, c2: 0xc8a0ff, s: 1.7, r1: -0.6, r2: 1.1, i: 0.62 },
  'Flame tornado': { o: 14, c1: 0xff6a1a, c2: 0xffd25a, s: 1.8, r1: 2.2, r2: -3, i: 0.6 },
  'Crystal barrier': { o: 15, c1: 0x2ecc71, c2: 0xb8ffd8, s: 1.7, r1: 0.7, r2: -0.9, i: 0.64 },
  'Small black hole': { o: 16, c1: 0x7a3fd0, c2: 0xffb060, s: 1.5, r1: -1.5, r2: 2.2, i: 0.6 },
  'Radiant beam': { o: 17, c1: 0xfff3b0, c2: 0xfffde8, s: 1.8, r1: 1, r2: -1.4, i: 0.62 },
  'Shadow blink': { o: 18, c1: 0x6d28d9, c2: 0xc4b5fd, s: 1.55, r1: -2.4, r2: 3.2, i: 0.62 },
  'Solar flare': { o: 19, c1: 0xf97316, c2: 0xfde047, s: 1.75, r1: 1.4, r2: -2.0, i: 0.65 },
  'Sunburst': { o: 20, c1: 0xf59e0b, c2: 0xfef08a, s: 1.9, r1: 2.0, r2: -2.6, i: 0.64 },
  'Skylaunch': { o: 21, c1: 0x38bdf8, c2: 0xfde68a, s: 1.8, r1: 2.8, r2: -3.4, i: 0.62 },
  'Soul drain': { o: 22, c1: 0x14b8a6, c2: 0xc084fc, s: 1.65, r1: -1.3, r2: 1.8, i: 0.62 },
  'Gate of blades': { o: 23, c1: 0xf59e0b, c2: 0xfef08a, s: 2.15, r1: 1.8, r2: -2.4, i: 0.66 },
  'Shadow clone': { o: 24, c1: 0x6d28d9, c2: 0xc084fc, s: 1.85, r1: -1.6, r2: 2.2, i: 0.62 },
  'Stone shot': { o: 25, c1: 0xa3784a, c2: 0xd6c7a9, s: 1.55, r1: 2.2, r2: -2.8, i: 0.64 },
  'Void gale': { o: 26, c1: 0x6d28d9, c2: 0x93e5ff, s: 1.8, r1: 2.5, r2: -3.2, i: 0.62 },
  'Cleave': { o: 27, c1: 0xef4444, c2: 0xfef2f2, s: 2.1, r1: -3.2, r2: 4.0, i: 0.68 },
  'Water orb': { o: 28, c1: 0x0284c7, c2: 0xbae6fd, s: 1.65, r1: 1.4, r2: -2.0, i: 0.64 },
  'Meteor shower': { o: 29, c1: 0xea580c, c2: 0xfde047, s: 2.2, r1: 2.5, r2: -3.2, i: 0.68 },
  'Chain lightning': { o: 30, c1: 0xfacc15, c2: 0x38bdf8, s: 2.1, r1: -3.0, r2: 3.5, i: 0.66 },
  'Tsunami wave': { o: 31, c1: 0x0284c7, c2: 0x7dd3fc, s: 2.15, r1: 1.8, r2: -2.6, i: 0.66 },
  'Supernova': { o: 32, c1: 0xfde047, c2: 0xffffff, s: 2.3, r1: 3.2, r2: -4.0, i: 0.7 },
  'Abyssal chains': { o: 33, c1: 0x9333ea, c2: 0xe9d5ff, s: 1.9, r1: -1.4, r2: 2.1, i: 0.64 },
  'Time dilation': { o: 34, c1: 0x38bdf8, c2: 0xfde047, s: 2.05, r1: 0.85, r2: -1.35, i: 0.65 },
  'Gravity slam': { o: 35, c1: 0x7c3aed, c2: 0xd6c7a9, s: 1.95, r1: -2.0, r2: 2.6, i: 0.65 },
  'Arcane siphon': { o: 36, c1: 0x14b8a6, c2: 0xc084fc, s: 1.85, r1: 1.8, r2: -2.4, i: 0.64 },
  'Echo casting': { o: 24, c1: 0xc084fc, c2: 0xfde047, s: 2.0, r1: -2.2, r2: 3.1, i: 0.66 },
  'Void cataclysm': { o: 37, c1: 0xdc2626, c2: 0x7c3aed, s: 2.35, r1: -2.8, r2: 3.6, i: 0.72 },
  'Dark orb': { o: 38, c1: 0x6d28d9, c2: 0xc084fc, s: 1.55, r1: -2.2, r2: 2.8, i: 0.64 },
  'Inferno Drive': { o: 39, c1: 0xff4500, c2: 0xfef08a, s: 2.55, r1: 3.4, r2: -4.2, i: 0.72 },
  'Leviathan Abyss': { o: 40, c1: 0x0284c7, c2: 0x67e8f9, s: 2.55, r1: -2.4, r2: 3.2, i: 0.72 },
  'Tectonic Titan': { o: 41, c1: 0xd97706, c2: 0xfde68a, s: 2.55, r1: 1.4, r2: -2.1, i: 0.72 },
  'Tempest Oblivion': { o: 42, c1: 0x06b6d4, c2: 0xe0f2fe, s: 2.5, r1: 4.0, r2: -5.2, i: 0.7 },
  'Seraphic Judgment': { o: 43, c1: 0xfef08a, c2: 0xffffff, s: 2.65, r1: 1.8, r2: -2.6, i: 0.74 },
  'Eclipse Requiem': { o: 44, c1: 0x7c3aed, c2: 0xf43f5e, s: 2.55, r1: -2.6, r2: 3.4, i: 0.72 },
  'Primordial Rift': { o: 45, c1: 0xec4899, c2: 0x38bdf8, s: 2.6, r1: -3.2, r2: 4.1, i: 0.72 },
  'Astral Convergence': { o: 46, c1: 0x38bdf8, c2: 0xfde047, s: 2.55, r1: 2.8, r2: -3.6, i: 0.72 },
  'Crimson Hellfire Meteor': { o: 47, c1: 0xdc2626, c2: 0xfb923c, s: 2.65, r1: 2.6, r2: -3.4, i: 0.74 },
  'Frozen Void Prison': { o: 48, c1: 0x6366f1, c2: 0xbae6fd, s: 2.5, r1: -1.8, r2: 2.6, i: 0.72 },
  'Thunderstorm Monolith': { o: 49, c1: 0xfacc15, c2: 0x60a5fa, s: 2.55, r1: -3.4, r2: 4.4, i: 0.72 },
  'Solar Cataclysm': { o: 50, c1: 0xfbbf24, c2: 0xff5500, s: 2.6, r1: 3.2, r2: -4.0, i: 0.74 },
  'Maelstrom Calamity': { o: 51, c1: 0x14b8a6, c2: 0xfb923c, s: 2.55, r1: 3.6, r2: -4.6, i: 0.72 },
  'Abyssal Gatekeeper': { o: 52, c1: 0x9333ea, c2: 0xe9d5ff, s: 2.6, r1: -1.9, r2: 2.8, i: 0.72 },
  'Chrono Collapse': { o: 53, c1: 0xc084fc, c2: 0xfde047, s: 2.65, r1: 1.5, r2: -2.4, i: 0.74 },
  'Magma Colossus': { o: 54, c1: 0xf97316, c2: 0xfef08a, s: 2.6, r1: 2.1, r2: -2.9, i: 0.72 },
  'Frostfang Cataclysm': { o: 55, c1: 0x7dd3fc, c2: 0xe0f2fe, s: 2.55, r1: -2.5, r2: 3.3, i: 0.72 },
  'Judgment of the Thousand Swords': { o: 56, c1: 0xfde047, c2: 0xfffbeb, s: 2.75, r1: 2.4, r2: -3.2, i: 0.75 },
  'Bloodmoon Oblivion': { o: 57, c1: 0xe11d48, c2: 0xc084fc, s: 2.6, r1: -2.2, r2: 3.1, i: 0.74 },
  'Stormcrown Singularity': { o: 58, c1: 0x818cf8, c2: 0xfde047, s: 2.7, r1: 3.8, r2: -4.8, i: 0.75 },
  'Meteoric': { o: 59, c1: 0xa855f7, c2: 0xf5d0fe, s: 2.75, r1: 4.4, r2: -5.6, i: 0.75 },
  'Ritual of the Pyre': { o: 19, c1: 0xf97316, c2: 0xfef08a, s: 2.45, r1: 2.2, r2: -3.0, i: 0.72 },
  'Ritual of the Tides': { o: 31, c1: 0x0ea5e9, c2: 0xbae6fd, s: 2.45, r1: 1.6, r2: -2.4, i: 0.7 },
  'Ritual of the Bastion': { o: 5, c1: 0xd97706, c2: 0xfde68a, s: 2.45, r1: 1.2, r2: -1.8, i: 0.72 },
  'Ritual of the Gale': { o: 42, c1: 0x38bdf8, c2: 0xf0f9ff, s: 2.45, r1: 3.2, r2: -4.2, i: 0.7 },
  'Ritual of Dawn': { o: 43, c1: 0xfde047, c2: 0xffffff, s: 2.55, r1: 2.0, r2: -2.8, i: 0.74 },
  'Ritual of the Eclipse': { o: 44, c1: 0x9333ea, c2: 0xf43f5e, s: 2.45, r1: -2.4, r2: 3.2, i: 0.72 },
  'Magma Proximity Mines': { o: 19, c1: 0xf97316, c2: 0xfde047, s: 1.75, r1: 1.4, r2: -2.0, i: 0.65 },
  'Dimensional Swap': { o: 34, c1: 0xc084fc, c2: 0xfde047, s: 1.85, r1: -2.2, r2: 3.0, i: 0.66 },
  'Returning Void Chakram': { o: 26, c1: 0x2dd4bf, c2: 0xa855f7, s: 1.8, r1: 3.2, r2: -3.8, i: 0.64 },
};

const MTX: Record<string, THREE.CanvasTexture> = {};
const OTX: Record<number, THREE.CanvasTexture> = {};
const CTX: Record<string, THREE.CanvasTexture> = {};
const BTX: Record<number, THREE.CanvasTexture> = {};

export function mcTex(name: string): THREE.CanvasTexture {
  if (MTX[name]) return MTX[name];
  return (MTX[name] = mkRuneTex((x, S) => {
    const c = S / 2;
    const P = Math.PI;
    x.clearRect(0, 0, S, S);
    x.strokeStyle = '#fff';
    x.fillStyle = '#fff';
    x.lineWidth = 3;
    x.lineCap = 'round';
    x.lineJoin = 'round';

    const poly = (n: number, r: number, rot: number) => {
      x.beginPath();
      for (let i = 0; i <= n; i++) {
        const a = rot + (i / n) * 2 * P;
        x.lineTo(c + Math.cos(a) * r * S, c + Math.sin(a) * r * S);
      }
      x.stroke();
    };
    const circ = (r: number, w?: number, dash?: number[]) => {
      x.lineWidth = w || 3;
      x.setLineDash(dash || []);
      x.beginPath();
      x.arc(c, c, r * S, 0, 2 * P);
      x.stroke();
      x.setLineDash([]);
    };
    const ln = (a: number, r0: number, r1: number) => {
      x.beginPath();
      x.moveTo(c + Math.cos(a) * r0 * S, c + Math.sin(a) * r0 * S);
      x.lineTo(c + Math.cos(a) * r1 * S, c + Math.sin(a) * r1 * S);
      x.stroke();
    };
    const dot = (a: number, r: number, s: number) => {
      x.beginPath();
      x.arc(c + Math.cos(a) * r * S, c + Math.sin(a) * r * S, s, 0, 2 * P);
      x.fill();
    };

    if (name === 'Fireball') {
      poly(3, 0.34, -P / 2);
      poly(3, 0.34, P / 2);
      circ(0.12, 3);
      for (let k = 0; k < 6; k++) ln((k * P) / 3, 0.16, 0.24);
    } else if (name === 'Smoke screen') {
      circ(0.34, 3, [2, 10]);
      circ(0.25, 3, [2, 8]);
      circ(0.16, 3, [2, 6]);
      for (let k = 0; k < 8; k++) dot((k * P) / 4, 0.08, 3);
    } else if (name === 'Steam attack') {
      for (let j = -2; j <= 2; j++) {
        x.beginPath();
        for (let i = 0; i <= 40; i++) {
          const px = c + (i / 40 - 0.5) * S * 0.62;
          const py = c + j * S * 0.09 + Math.sin(i * 0.5 + j) * S * 0.03;
          x.lineTo(px, py);
        }
        x.stroke();
      }
    } else if (name === 'Mud attack') {
      poly(6, 0.34, 0);
      poly(6, 0.22, P / 6);
      for (let k = 0; k < 6; k++) dot((k * P) / 3, 0.34, 5);
    } else if (name === 'Wind dash') {
      for (let k = 0; k < 3; k++) {
        const a0 = k * 2.1;
        x.beginPath();
        x.arc(c, c, 0.28 * S, a0, a0 + 1.6);
        x.stroke();
        const a1 = a0 + 1.6;
        ln(a1 + 0.3, 0.24, 0.32);
        ln(a1 - 0.3, 0.24, 0.32);
      }
    } else if (name === 'Stone pillar') {
      poly(4, 0.36, P / 4);
      poly(4, 0.36, 0);
      ln(0, 0.1, 0.34);
      ln(P / 2, 0.1, 0.34);
      ln(P, 0.1, 0.34);
      ln((3 * P) / 2, 0.1, 0.34);
    } else if (name === 'Tree root attack') {
      circ(0.39, 2.5);
      circ(0.24, 1.8);
      for (let k = 0; k < 6; k++) {
        const a = -P / 2 + (k * P) / 3;
        x.beginPath();
        x.moveTo(c + Math.cos(a) * 0.08 * S, c + Math.sin(a) * 0.08 * S);
        x.quadraticCurveTo(
          c + Math.cos(a + 0.35) * 0.24 * S,
          c + Math.sin(a + 0.35) * 0.24 * S,
          c + Math.cos(a + 0.08) * 0.38 * S,
          c + Math.sin(a + 0.08) * 0.38 * S
        );
        x.stroke();
        ln(a + 0.22, 0.21, 0.31);
        ln(a - 0.12, 0.24, 0.33);
        dot(a + 0.08, 0.38, 3.2);
      }
      circ(0.08, 3);
      dot(0, 0, 4.5);
    } else if (name === 'Ice spike') {
      for (let k = 0; k < 6; k++) {
        const a = (k * P) / 3;
        ln(a, 0, 0.34);
        ln(a + 0.6, 0.2, 0.3);
        ln(a - 0.6, 0.2, 0.3);
        ln(a + 0.6, 0.28, 0.34);
      }
      circ(0.38, 2);
    } else if (name === 'Fire dragon') {
      x.beginPath();
      for (let k = 0; k <= 5; k++) {
        const a = -P / 2 + (k * 4 * P) / 5;
        x.lineTo(c + Math.cos(a) * 0.34 * S, c + Math.sin(a) * 0.34 * S);
      }
      x.stroke();
      circ(0.14, 3);
      for (let k = 0; k < 5; k++) dot(-P / 2 + (k * 2 * P) / 5, 0.34, 4);
    } else if (name === 'Rock drill') {
      x.beginPath();
      for (let t = 0; t <= 4 * P; t += 0.1) {
        const r = (t / (4 * P)) * 0.36;
        x.lineTo(c + Math.cos(t) * r * S, c + Math.sin(t) * r * S);
      }
      x.stroke();
    } else if (name === 'Lightning strike') {
      for (let k = 0; k < 8; k++) {
        const a = (k * P) / 4;
        x.beginPath();
        x.moveTo(c, c);
        for (let j = 1; j <= 5; j++) {
          const r = j * 0.07;
          const o = (j % 2 ? 1 : -1) * 0.03;
          x.lineTo(
            c + Math.cos(a) * r * S - Math.sin(a) * o * S,
            c + Math.sin(a) * r * S + Math.cos(a) * o * S
          );
        }
        x.stroke();
      }
    } else if (name === 'Wind burst') {
      [0.12, 0.22, 0.32].forEach((r, i) => {
        x.beginPath();
        x.arc(c, c, r * S, i, i + 4.2);
        x.stroke();
      });
    } else if (name === 'Spike field') {
      for (let k = 0; k < 12; k++) {
        const a = (k * P) / 6;
        x.beginPath();
        x.moveTo(c + Math.cos(a - 0.12) * 0.26 * S, c + Math.sin(a - 0.12) * 0.26 * S);
        x.lineTo(c + Math.cos(a) * 0.38 * S, c + Math.sin(a) * 0.38 * S);
        x.lineTo(c + Math.cos(a + 0.12) * 0.26 * S, c + Math.sin(a + 0.12) * 0.26 * S);
        x.stroke();
      }
      circ(0.26, 3);
    } else if (name === 'Grave hands') {
      circ(0.39, 2.5);
      circ(0.21, 2.5);
      dot(0, 0, 5);
      for (let k = 0; k < 5; k++) {
        const a = (k * 2 * P) / 5 - P / 2;
        x.beginPath();
        x.moveTo(c + Math.cos(a - 0.14) * 0.19 * S, c + Math.sin(a - 0.14) * 0.19 * S);
        x.quadraticCurveTo(
          c + Math.cos(a + 0.08) * 0.29 * S,
          c + Math.sin(a + 0.08) * 0.29 * S,
          c + Math.cos(a) * 0.37 * S,
          c + Math.sin(a) * 0.37 * S
        );
        x.stroke();
        ln(a + P / 5, 0.21, 0.32);
        dot(a, 0.37, 3.8);
      }
      circ(0.11, 2, [4, 4]);
    } else if (name === 'Flame tornado') {
      // Twin-arm swirling cyclone seal with outer flame barbs
      for (let arm = 0; arm < 2; arm++) {
        const phase = arm * P;
        x.beginPath();
        for (let t = 0; t <= 4.4 * P; t += 0.08) {
          const frac = t / (4.4 * P);
          const r = 0.05 + frac * 0.31;
          const px = c + Math.cos(t + phase) * r * S;
          const py = c + Math.sin(t + phase) * r * S;
          if (t === 0) x.moveTo(px, py);
          else x.lineTo(px, py);
        }
        x.stroke();
      }
      circ(0.37, 2, [6, 5]);
      for (let k = 0; k < 8; k++) {
        const a = (k * P) / 4;
        ln(a, 0.31, 0.42);
        dot(a + P / 16, 0.37, 3.8);
      }
    } else if (name === 'Small black hole') {
      circ(0.39, 2);
      circ(0.24, 2, [6, 5]);
      // Twin opposing relativistic spiral inflow arms
      for (let arm = 0; arm < 2; arm++) {
        const ph = arm * P;
        x.beginPath();
        for (let t = 0; t <= 4.4 * P; t += 0.08) {
          const r = (1 - t / (4.4 * P)) * 0.34 + 0.06;
          const px = c + Math.cos(t + ph) * r * S;
          const py = c + Math.sin(t + ph) * r * S;
          if (t === 0) x.moveTo(px, py);
          else x.lineTo(px, py);
        }
        x.stroke();
      }
      // Diagonal accretion ellipse
      x.save();
      x.translate(c, c);
      x.rotate(-0.42);
      x.beginPath();
      x.ellipse(0, 0, 0.38 * S, 0.13 * S, 0, 0, 2 * P);
      x.stroke();
      x.restore();
      // Event horizon void core + outer lensing nodes
      x.beginPath();
      x.arc(c, c, 0.085 * S, 0, 2 * P);
      x.fill();
      for (let k = 0; k < 6; k++) dot((k * P) / 3, 0.38, 3.6);
    } else if (name === 'Radiant beam') {
      for (let k = 0; k < 8; k++) {
        ln((k * P) / 4, 0.08, 0.36);
        ln((k * P) / 4 + P / 8, 0.2, 0.3);
      }
      circ(0.1, 3);
      circ(0.2, 2, [2, 6]);
    } else if (name === 'Crystal barrier') {
      poly(6, 0.36, 0);
      poly(6, 0.2, P / 6);
      for (let k = 0; k < 6; k++) ln((k * P) / 3, 0.2, 0.36);
      circ(0.1, 3);
    } else if (name === 'Shadow blink') {
      for (let k = 0; k < 2; k++) {
        x.beginPath();
        x.arc(c + (k ? 0.08 : -0.08) * S, c, 0.24 * S, k ? -1.1 : P - 1.1, k ? 1.1 : P + 1.1);
        x.stroke();
      }
      poly(4, 0.32, 0);
      dot(0, 0, 5);
    } else if (name === 'Solar flare') {
      circ(0.22, 4);
      for (let k = 0; k < 12; k++) {
        const a = (k * P) / 6;
        ln(a, 0.24, k % 2 ? 0.38 : 0.31);
      }
      poly(6, 0.15, 0);
    } else if (name === 'Sunburst') {
      poly(8, 0.34, 0);
      poly(8, 0.24, P / 8);
      for (let k = 0; k < 8; k++) ln((k * P) / 4, 0.1, 0.38);
      circ(0.1, 3);
    } else if (name === 'Skylaunch') {
      // Celestial winged cyclone seal with radiant starburst core & ascending lift chevrons
      circ(0.37, 2, [7, 5]);
      circ(0.24, 1.5);
      for (let k = 0; k < 4; k++) {
        const a0 = (k * P) / 2;
        x.beginPath();
        x.arc(c, c, 0.31 * S, a0, a0 + 0.92);
        x.stroke();
        ln(a0 + 0.25, 0.08, 0.41);
      }
      for (let k = 0; k < 8; k++) {
        const a = (k * P) / 4;
        ln(a, 0.06, k % 2 === 0 ? 0.2 : 0.14);
        dot(a, 0.37, k % 2 === 0 ? 4.2 : 2.6);
      }
      // Central twin upward launch chevrons
      [
        [[c - 0.12 * S, c + 0.04 * S], [c, c - 0.14 * S], [c + 0.12 * S, c + 0.04 * S]],
        [[c - 0.08 * S, c + 0.15 * S], [c, c + 0.02 * S], [c + 0.08 * S, c + 0.15 * S]],
      ].forEach((pts) => {
        x.beginPath();
        x.moveTo(pts[0][0], pts[0][1]);
        x.lineTo(pts[1][0], pts[1][1]);
        x.lineTo(pts[2][0], pts[2][1]);
        x.stroke();
      });
    } else if (name === 'Soul drain') {
      x.beginPath();
      for (let t = 0; t <= 4 * P; t += 0.12) {
        const r = (1 - t / (4 * P)) * 0.32 + 0.05;
        x.lineTo(c + Math.cos(t) * r * S, c + Math.sin(t) * r * S);
      }
      x.stroke();
      circ(0.36, 2, [4, 6]);
      for (let k = 0; k < 4; k++) dot((k * P) / 2, 0.24, 4);
    } else if (name === 'Gate of blades') {
      poly(8, 0.36, 0);
      poly(8, 0.26, P / 8);
      for (let k = 0; k < 4; k++) {
        const a = (k * P) / 2 + P / 4;
        ln(a, -0.34, 0.34);
        const gx = c + Math.cos(a) * -0.18 * S;
        const gy = c + Math.sin(a) * -0.18 * S;
        x.beginPath();
        x.moveTo(gx - Math.sin(a) * 0.07 * S, gy + Math.cos(a) * 0.07 * S);
        x.lineTo(gx + Math.sin(a) * 0.07 * S, gy - Math.cos(a) * 0.07 * S);
        x.stroke();
      }
      circ(0.14, 3);
    } else if (name === 'Shadow clone') {
      poly(4, 0.3, 0);
      poly(4, 0.22, P / 4);
      [-0.14, 0.14].forEach((ox) => {
        x.beginPath();
        x.arc(c + ox * S, c, 0.12 * S, 0, 2 * P);
        x.stroke();
        x.beginPath();
        x.arc(c + ox * S, c, 0.03 * S, 0, 2 * P);
        x.fill();
      });
    } else if (name === 'Stone shot') {
      poly(5, 0.34, -P / 2);
      for (let k = 0; k < 5; k++) {
        const a = -P / 2 + (k * 2 * P) / 5;
        ln(a, 0.14, 0.34);
        dot(a, 0.26, 4);
      }
      circ(0.12, 3);
    } else if (name === 'Void gale') {
      for (let k = 0; k < 3; k++) {
        const a = (k * 2 * P) / 3;
        x.beginPath();
        x.arc(c, c, (0.16 + k * 0.08) * S, a, a + 2.3);
        x.stroke();
      }
      circ(0.08, 3);
    } else if (name === 'Cleave') {
      for (let k = 0; k < 2; k++) {
        const rot = -0.6 + k * P;
        x.beginPath();
        x.arc(c, c, 0.34 * S, rot - 1.15, rot + 1.15);
        x.stroke();
        x.beginPath();
        x.arc(c, c, 0.24 * S, rot - 0.95, rot + 0.95);
        x.stroke();
      }
      ln(-0.45, -0.34, 0.34);
      ln(0.45, -0.26, 0.26);
      circ(0.1, 3);
    } else if (name === 'Water orb') {
      circ(0.32, 3);
      circ(0.22, 2, [5, 5]);
      for (let k = 0; k < 6; k++) {
        const a = (k * P) / 3;
        x.beginPath();
        x.arc(c + Math.cos(a) * 0.27 * S, c + Math.sin(a) * 0.27 * S, 0.055 * S, 0, 2 * P);
        x.stroke();
      }
      circ(0.11, 3);
    } else if (name === 'Abyssal chains') {
      circ(0.33, 3, [8, 4]);
      for (let k = 0; k < 4; k++) {
        const a = (k * P) / 2 + P / 4;
        ln(a, 0.1, 0.36);
        dot(a, 0.23, 5);
      }
      poly(4, 0.18, 0);
    } else if (name === 'Time dilation') {
      circ(0.35, 3);
      circ(0.24, 2, [3, 6]);
      for (let k = 0; k < 12; k++) ln((k * P) / 6, 0.29, 0.35);
      ln(-P / 2, 0, 0.22);
      ln(0.35, 0, 0.15);
      dot(0, 0, 4);
    } else if (name === 'Gravity slam') {
      circ(0.35, 3.5);
      circ(0.21, 2.5, [6, 4]);
      for (let k = 0; k < 6; k++) {
        const a = (k * P) / 3;
        ln(a, 0.12, 0.36);
        dot(a, 0.36, 4.5);
      }
      poly(6, 0.26, 0);
    } else if (name === 'Arcane siphon') {
      circ(0.34, 2.8, [10, 4]);
      circ(0.16, 2.4);
      for (let k = 0; k < 3; k++) {
        const a = (k * 2 * P) / 3 - P / 2;
        ln(a, 0.16, 0.35);
        dot(a, 0.26, 4);
      }
      poly(3, 0.28, -P / 2);
    } else if (name === 'Void cataclysm') {
      circ(0.37, 4);
      circ(0.28, 3, [5, 4]);
      poly(8, 0.34, 0);
      poly(4, 0.24, P / 4);
      for (let k = 0; k < 8; k++) ln((k * P) / 4, 0.14, 0.38);
    } else if (name === 'Dark orb') {
      circ(0.32, 3.2);
      circ(0.21, 2.2, [5, 4]);
      x.beginPath();
      x.arc(c, c, 0.14 * S, 0, 2 * P);
      x.fill();
      for (let k = 0; k < 6; k++) {
        const a = (k * P) / 3;
        ln(a, 0.22, 0.36);
        dot(a, 0.32, 3.5);
      }
    } else if (
      name === 'Inferno Drive' ||
      name === 'Solar Cataclysm' ||
      name === 'Crimson Hellfire Meteor' ||
      name === 'Magma Colossus'
    ) {
      poly(6, 0.35, 0);
      poly(6, 0.35, P / 6);
      circ(0.24, 3);
      for (let k = 0; k < 12; k++) {
        const a = (k * P) / 6;
        ln(a, 0.14, k % 2 ? 0.4 : 0.33);
        if (k % 2 === 0) dot(a, 0.41, 4);
      }
    } else if (name === 'Leviathan Abyss' || name === 'Frostfang Cataclysm' || name === 'Maelstrom Calamity') {
      circ(0.36, 3);
      for (let k = 0; k < 3; k++) {
        const a = (k * 2 * P) / 3;
        x.beginPath();
        x.arc(c, c, (0.14 + k * 0.07) * S, a, a + 3.4);
        x.stroke();
      }
      for (let k = 0; k < 8; k++) dot((k * P) / 4, 0.36, 4);
    } else if (
      name === 'Tectonic Titan' ||
      name === 'Abyssal Gatekeeper' ||
      name === 'Frozen Void Prison' ||
      name === 'Thunderstorm Monolith'
    ) {
      poly(8, 0.37, P / 8);
      poly(4, 0.27, 0);
      poly(4, 0.27, P / 4);
      for (let k = 0; k < 8; k++) ln((k * P) / 4, 0.12, 0.38);
    } else if (
      name === 'Seraphic Judgment' ||
      name === 'Judgment of the Thousand Swords' ||
      name === 'Astral Convergence'
    ) {
      poly(10, 0.36, -P / 2);
      poly(5, 0.28, -P / 2);
      circ(0.16, 3);
      for (let k = 0; k < 10; k++) {
        ln((k * P) / 5, 0.16, 0.4);
        dot((k * P) / 5, 0.4, 3.2);
      }
    } else if (name === 'Eclipse Requiem' || name === 'Bloodmoon Oblivion' || name === 'Chrono Collapse') {
      circ(0.36, 3.5);
      circ(0.26, 2.5, [6, 5]);
      poly(6, 0.32, 0);
      for (let k = 0; k < 12; k++) ln((k * P) / 6, 0.2, 0.36);
      dot(0.3, 0.08, 6);
    } else if (name === 'Tempest Oblivion' || name === 'Primordial Rift' || name === 'Stormcrown Singularity') {
      for (let k = 0; k < 5; k++) {
        const a = (k * 2 * P) / 5;
        x.beginPath();
        x.arc(c, c, (0.15 + (k % 2) * 0.11) * S, a, a + 2.4);
        x.stroke();
        dot(a, 0.37, 4);
      }
      poly(5, 0.34, -P / 2);
    } else if (name === 'Meteoric') {
      // Cosmic astral cannon reticle with 6 swept vortex blades & twin opposing arcs
      circ(0.41, 3.2);
      circ(0.29, 2.2, [8, 5]);
      circ(0.16, 2.8);
      for (let k = 0; k < 6; k++) {
        const a = (k * P) / 3;
        x.beginPath();
        x.arc(c, c, 0.25 * S, a, a + 0.65);
        x.stroke();
        ln(a, 0.16, 0.42);
        dot(a + 0.18, 0.36, 3.6);
      }
      poly(3, 0.31, -P / 2);
      poly(3, 0.31, P / 2);
    } else if (name === 'Ritual of the Pyre') {
      poly(6, 0.36, 0);
      poly(6, 0.36, P / 6);
      circ(0.24, 3);
      for (let k = 0; k < 12; k++) ln((k * P) / 6, 0.14, k % 2 ? 0.4 : 0.32);
    } else if (name === 'Ritual of the Tides') {
      circ(0.35, 3);
      circ(0.24, 2, [6, 5]);
      for (let k = 0; k < 6; k++) {
        const a = (k * P) / 3;
        x.beginPath();
        x.arc(c + Math.cos(a) * 0.27 * S, c + Math.sin(a) * 0.27 * S, 0.065 * S, 0, 2 * P);
        x.stroke();
      }
      circ(0.11, 3);
    } else if (name === 'Ritual of the Bastion') {
      poly(8, 0.37, P / 8);
      poly(4, 0.27, 0);
      poly(4, 0.27, P / 4);
      for (let k = 0; k < 8; k++) ln((k * P) / 4, 0.11, 0.37);
    } else if (name === 'Ritual of the Gale') {
      for (let k = 0; k < 4; k++) {
        const a = (k * P) / 2;
        x.beginPath();
        x.arc(c, c, (0.14 + (k % 2) * 0.1) * S, a, a + 2.5);
        x.stroke();
        dot(a, 0.36, 4);
      }
      circ(0.35, 2, [4, 6]);
    } else if (name === 'Ritual of Dawn') {
      poly(8, 0.36, -P / 2);
      poly(4, 0.24, 0);
      circ(0.14, 3);
      for (let k = 0; k < 12; k++) ln((k * P) / 6, 0.15, k % 2 ? 0.41 : 0.32);
    } else if (name === 'Ritual of the Eclipse') {
      circ(0.36, 3.5);
      circ(0.26, 2.5, [6, 5]);
      poly(5, 0.33, -P / 2);
      dot(0.35, 0.08, 6);
    } else if (name === 'Magma Proximity Mines') {
      poly(3, 0.33, -P / 2);
      circ(0.2, 2.8, [6, 4]);
      for (let k = 0; k < 3; k++) dot(-P / 2 + (k * 2 * P) / 3, 0.33, 5);
    } else if (name === 'Dimensional Swap') {
      circ(0.34, 3);
      poly(4, 0.28, 0);
      poly(4, 0.28, P / 4);
      ln(0, -0.35, 0.35);
      dot(0, 0.32, 4.5);
      dot(P, 0.32, 4.5);
    } else if (name === 'Returning Void Chakram') {
      circ(0.35, 3);
      for (let k = 0; k < 2; k++) {
        const a = k * P;
        x.beginPath();
        x.arc(c, c, 0.23 * S, a, a + 2.35);
        x.stroke();
        dot(a, 0.35, 4);
      }
      circ(0.11, 2.4);
    } else {
      poly(5, 0.34, -P / 2);
    }

    circ(0.44, 2, [1, 7]);
    for (let k = 0; k < 24; k++) dot((k * P) / 12, 0.44, 1.6);
  }));
}

export function outerTex(i: number): THREE.CanvasTexture {
  if (OTX[i]) return OTX[i];
  return (OTX[i] = mkRuneTex((x, S) => {
    const c = S / 2;
    const P = Math.PI;
    x.clearRect(0, 0, S, S);
    x.strokeStyle = '#fff';
    x.fillStyle = '#fff';
    x.lineWidth = 4;
    x.lineCap = 'round';
    x.lineJoin = 'round';

    const circ = (r: number, w?: number, dash?: number[]) => {
      x.lineWidth = w || 3;
      x.setLineDash(dash || []);
      x.beginPath();
      x.arc(c, c, r * S, 0, 2 * P);
      x.stroke();
      x.setLineDash([]);
    };
    const P2 = (a: number, r: number): [number, number] => [c + Math.cos(a) * r * S, c + Math.sin(a) * r * S];
    const poly = (n: number, r: number, rot: number) => {
      x.beginPath();
      for (let k = 0; k <= n; k++) {
        const p = P2(rot + (k / n) * 2 * P, r);
        x.lineTo(p[0], p[1]);
      }
      x.stroke();
    };
    const dot = (a: number, r: number, s: number) => {
      const p = P2(a, r);
      x.beginPath();
      x.arc(p[0], p[1], s, 0, 2 * P);
      x.fill();
    };
    const tri = (a: number, r0: number, r1: number, w: number) => {
      x.beginPath();
      let p = P2(a - w, r0);
      x.moveTo(p[0], p[1]);
      p = P2(a, r1);
      x.lineTo(p[0], p[1]);
      p = P2(a + w, r0);
      x.lineTo(p[0], p[1]);
      x.stroke();
    };

    if (i === 0) {
      circ(0.42, 4);
      for (let k = 0; k < 12; k++) tri((k * P) / 6, 0.42, 0.49, 0.1);
    } else if (i === 1) {
      circ(0.47, 3, [3, 9]);
      circ(0.43, 3, [8, 4]);
      circ(0.39, 3, [2, 12]);
    } else if (i === 2) {
      x.beginPath();
      for (let k = 0; k <= 180; k++) {
        const a = (k / 180) * 2 * P;
        const p = P2(a, 0.44 + Math.sin(a * 12) * 0.025);
        x.lineTo(p[0], p[1]);
      }
      x.stroke();
      circ(0.38, 2);
    } else if (i === 3) {
      poly(6, 0.47, 0);
      poly(6, 0.47, P / 6);
      for (let k = 0; k < 6; k++) dot((k * P) / 3, 0.47, 5);
    } else if (i === 4) {
      circ(0.4, 3);
      for (let k = 0; k < 8; k++) {
        const a = (k * P) / 4;
        let p = P2(a - 0.15, 0.42);
        x.beginPath();
        x.moveTo(p[0], p[1]);
        p = P2(a, 0.5);
        x.lineTo(p[0], p[1]);
        p = P2(a + 0.15, 0.42);
        x.lineTo(p[0], p[1]);
        x.stroke();
      }
    } else if (i === 5) {
      poly(4, 0.52, P / 4);
      poly(4, 0.4, P / 4);
      for (let k = 0; k < 4; k++) dot(P / 4 + (k * P) / 2, 0.52, 5);
    } else if (i === 6) {
      circ(0.4, 3);
      for (let k = 0; k < 10; k++) {
        const a = (k * P) / 5;
        const p = P2(a, 0.46);
        x.beginPath();
        x.ellipse(p[0], p[1], 14, 6, a, 0, 2 * P);
        x.stroke();
      }
    } else if (i === 7) {
      circ(0.36, 2);
      for (let k = 0; k < 6; k++) {
        const a = (k * P) / 3;
        let p = P2(a, 0.36);
        x.beginPath();
        x.moveTo(p[0], p[1]);
        p = P2(a + 0.12, 0.43);
        x.lineTo(p[0], p[1]);
        p = P2(a, 0.5);
        x.lineTo(p[0], p[1]);
        p = P2(a - 0.12, 0.43);
        x.lineTo(p[0], p[1]);
        x.closePath();
        x.stroke();
      }
    } else if (i === 8) {
      poly(5, 0.48, -P / 2);
      circ(0.4, 3);
      for (let k = 0; k < 5; k++) {
        x.beginPath();
        const a = -P / 2 + (k * 2 * P) / 5;
        const p = P2(a, 0.48);
        x.arc(p[0], p[1], 14, a - 1.6, a + 1.6);
        x.stroke();
      }
    } else if (i === 9) {
      circ(0.4, 4);
      for (let k = 0; k < 16; k++) {
        const a = (k * P) / 8;
        let p = P2(a - 0.07, 0.4);
        x.beginPath();
        x.moveTo(p[0], p[1]);
        p = P2(a - 0.07, 0.48);
        x.lineTo(p[0], p[1]);
        p = P2(a + 0.07, 0.48);
        x.lineTo(p[0], p[1]);
        p = P2(a + 0.07, 0.4);
        x.lineTo(p[0], p[1]);
        x.stroke();
      }
    } else if (i === 10) {
      for (let k = 0; k < 8; k++) {
        const a0 = (k * P) / 4;
        x.beginPath();
        for (let j = 0; j <= 6; j++) {
          const a = a0 + j * 0.1;
          const p = P2(a, 0.42 + (j % 2 ? 0.04 : -0.02));
          x.lineTo(p[0], p[1]);
        }
        x.stroke();
      }
      circ(0.36, 2);
    } else if (i === 11) {
      for (let k = 0; k < 3; k++) {
        x.beginPath();
        x.arc(c, c, (0.38 + k * 0.045) * S, k * 2.1, k * 2.1 + 3.4);
        x.stroke();
      }
      circ(0.34, 2, [2, 8]);
    } else if (i === 13) {
      circ(0.4, 3);
      for (let k = 0; k < 5; k++) {
        const a = (k * 2 * P) / 5 - P / 2;
        const p = P2(a, 0.45);
        x.beginPath();
        x.arc(p[0], p[1], 11, 0, 2 * P);
        x.stroke();
        x.beginPath();
        x.arc(p[0] - 4, p[1] - 2, 2, 0, 2 * P);
        x.arc(p[0] + 4, p[1] - 2, 2, 0, 2 * P);
        x.fill();
      }
    } else if (i === 14) {
      circ(0.38, 3);
      for (let k = 0; k < 8; k++) {
        tri((k * P) / 4, 0.4, 0.5, 0.14);
        tri((k * P) / 4 + P / 8, 0.4, 0.46, 0.09);
      }
    } else if (i === 16) {
      circ(0.45, 3);
      for (let k = 0; k < 4; k++) {
        x.beginPath();
        x.arc(c, c, (0.3 + k * 0.05) * S, k * 1.6, k * 1.6 + 2.4);
        x.stroke();
      }
    } else if (i === 17) {
      circ(0.4, 3);
      for (let k = 0; k < 24; k++) {
        const a = (k * P) / 12;
        const p0 = P2(a, 0.4);
        const p1 = P2(a, k % 2 ? 0.46 : 0.5);
        x.beginPath();
        x.moveTo(p0[0], p0[1]);
        x.lineTo(p1[0], p1[1]);
        x.stroke();
      }
    } else if (i === 15) {
      circ(0.38, 2);
      for (let k = 0; k < 6; k++) {
        const a = (k * P) / 3;
        const p = P2(a, 0.45);
        x.beginPath();
        for (let j = 0; j <= 6; j++) {
          const aa = (j * P) / 3;
          x.lineTo(p[0] + Math.cos(aa) * 14, p[1] + Math.sin(aa) * 14);
        }
        x.stroke();
      }
    } else if (i === 18) {
      circ(0.42, 2, [6, 8]);
      for (let k = 0; k < 6; k++) {
        const a = (k * P) / 3;
        tri(a, 0.42, 0.5, 0.09);
      }
    } else if (i === 19) {
      circ(0.39, 3);
      for (let k = 0; k < 12; k++) tri((k * P) / 6, 0.39, 0.5, 0.12);
    } else if (i === 20) {
      circ(0.36, 3);
      circ(0.47, 2, [3, 6]);
      for (let k = 0; k < 16; k++) {
        const a = (k * P) / 8;
        const p0 = P2(a, 0.36);
        const p1 = P2(a, 0.48);
        x.beginPath();
        x.moveTo(p0[0], p0[1]);
        x.lineTo(p1[0], p1[1]);
        x.stroke();
      }
    } else if (i === 21) {
      for (let k = 0; k < 4; k++) {
        x.beginPath();
        x.arc(c, c, (0.37 + k * 0.03) * S, k * 1.5, k * 1.5 + 2.2);
        x.stroke();
      }
    } else if (i === 22) {
      circ(0.41, 3);
      circ(0.48, 2, [2, 8]);
      for (let k = 0; k < 6; k++) dot((k * P) / 3, 0.445, 4);
    } else if (i === 23) {
      circ(0.4, 3);
      circ(0.48, 2, [4, 5]);
      for (let k = 0; k < 12; k++) tri((k * P) / 6, 0.4, 0.5, 0.08);
    } else if (i === 24) {
      circ(0.41, 3, [8, 6]);
      for (let k = 0; k < 6; k++) {
        const a = (k * P) / 3;
        tri(a, 0.41, 0.49, 0.1);
        dot(a + P / 6, 0.45, 3);
      }
    } else if (i === 25) {
      poly(8, 0.46, P / 8);
      circ(0.39, 3);
      for (let k = 0; k < 8; k++) dot((k * P) / 4 + P / 8, 0.46, 3.5);
    } else if (i === 26) {
      for (let k = 0; k < 4; k++) {
        const a = (k * P) / 2;
        x.beginPath();
        x.arc(c, c, (0.38 + (k % 2) * 0.05) * S, a, a + 1.25);
        x.stroke();
      }
      circ(0.35, 2, [2, 8]);
    } else if (i === 27) {
      circ(0.4, 3);
      for (let k = 0; k < 8; k++) {
        const a = (k * P) / 4;
        tri(a, 0.4, 0.5, 0.09);
      }
      circ(0.47, 2, [6, 5]);
    } else if (i === 28) {
      circ(0.39, 3);
      circ(0.47, 2, [4, 7]);
      for (let k = 0; k < 12; k++) dot((k * P) / 6, 0.43, 3.5);
    } else if (i >= 39) {
      // Grand 5-slot Forbidden sigil border: triple-layered imperial crown ring
      circ(0.37, 3);
      circ(0.44, 2, [6, 4]);
      circ(0.49, 4);
      const ptsCount = 10 + (i % 5) * 2;
      for (let k = 0; k < ptsCount; k++) {
        const a = (k / ptsCount) * 2 * P;
        tri(a, 0.38, 0.49, 0.06);
        if (k % 2 === 0) dot(a + P / ptsCount, 0.435, 3.5);
      }
    } else {
      circ(0.43, 3);
      for (let k = 0; k < 16; k++) {
        const a = (k * P) / 8;
        let p = P2(a - 0.06, 0.43);
        x.beginPath();
        x.moveTo(p[0], p[1]);
        p = P2(a, 0.36);
        x.lineTo(p[0], p[1]);
        p = P2(a + 0.06, 0.43);
        x.lineTo(p[0], p[1]);
        x.stroke();
      }
      circ(0.49, 3);
    }
  }));
}

export function coreTex(name: string): THREE.CanvasTexture {
  if (CTX[name]) return CTX[name];
  return (CTX[name] = mkRuneTex((x, S) => {
    const c = S / 2;
    const P = Math.PI;
    x.clearRect(0, 0, S, S);
    x.strokeStyle = '#fff';
    x.fillStyle = '#fff';
    x.lineWidth = 7;
    x.lineCap = 'round';
    x.lineJoin = 'round';
    const pt = (a: number, r: number): [number, number] => [c + Math.cos(a) * r * S, c + Math.sin(a) * r * S];
    const path = (pts: [number, number][], close?: boolean) => {
      x.beginPath();
      pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])));
      if (close) x.closePath();
      x.stroke();
    };
    x.beginPath();
    x.arc(c, c, 0.45 * S, 0, 2 * P);
    x.lineWidth = 4;
    x.stroke();
    x.lineWidth = 7;

    if (name === 'Fireball') {
      path(
        [
          [c, c - 0.4 * S],
          [c + 0.2 * S, c - 0.05 * S],
          [c + 0.14 * S, c + 0.3 * S],
          [c, c + 0.4 * S],
          [c - 0.14 * S, c + 0.3 * S],
          [c - 0.2 * S, c - 0.05 * S],
        ],
        true
      );
      path(
        [
          [c, c - 0.1 * S],
          [c + 0.08 * S, c + 0.12 * S],
          [c, c + 0.25 * S],
          [c - 0.08 * S, c + 0.12 * S],
        ],
        true
      );
    } else if (name === 'Smoke screen') {
      x.beginPath();
      for (let t = 0; t <= 4 * P; t += 0.12) {
        const r = (t / (4 * P)) * 0.36;
        const p = pt(t, r);
        x.lineTo(p[0], p[1]);
      }
      x.stroke();
      x.beginPath();
      x.arc(c, c, 0.06 * S, 0, 2 * P);
      x.fill();
    } else if (name === 'Steam attack') {
      for (let j = -1; j <= 1; j++) {
        x.beginPath();
        for (let i = 0; i <= 30; i++) {
          x.lineTo(c + j * 0.2 * S + Math.sin(i * 0.45) * 0.06 * S, c + (i / 30 - 0.5) * 0.7 * S);
        }
        x.stroke();
      }
    } else if (name === 'Mud attack') {
      path(
        [
          [c, c - 0.38 * S],
          [c + 0.22 * S, c + 0.05 * S],
          [c + 0.18 * S, c + 0.3 * S],
          [c, c + 0.38 * S],
          [c - 0.18 * S, c + 0.3 * S],
          [c - 0.22 * S, c + 0.05 * S],
        ],
        true
      );
      x.beginPath();
      x.arc(c, c + 0.08 * S, 0.1 * S, 0, 2 * P);
      x.stroke();
    } else if (name === 'Wind dash') {
      for (let k = 0; k < 2; k++) {
        path([
          [c - 0.22 * S + k * 0.2 * S, c - 0.28 * S],
          [c + 0.1 * S + k * 0.2 * S, c],
          [c - 0.22 * S + k * 0.2 * S, c + 0.28 * S],
        ]);
      }
    } else if (name === 'Stone pillar') {
      path([pt(-P / 2, 0.36), pt(-P / 6, 0.36), pt(P / 6, 0.36), pt(P / 2, 0.36), pt((5 * P) / 6, 0.36), pt((7 * P) / 6, 0.36)], true);
      path([pt(-P / 2, 0.36), [c, c], pt(P / 6, 0.36)]);
      path([[c, c], pt((5 * P) / 6, 0.36)]);
    } else if (name === 'Tree root attack') {
      // Grasping curved roots rising around a glowing sap seed
      for (const s of [-1, 1]) {
        x.beginPath();
        x.moveTo(c + s * 0.22 * S, c + 0.36 * S);
        x.quadraticCurveTo(c + s * 0.34 * S, c + 0.02 * S, c + s * 0.1 * S, c - 0.28 * S);
        x.stroke();
        x.beginPath();
        x.moveTo(c + s * 0.14 * S, c + 0.36 * S);
        x.quadraticCurveTo(c + s * 0.08 * S, c + 0.1 * S, c + s * 0.26 * S, c - 0.06 * S);
        x.stroke();
      }
      x.beginPath();
      x.moveTo(c, c + 0.38 * S);
      x.lineTo(c, c + 0.08 * S);
      x.stroke();
      x.beginPath();
      x.arc(c, c - 0.12 * S, 0.11 * S, 0, 2 * P);
      x.stroke();
      x.beginPath();
      x.arc(c, c - 0.12 * S, 0.055 * S, 0, 2 * P);
      x.fill();
    } else if (name === 'Ice spike') {
      for (let k = 0; k < 6; k++) {
        const a = (k * P) / 3;
        path([[c, c], pt(a, 0.4)]);
        path([pt(a, 0.25), pt(a + 0.5, 0.34)]);
        path([pt(a, 0.25), pt(a - 0.5, 0.34)]);
      }
    } else if (name === 'Fire dragon') {
      x.beginPath();
      x.ellipse(c, c, 0.4 * S, 0.2 * S, 0, 0, 2 * P);
      x.stroke();
      x.beginPath();
      x.ellipse(c, c, 0.07 * S, 0.18 * S, 0, 0, 2 * P);
      x.fill();
    } else if (name === 'Rock drill') {
      path([[c, c + 0.4 * S], [c - 0.3 * S, c - 0.35 * S], [c + 0.3 * S, c - 0.35 * S]], true);
      for (let k = 0; k < 3; k++) {
        path([
          [c - 0.2 * S + k * 0.02 * S, c - 0.2 * S + k * 0.15 * S],
          [c + 0.2 * S - k * 0.02 * S, c - 0.2 * S + k * 0.15 * S],
        ]);
      }
    } else if (name === 'Lightning strike') {
      path(
        [
          [c + 0.1 * S, c - 0.42 * S],
          [c - 0.2 * S, c + 0.04 * S],
          [c, c + 0.04 * S],
          [c - 0.1 * S, c + 0.42 * S],
          [c + 0.22 * S, c - 0.06 * S],
          [c + 0.02 * S, c - 0.06 * S],
        ],
        true
      );
    } else if (name === 'Wind burst') {
      for (let k = 0; k < 4; k++) {
        const a = (k * P) / 2;
        x.beginPath();
        x.arc(c + Math.cos(a + P / 4) * 0.18 * S, c + Math.sin(a + P / 4) * 0.18 * S, 0.18 * S, a + P / 2, a + P * 1.5);
        x.stroke();
      }
    } else if (name === 'Spike field') {
      for (let k = 0; k < 3; k++) {
        const bx = c + (k - 1) * 0.24 * S;
        path(
          [
            [bx - 0.1 * S, c + 0.3 * S],
            [bx, c - 0.3 * S + Math.abs(k - 1) * 0.12 * S],
            [bx + 0.1 * S, c + 0.3 * S],
          ],
          true
        );
      }
    } else if (name === 'Grave hands') {
      // Sculpted skeletal palm & 5 hooked talon fingers clutching upward
      path(
        [
          [c - 0.12 * S, c + 0.4 * S],
          [c - 0.15 * S, c + 0.12 * S],
          [c - 0.1 * S, c - 0.02 * S],
          [c + 0.1 * S, c - 0.02 * S],
          [c + 0.15 * S, c + 0.12 * S],
          [c + 0.12 * S, c + 0.4 * S],
        ],
        true
      );
      const claws: [number, number, number, number, number, number][] = [
        [-0.14, 0.08, -0.34, -0.06, -0.3, -0.22],
        [-0.1, -0.02, -0.24, -0.26, -0.14, -0.38],
        [-0.02, -0.03, -0.04, -0.31, 0.03, -0.43],
        [0.08, -0.02, 0.21, -0.27, 0.16, -0.39],
        [0.14, 0.06, 0.33, -0.12, 0.28, -0.25],
      ];
      for (const [x0, y0, cx1, cy1, x2, y2] of claws) {
        x.beginPath();
        x.moveTo(c + x0 * S, c + y0 * S);
        x.quadraticCurveTo(c + cx1 * S, c + cy1 * S, c + x2 * S, c + y2 * S);
        x.stroke();
      }
      // Wrist shackle band
      path([
        [c - 0.18 * S, c + 0.27 * S],
        [c + 0.18 * S, c + 0.27 * S],
      ]);
    } else if (name === 'Flame tornado') {
      [
        [0.4, -0.24, 0.09],
        [0.29, -0.06, 0.08],
        [0.19, 0.12, 0.065],
        [0.11, 0.28, 0.05],
      ].forEach(([r, oy, ry]) => {
        x.beginPath();
        x.ellipse(c, c + oy * S, r * S, ry * S, -0.08, 0, 2 * P);
        x.stroke();
      });
      path([
        [c - 0.14 * S, c + 0.34 * S],
        [c + 0.05 * S, c + 0.1 * S],
        [c - 0.08 * S, c - 0.08 * S],
        [c + 0.14 * S, c - 0.3 * S],
      ]);
    } else if (name === 'Small black hole') {
      // Relativistic singularity orb intersected by a tilted accretion disk + Einstein halo
      x.beginPath();
      x.arc(c, c, 0.25 * S, 0, 2 * P);
      x.stroke();
      x.beginPath();
      x.arc(c, c, 0.15 * S, 0, 2 * P);
      x.fill();
      x.save();
      x.translate(c, c);
      x.rotate(-0.45);
      x.beginPath();
      x.ellipse(0, 0, 0.42 * S, 0.12 * S, 0, 0, 2 * P);
      x.stroke();
      x.restore();
    } else if (name === 'Radiant beam') {
      path([[c, c - 0.4 * S], [c + 0.14 * S, c], [c, c + 0.4 * S], [c - 0.14 * S, c]], true);
      path([[c - 0.4 * S, c], [c + 0.4 * S, c]]);
    } else if (name === 'Crystal barrier') {
      path([pt(-P / 2, 0.34), pt(-P / 6, 0.34), pt(P / 6, 0.34), pt(P / 2, 0.34), pt((5 * P) / 6, 0.34), pt((7 * P) / 6, 0.34)], true);
      path([pt(-P / 6, 0.34), [c, c], pt((7 * P) / 6, 0.34)]);
      path([[c, c], pt(P / 2, 0.34)]);
    } else if (name === 'Shadow blink') {
      path([[c - 0.14 * S, c - 0.3 * S], [c + 0.2 * S, c], [c - 0.14 * S, c + 0.3 * S]]);
      path([[c - 0.32 * S, c - 0.22 * S], [c, c], [c - 0.32 * S, c + 0.22 * S]]);
    } else if (name === 'Solar flare') {
      x.beginPath();
      x.arc(c, c, 0.2 * S, 0, 2 * P);
      x.fill();
      for (let k = 0; k < 8; k++) path([pt((k * P) / 4, 0.24), pt((k * P) / 4, 0.4)]);
    } else if (name === 'Sunburst') {
      for (let k = 0; k < 8; k++) path([pt((k * P) / 4, 0.12), pt((k * P) / 4, 0.4)]);
      x.beginPath();
      x.arc(c, c, 0.18 * S, 0, 2 * P);
      x.stroke();
    } else if (name === 'Skylaunch') {
      // Twin wing-swept updraft pillar with double ascending chevrons & star crest
      path([[c, c + 0.36 * S], [c, c - 0.36 * S]]);
      path([[c - 0.23 * S, c - 0.1 * S], [c, c - 0.36 * S], [c + 0.23 * S, c - 0.1 * S]]);
      path([[c - 0.16 * S, c + 0.12 * S], [c, c - 0.08 * S], [c + 0.16 * S, c + 0.12 * S]]);
      x.beginPath();
      x.arc(c, c + 0.18 * S, 0.34 * S, -P * 0.85, -P * 0.15);
      x.stroke();
      x.beginPath();
      x.ellipse(c, c + 0.28 * S, 0.26 * S, 0.07 * S, 0, 0, 2 * P);
      x.stroke();
    } else if (name === 'Soul drain') {
      x.beginPath();
      x.arc(c, c, 0.14 * S, 0, 2 * P);
      x.stroke();
      x.beginPath();
      x.arc(c, c, 0.3 * S, 0.4, P + 0.4);
      x.stroke();
      x.beginPath();
      x.arc(c, c, 0.3 * S, P + 0.4, 2 * P + 0.4);
      x.stroke();
    } else if (name === 'Shadow clone') {
      [-0.14, 0.14].forEach((ox) => {
        path([
          [c + (ox - 0.12) * S, c + 0.24 * S],
          [c + ox * S, c - 0.28 * S],
          [c + (ox + 0.12) * S, c + 0.24 * S],
        ]);
      });
    } else if (name === 'Stone shot') {
      path(
        [
          [c, c - 0.25 * S],
          [c + 0.19 * S, c - 0.08 * S],
          [c + 0.14 * S, c + 0.16 * S],
          [c - 0.14 * S, c + 0.16 * S],
          [c - 0.19 * S, c - 0.08 * S],
        ],
        true
      );
      x.beginPath();
      x.arc(c, c + 0.02 * S, 0.29 * S, 0.25, 2.35);
      x.stroke();
      x.beginPath();
      x.arc(c, c + 0.02 * S, 0.29 * S, P + 0.25, P + 2.35);
      x.stroke();
    } else if (name === 'Void gale') {
      for (let k = 0; k < 2; k++) {
        x.beginPath();
        x.arc(c, c, 0.26 * S, k * P - 0.85, k * P + 0.85);
        x.stroke();
      }
      x.beginPath();
      x.arc(c, c, 0.08 * S, 0, 2 * P);
      x.fill();
    } else if (name === 'Cleave') {
      path([
        [c - 0.36 * S, c + 0.24 * S],
        [c + 0.36 * S, c - 0.24 * S],
      ]);
      x.beginPath();
      x.arc(c, c, 0.32 * S, -0.9, 0.9);
      x.stroke();
      x.beginPath();
      x.arc(c, c, 0.32 * S, P - 0.9, P + 0.9);
      x.stroke();
    } else if (name === 'Water orb') {
      x.beginPath();
      x.arc(c, c, 0.26 * S, 0, 2 * P);
      x.stroke();
      for (let j = -1; j <= 1; j++) {
        x.beginPath();
        for (let i = 0; i <= 24; i++) {
          const px = c + (i / 24 - 0.5) * 0.42 * S;
          const py = c + j * 0.09 * S + Math.sin(i * 0.55 + j) * 0.03 * S;
          if (i === 0) x.moveTo(px, py);
          else x.lineTo(px, py);
        }
        x.stroke();
      }
    } else if (name === 'Abyssal chains') {
      for (let k = 0; k < 4; k++) {
        const a = (k * P) / 2 + P / 4;
        path([pt(a, 0.1), pt(a, 0.36)]);
      }
      x.beginPath();
      x.arc(c, c, 0.16 * S, 0, 2 * P);
      x.stroke();
    } else if (name === 'Time dilation') {
      x.beginPath();
      x.arc(c, c, 0.28 * S, 0, 2 * P);
      x.stroke();
      path([[c, c - 0.2 * S], [c, c], [c + 0.15 * S, c + 0.06 * S]]);
    } else if (name === 'Gravity slam') {
      x.beginPath();
      x.arc(c, c, 0.24 * S, 0, 2 * P);
      x.stroke();
      path([[c, c - 0.32 * S], [c, c + 0.28 * S]]);
      path([[c - 0.14 * S, c + 0.12 * S], [c, c + 0.28 * S], [c + 0.14 * S, c + 0.12 * S]]);
    } else if (name === 'Arcane siphon') {
      for (let k = 0; k < 3; k++) {
        const a = (k * 2 * P) / 3 - P / 2;
        path([pt(a, 0.1), pt(a, 0.34)]);
      }
      x.beginPath();
      x.arc(c, c, 0.12 * S, 0, 2 * P);
      x.stroke();
    } else if (name === 'Void cataclysm') {
      path([pt(0, 0.34), pt(P / 2, 0.34), pt(P, 0.34), pt((3 * P) / 2, 0.34)], true);
      path([pt(P / 4, 0.34), pt((3 * P) / 4, 0.34), pt((5 * P) / 4, 0.34), pt((7 * P) / 4, 0.34)], true);
      x.beginPath();
      x.arc(c, c, 0.14 * S, 0, 2 * P);
      x.stroke();
    } else if (name === 'Dark orb') {
      x.beginPath();
      x.arc(c, c, 0.24 * S, 0, 2 * P);
      x.stroke();
      x.beginPath();
      x.arc(c + 0.06 * S, c, 0.15 * S, 0, 2 * P);
      x.stroke();
    } else if (
      name === 'Inferno Drive' ||
      name === 'Solar Cataclysm' ||
      name === 'Crimson Hellfire Meteor' ||
      name === 'Magma Colossus'
    ) {
      x.beginPath();
      x.arc(c, c, 0.18 * S, 0, 2 * P);
      x.fill();
      for (let k = 0; k < 10; k++) {
        path([pt((k * P) / 5, 0.22), pt((k * P) / 5, k % 2 ? 0.42 : 0.32)]);
      }
    } else if (name === 'Leviathan Abyss' || name === 'Frostfang Cataclysm' || name === 'Maelstrom Calamity') {
      for (let k = 0; k < 3; k++) {
        x.beginPath();
        x.arc(c, c, (0.15 + k * 0.09) * S, k * 2.1, k * 2.1 + 2.8);
        x.stroke();
      }
    } else if (
      name === 'Tectonic Titan' ||
      name === 'Abyssal Gatekeeper' ||
      name === 'Frozen Void Prison' ||
      name === 'Thunderstorm Monolith'
    ) {
      path([pt(0, 0.36), pt(P / 3, 0.36), pt((2 * P) / 3, 0.36), pt(P, 0.36), pt((4 * P) / 3, 0.36), pt((5 * P) / 3, 0.36)], true);
      for (let k = 0; k < 6; k++) path([[c, c], pt((k * P) / 3, 0.36)]);
    } else if (
      name === 'Seraphic Judgment' ||
      name === 'Judgment of the Thousand Swords' ||
      name === 'Astral Convergence'
    ) {
      path([[c, c - 0.4 * S], [c + 0.16 * S, c], [c, c + 0.4 * S], [c - 0.16 * S, c]], true);
      path([[c - 0.38 * S, c], [c + 0.38 * S, c]]);
      x.beginPath();
      x.arc(c, c, 0.24 * S, 0, 2 * P);
      x.stroke();
    } else if (name === 'Eclipse Requiem' || name === 'Bloodmoon Oblivion' || name === 'Chrono Collapse') {
      x.beginPath();
      x.arc(c, c, 0.28 * S, 0, 2 * P);
      x.stroke();
      x.beginPath();
      x.arc(c + 0.08 * S, c, 0.16 * S, 0, 2 * P);
      x.fill();
      path([[c, c - 0.34 * S], [c, c + 0.34 * S]]);
    } else if (name === 'Tempest Oblivion' || name === 'Primordial Rift' || name === 'Stormcrown Singularity') {
      for (let k = 0; k < 5; k++) {
        const a = -P / 2 + (k * 2 * P) / 5;
        path([[c, c], pt(a, 0.38)]);
      }
      x.beginPath();
      x.arc(c, c, 0.16 * S, 0, 2 * P);
      x.fill();
    } else if (name === 'Meteoric') {
      // Diagonal blazing cosmic beam streak with muzzle reticle and spiral shockwave coil
      x.lineWidth = 6.5;
      path([[c - 0.28 * S, c + 0.26 * S], [c + 0.24 * S, c - 0.24 * S]]);
      x.lineWidth = 2.6;
      x.beginPath();
      x.ellipse(c - 0.04 * S, c + 0.02 * S, 0.24 * S, 0.1 * S, -P / 4, 0, 2 * P);
      x.stroke();
      x.beginPath();
      x.arc(c - 0.24 * S, c + 0.22 * S, 0.1 * S, 0, 2 * P);
      x.fill();
      for (let k = 0; k < 6; k++) {
        const a = (k * P) / 3;
        path([
          [c + 0.24 * S + Math.cos(a) * 0.06 * S, c - 0.24 * S + Math.sin(a) * 0.06 * S],
          [c + 0.24 * S + Math.cos(a) * 0.16 * S, c - 0.24 * S + Math.sin(a) * 0.16 * S],
        ]);
      }
    } else if (name === 'Ritual of the Pyre') {
      x.beginPath();
      x.arc(c, c, 0.18 * S, 0, 2 * P);
      x.fill();
      for (let k = 0; k < 8; k++) path([pt((k * P) / 4, 0.22), pt((k * P) / 4, 0.4)]);
    } else if (name === 'Ritual of the Tides' || name === 'Ritual of the Gale') {
      for (let k = 0; k < 3; k++) {
        x.beginPath();
        x.arc(c, c, (0.15 + k * 0.09) * S, k * 2.1, k * 2.1 + 2.8);
        x.stroke();
      }
    } else if (name === 'Ritual of the Bastion') {
      path([pt(0, 0.36), pt(P / 3, 0.36), pt((2 * P) / 3, 0.36), pt(P, 0.36), pt((4 * P) / 3, 0.36), pt((5 * P) / 3, 0.36)], true);
      for (let k = 0; k < 6; k++) path([[c, c], pt((k * P) / 3, 0.36)]);
    } else if (name === 'Ritual of Dawn') {
      path([[c, c - 0.4 * S], [c + 0.16 * S, c], [c, c + 0.4 * S], [c - 0.16 * S, c]], true);
      path([[c - 0.38 * S, c], [c + 0.38 * S, c]]);
    } else if (name === 'Ritual of the Eclipse') {
      x.beginPath();
      x.arc(c, c, 0.28 * S, 0, 2 * P);
      x.stroke();
      x.beginPath();
      x.arc(c + 0.08 * S, c, 0.16 * S, 0, 2 * P);
      x.fill();
    } else {
      path(
        [
          pt(-P / 2, 0.36),
          pt(-P / 2 + (4 * P) / 5, 0.36),
          pt(-P / 2 + (8 * P) / 5, 0.36),
          pt(-P / 2 + (2 * P) / 5, 0.36),
          pt(-P / 2 + (6 * P) / 5, 0.36),
        ],
        true
      );
    }
  }));
}

export function bandTex(o: number): THREE.CanvasTexture {
  if (BTX[o]) return BTX[o];
  return (BTX[o] = mkRuneTex((x, S) => {
    const c = S / 2;
    const P = Math.PI;
    const n = 8 + o;
    x.clearRect(0, 0, S, S);
    x.strokeStyle = '#fff';
    x.fillStyle = '#fff';
    x.lineCap = 'round';
    x.lineJoin = 'round';
    x.lineWidth = 2.2;
    [0.39, 0.44, 0.48].forEach((r, idx) => {
      x.lineWidth = idx === 1 ? 1.4 : 2.6;
      x.setLineDash(idx === 1 ? [4, 6] : []);
      x.beginPath();
      x.arc(c, c, r * S, 0, 2 * P);
      x.stroke();
    });
    x.setLineDash([]);
    x.lineWidth = 2.8;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 2 * P;
      const m = o % 4;
      const px = c + Math.cos(a) * 0.435 * S;
      const py = c + Math.sin(a) * 0.435 * S;
      x.beginPath();
      if (m === 0) {
        x.moveTo(c + Math.cos(a - 0.08) * 0.395 * S, c + Math.sin(a - 0.08) * 0.395 * S);
        x.lineTo(c + Math.cos(a) * 0.475 * S, c + Math.sin(a) * 0.475 * S);
        x.lineTo(c + Math.cos(a + 0.08) * 0.395 * S, c + Math.sin(a + 0.08) * 0.395 * S);
        x.stroke();
      } else if (m === 1) {
        x.save();
        x.translate(px, py);
        x.rotate(a);
        x.moveTo(-8, 0);
        x.lineTo(0, -6);
        x.lineTo(8, 0);
        x.lineTo(0, 6);
        x.closePath();
        x.restore();
        x.stroke();
      } else if (m === 2) {
        x.arc(px, py, 4.5, 0, 2 * P);
        x.fill();
        const pa = a + P / n;
        x.beginPath();
        x.moveTo(c + Math.cos(pa) * 0.395 * S, c + Math.sin(pa) * 0.395 * S);
        x.lineTo(c + Math.cos(pa) * 0.475 * S, c + Math.sin(pa) * 0.475 * S);
        x.stroke();
      } else {
        x.save();
        x.translate(px, py);
        x.rotate(a);
        x.moveTo(-7, -5);
        x.lineTo(7, 5);
        x.moveTo(7, -5);
        x.lineTo(-7, 5);
        x.restore();
        x.stroke();
      }
    }
  }));
}

// ==================== SHARED HIGH-CRAFT ATTACK TEXTURES & SHADERS ====================

let _attackFlareTex: THREE.CanvasTexture | null = null;
export function getAttackFlareTex(): THREE.CanvasTexture {
  if (_attackFlareTex) return _attackFlareTex;
  _attackFlareTex = mkTex((x, S) => {
    const c = S / 2;
    x.clearRect(0, 0, S, S);
    const halo = x.createRadialGradient(c, c, 0, c, c, c);
    halo.addColorStop(0, 'rgba(255,255,255,0.78)');
    halo.addColorStop(0.16, 'rgba(255,255,255,0.52)');
    halo.addColorStop(0.38, 'rgba(255,255,255,0.22)');
    halo.addColorStop(0.7, 'rgba(255,255,255,0.04)');
    halo.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = halo;
    x.fillRect(0, 0, S, S);

    // 4 subtle optical flare rays + 4 minor diagonal rays
    const drawRay = (angle: number, len: number, width: number, alpha: number) => {
      x.save();
      x.translate(c, c);
      x.rotate(angle);
      const rg = x.createLinearGradient(-len, 0, len, 0);
      rg.addColorStop(0, 'rgba(255,255,255,0)');
      rg.addColorStop(0.38, `rgba(255,255,255,${alpha * 0.4})`);
      rg.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
      rg.addColorStop(0.62, `rgba(255,255,255,${alpha * 0.4})`);
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = rg;
      x.beginPath();
      x.ellipse(0, 0, len, width, 0, 0, Math.PI * 2);
      x.fill();
      x.restore();
    };
    drawRay(0, c * 0.88, c * 0.045, 0.56);
    drawRay(Math.PI / 2, c * 0.88, c * 0.045, 0.56);
    drawRay(Math.PI / 4, c * 0.6, c * 0.026, 0.36);
    drawRay(-Math.PI / 4, c * 0.6, c * 0.026, 0.36);
  }, 256, 4);
  _attackFlareTex.wrapS = _attackFlareTex.wrapT = THREE.ClampToEdgeWrapping;
  return _attackFlareTex;
}

let _shockRingTex: THREE.CanvasTexture | null = null;
export function getShockRingTex(): THREE.CanvasTexture {
  if (_shockRingTex) return _shockRingTex;
  _shockRingTex = mkTex((x, S) => {
    const c = S / 2;
    x.clearRect(0, 0, S, S);

    // Outer blast front + inner atmospheric pressure echo
    const ring = x.createRadialGradient(c, c, c * 0.42, c, c, c * 0.98);
    ring.addColorStop(0, 'rgba(255,255,255,0)');
    ring.addColorStop(0.32, 'rgba(255,255,255,0.1)');
    ring.addColorStop(0.64, 'rgba(255,255,255,0.38)');
    ring.addColorStop(0.8, 'rgba(255,255,255,0.72)');
    ring.addColorStop(0.9, 'rgba(255,255,255,0.46)');
    ring.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = ring;
    x.fillRect(0, 0, S, S);

    // Radial kinetic shock streaks breaking off the wavefront
    x.strokeStyle = '#ffffff';
    x.lineCap = 'round';
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2 + (i % 3) * 0.03;
      const r0 = c * (0.58 + (i % 4) * 0.045);
      const r1 = c * (0.86 + (i % 5) * 0.024);
      x.globalAlpha = 0.2 + (i % 3) * 0.16;
      x.lineWidth = i % 2 ? 2.4 : 1.4;
      x.beginPath();
      x.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
      x.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
      x.stroke();
    }
    x.globalAlpha = 1;
  }, 512, 8);
  _shockRingTex.wrapS = _shockRingTex.wrapT = THREE.ClampToEdgeWrapping;
  return _shockRingTex;
}

let _sparkStreakTex: THREE.CanvasTexture | null = null;
export function getSparkStreakTex(): THREE.CanvasTexture {
  if (_sparkStreakTex) return _sparkStreakTex;
  _sparkStreakTex = mkTex((x, S) => {
    const c = S / 2;
    x.clearRect(0, 0, S, S);
    const rg = x.createRadialGradient(c, c, 0, c, c, c * 0.45);
    rg.addColorStop(0, 'rgba(255,255,255,0.78)');
    rg.addColorStop(0.45, 'rgba(255,255,255,0.34)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = rg;
    x.fillRect(0, 0, S, S);

    // Elongated diamond spark lance
    x.save();
    x.translate(c, c);
    const lg = x.createLinearGradient(-c * 0.94, 0, c * 0.94, 0);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(0.5, 'rgba(255,255,255,0.76)');
    lg.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = lg;
    x.beginPath();
    x.ellipse(0, 0, c * 0.94, c * 0.13, 0, 0, Math.PI * 2);
    x.fill();
    x.beginPath();
    x.ellipse(0, 0, c * 0.15, c * 0.9, 0, 0, Math.PI * 2);
    x.fill();
    x.restore();
  }, 128, 4);
  _sparkStreakTex.wrapS = _sparkStreakTex.wrapT = THREE.ClampToEdgeWrapping;
  return _sparkStreakTex;
}

let _arcaneRibbonTex: THREE.CanvasTexture | null = null;
export function getArcaneRibbonTex(): THREE.CanvasTexture {
  if (_arcaneRibbonTex) return _arcaneRibbonTex;
  _arcaneRibbonTex = mkTex((x, S) => {
    x.clearRect(0, 0, S, S);
    const bg = x.createLinearGradient(0, 0, 0, S);
    bg.addColorStop(0, 'rgba(255,255,255,0.05)');
    bg.addColorStop(0.25, 'rgba(255,255,255,0.45)');
    bg.addColorStop(0.5, 'rgba(255,255,255,0.95)');
    bg.addColorStop(0.75, 'rgba(255,255,255,0.45)');
    bg.addColorStop(1, 'rgba(255,255,255,0.05)');
    x.fillStyle = bg;
    x.fillRect(0, 0, S, S);

    x.strokeStyle = '#ffffff';
    x.lineCap = 'round';
    for (let i = 0; i < 18; i++) {
      const y0 = (i / 18) * S;
      x.globalAlpha = 0.35 + (i % 3) * 0.22;
      x.lineWidth = 3 + (i % 4) * 2;
      x.beginPath();
      for (let step = 0; step <= 24; step++) {
        const px = (step / 24) * S;
        const py = y0 + Math.sin((step / 24) * Math.PI * 4 + i) * 22;
        if (step === 0) x.moveTo(px, py);
        else x.lineTo(px, py);
      }
      x.stroke();
    }
    x.globalAlpha = 1;
  }, 512, 8);
  return _arcaneRibbonTex;
}

let _magmaCrackTex: THREE.CanvasTexture | null = null;
export function getMagmaCrackTex(): THREE.CanvasTexture {
  if (_magmaCrackTex) return _magmaCrackTex;
  _magmaCrackTex = createProceduralSurfaceTexture('magma', 256, 8, 1, 1);
  return _magmaCrackTex;
}

let _crystalFacetTex: THREE.CanvasTexture | null = null;
export function getCrystalFacetTex(): THREE.CanvasTexture {
  if (_crystalFacetTex) return _crystalFacetTex;
  _crystalFacetTex = createProceduralSurfaceTexture('crystal', 256, 8, 1, 1);
  return _crystalFacetTex;
}

export function updateAttackShaderTime(elapsedSec: number): void {
  updateAllShaderTimes(elapsedSec);
}

export function createFresnelPlasmaMaterial(
  coreColor: number,
  rimColor: number,
  opacity = 0.88,
  rimPower = 2.1,
  additive = true
): THREE.ShaderMaterial {
  return _createFresnelPlasmaMaterial(coreColor, rimColor, opacity, rimPower, additive);
}

export function createEnergyBeamMaterial(
  innerColor: number,
  outerColor: number,
  opacity = 0.92
): THREE.ShaderMaterial {
  return _createEnergyBeamMaterial(innerColor, outerColor, opacity);
}

let _fireTornadoBandTex: THREE.CanvasTexture | null = null;
/**
 * Seamless 512x512 swirling flame-band texture with diagonal ember tongues,
 * incandescent leading edges, and dark smoky gaps for crisp funnel silhouettes.
 */
export function getFireTornadoBandTex(): THREE.CanvasTexture {
  if (_fireTornadoBandTex) return _fireTornadoBandTex;
  _fireTornadoBandTex = mkTex((x, S) => {
    x.clearRect(0, 0, S, S);
    // Subtle dark-warm base veil so gaps keep rich volcanic contrast
    const baseGrad = x.createLinearGradient(0, 0, 0, S);
    baseGrad.addColorStop(0, 'rgba(20, 6, 2, 0)');
    baseGrad.addColorStop(0.18, 'rgba(72, 18, 4, 0.28)');
    baseGrad.addColorStop(0.55, 'rgba(42, 10, 2, 0.22)');
    baseGrad.addColorStop(0.88, 'rgba(95, 24, 5, 0.34)');
    baseGrad.addColorStop(1, 'rgba(20, 6, 2, 0)');
    x.fillStyle = baseGrad;
    x.fillRect(0, 0, S, S);

    // Tileable diagonal turbulent flame ribbons (draw wrap copies at -S, 0, +S)
    x.save();
    x.lineCap = 'round';
    for (let i = 0; i < 24; i++) {
      const seed = (i * 137.5) % 360;
      const yBase = (i / 24) * S;
      const thickness = 10 + (i % 5) * 6;
      const isHot = i % 3 === 0;
      const hueAlpha = isHot ? 0.9 : 0.62;
      const strokeCol = isHot
        ? `rgba(255, 232, 150, ${hueAlpha})`
        : i % 2 === 0
          ? `rgba(255, 130, 32, ${hueAlpha})`
          : `rgba(220, 52, 14, ${hueAlpha * 0.85})`;
      for (let wrap = -1; wrap <= 1; wrap++) {
        x.beginPath();
        const pts = 22;
        for (let s = 0; s <= pts; s++) {
          const u = s / pts;
          const px = u * S + wrap * S;
          const wave =
            Math.sin(u * Math.PI * 4 + seed * 0.06) * 20 +
            Math.cos(u * Math.PI * 8 - seed * 0.09) * 8;
          const py = ((yBase + u * S * 0.48 + wave) % S + S) % S;
          if (s === 0) x.moveTo(px, py);
          else {
            const prevPy =
              ((yBase + ((s - 1) / pts) * S * 0.48 + Math.sin(((s - 1) / pts) * Math.PI * 4 + seed * 0.06) * 20 + Math.cos(((s - 1) / pts) * Math.PI * 8 - seed * 0.09) * 8) % S + S) % S;
            if (Math.abs(py - prevPy) > S * 0.5) x.moveTo(px, py);
            else x.lineTo(px, py);
          }
        }
        x.strokeStyle = strokeCol;
        x.lineWidth = thickness;
        x.globalAlpha = 0.72;
        x.stroke();

        // Crisp white-hot filament core inside major bands
        if (isHot) {
          x.strokeStyle = 'rgba(255, 250, 224, 0.86)';
          x.lineWidth = thickness * 0.28;
          x.stroke();
        }
      }
    }

    // Scattered glowing ember streaks whipped diagonally
    x.globalAlpha = 1;
    for (let k = 0; k < 64; k++) {
      const ex = ((k * 73.13) % 1) * S;
      const ey = ((k * 41.77) % 1) * S;
      const len = 10 + (k % 6) * 7;
      const grad = x.createLinearGradient(ex, ey, ex + len, ey - len * 0.45);
      grad.addColorStop(0, 'rgba(255, 252, 220, 0.95)');
      grad.addColorStop(0.55, 'rgba(255, 132, 32, 0.7)');
      grad.addColorStop(1, 'rgba(255, 60, 10, 0)');
      x.strokeStyle = grad;
      x.lineWidth = 1.8 + (k % 3) * 0.8;
      x.beginPath();
      x.moveTo(ex, ey);
      x.lineTo(ex + len, ey - len * 0.45);
      x.stroke();
    }

    // Soft top & bottom fade so funnel ends blend cleanly
    x.globalCompositeOperation = 'destination-in';
    const mask = x.createLinearGradient(0, 0, 0, S);
    mask.addColorStop(0, 'rgba(255,255,255,0.0)');
    mask.addColorStop(0.12, 'rgba(255,255,255,0.92)');
    mask.addColorStop(0.86, 'rgba(255,255,255,0.95)');
    mask.addColorStop(1, 'rgba(255,255,255,0.0)');
    x.fillStyle = mask;
    x.fillRect(0, 0, S, S);
    x.restore();
  }, 512, 8);
  _fireTornadoBandTex.wrapS = THREE.RepeatWrapping;
  _fireTornadoBandTex.wrapT = THREE.ClampToEdgeWrapping;
  return _fireTornadoBandTex;
}

let _fireTornadoVortexGroundTex: THREE.CanvasTexture | null = null;
/**
 * 512x512 radial scorched-earth spiral vortex decal for the base of the Fire Tornado.
 */
export function getFireTornadoVortexGroundTex(): THREE.CanvasTexture {
  if (_fireTornadoVortexGroundTex) return _fireTornadoVortexGroundTex;
  _fireTornadoVortexGroundTex = mkTex((x, S) => {
    const c = S / 2;
    x.clearRect(0, 0, S, S);

    // Outer charred soot bed fading cleanly into arena floor
    const bed = x.createRadialGradient(c, c, S * 0.04, c, c, c * 0.96);
    bed.addColorStop(0, 'rgba(255, 224, 150, 0.95)');
    bed.addColorStop(0.18, 'rgba(255, 118, 24, 0.84)');
    bed.addColorStop(0.42, 'rgba(130, 34, 8, 0.56)');
    bed.addColorStop(0.72, 'rgba(36, 16, 10, 0.34)');
    bed.addColorStop(1, 'rgba(0, 0, 0, 0)');
    x.fillStyle = bed;
    x.beginPath();
    x.arc(c, c, c * 0.96, 0, Math.PI * 2);
    x.fill();

    // 7 spiraling wind-whipped ember arms
    x.save();
    x.lineCap = 'round';
    for (let arm = 0; arm < 7; arm++) {
      const baseA = (arm / 7) * Math.PI * 2;
      x.beginPath();
      const steps = 42;
      for (let s = 0; s <= steps; s++) {
        const f = s / steps;
        const r = (0.08 + f * 0.4) * S;
        const a = baseA + f * 3.1 + Math.sin(f * 10 + arm) * 0.08;
        const px = c + Math.cos(a) * r;
        const py = c + Math.sin(a) * r;
        if (s === 0) x.moveTo(px, py);
        else x.lineTo(px, py);
      }
      x.strokeStyle = arm % 2 === 0 ? 'rgba(255, 180, 68, 0.82)' : 'rgba(255, 96, 20, 0.72)';
      x.lineWidth = 10 + (arm % 3) * 4;
      x.stroke();

      // White-hot inner scorch vein
      x.strokeStyle = 'rgba(255, 244, 198, 0.68)';
      x.lineWidth = 3;
      x.stroke();
    }

    // Crisp outer shockwave rune arcs
    x.strokeStyle = 'rgba(255, 148, 48, 0.55)';
    x.lineWidth = 3.5;
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * Math.PI * 2;
      x.beginPath();
      x.arc(c, c, S * 0.41, a0, a0 + 0.68);
      x.stroke();
    }
    x.restore();
  }, 512, 8);
  _fireTornadoVortexGroundTex.wrapS = _fireTornadoVortexGroundTex.wrapT = THREE.ClampToEdgeWrapping;
  return _fireTornadoVortexGroundTex;
}

let _tornadoSmokeWispTex: THREE.CanvasTexture | null = null;
/**
 * 256x256 dark billowing charcoal/ash smoke crown texture with subtle warm ember underside.
 */
export function getTornadoSmokeWispTex(): THREE.CanvasTexture {
  if (_tornadoSmokeWispTex) return _tornadoSmokeWispTex;
  _tornadoSmokeWispTex = mkTex((x, S) => {
    x.clearRect(0, 0, S, S);
    for (let i = 0; i < 34; i++) {
      const px = ((i * 53.7) % 1) * S;
      const py = (0.2 + ((i * 31.1) % 0.62)) * S;
      const r = 24 + (i % 6) * 14;
      const g = x.createRadialGradient(px, py, r * 0.1, px, py, r);
      const isWarm = py > S * 0.55;
      if (isWarm) {
        g.addColorStop(0, 'rgba(92, 34, 16, 0.55)');
        g.addColorStop(0.55, 'rgba(48, 22, 16, 0.34)');
        g.addColorStop(1, 'rgba(24, 12, 10, 0)');
      } else {
        g.addColorStop(0, 'rgba(34, 24, 24, 0.58)');
        g.addColorStop(0.55, 'rgba(26, 20, 22, 0.28)');
        g.addColorStop(1, 'rgba(18, 14, 16, 0)');
      }
      x.fillStyle = g;
      // Draw tiled horizontally
      for (const ox of [-S, 0, S]) {
        x.beginPath();
        x.arc(px + ox, py, r, 0, Math.PI * 2);
        x.fill();
      }
    }
    x.globalCompositeOperation = 'destination-in';
    const mask = x.createLinearGradient(0, 0, 0, S);
    mask.addColorStop(0, 'rgba(255,255,255,0)');
    mask.addColorStop(0.28, 'rgba(255,255,255,0.85)');
    mask.addColorStop(0.8, 'rgba(255,255,255,0.9)');
    mask.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = mask;
    x.fillRect(0, 0, S, S);
    x.globalCompositeOperation = 'source-over';
  }, 256, 4);
  _tornadoSmokeWispTex.wrapS = THREE.RepeatWrapping;
  _tornadoSmokeWispTex.wrapT = THREE.ClampToEdgeWrapping;
  return _tornadoSmokeWispTex;
}

let _skyLaunchStreamTex: THREE.CanvasTexture | null = null;
/**
 * Seamless 512x512 high-velocity sky-gale & golden sunbeam updraft texture
 * with sweeping slipstream streaks and radiant cloud-shear filaments.
 */
export function getSkyLaunchStreamTex(): THREE.CanvasTexture {
  if (_skyLaunchStreamTex) return _skyLaunchStreamTex;
  _skyLaunchStreamTex = mkTex((x, S) => {
    x.clearRect(0, 0, S, S);
    const veil = x.createLinearGradient(0, 0, 0, S);
    veil.addColorStop(0, 'rgba(186, 230, 253, 0)');
    veil.addColorStop(0.18, 'rgba(56, 189, 248, 0.22)');
    veil.addColorStop(0.52, 'rgba(125, 211, 252, 0.26)');
    veil.addColorStop(0.85, 'rgba(254, 240, 138, 0.24)');
    veil.addColorStop(1, 'rgba(255, 255, 255, 0)');
    x.fillStyle = veil;
    x.fillRect(0, 0, S, S);

    x.save();
    x.lineCap = 'round';
    // Sweeping tileable diagonal wind-shear & solar beam ribbons
    for (let i = 0; i < 28; i++) {
      const seed = (i * 113.7) % 360;
      const yBase = (i / 28) * S;
      const isGold = i % 4 === 0;
      const isWhiteCore = i % 6 === 0;
      const strokeW = isWhiteCore ? 6 : 8 + (i % 4) * 5;
      const strokeCol = isWhiteCore
        ? 'rgba(255, 255, 255, 0.88)'
        : isGold
          ? 'rgba(254, 240, 138, 0.78)'
          : i % 2 === 0
            ? 'rgba(125, 211, 252, 0.74)'
            : 'rgba(56, 189, 248, 0.56)';
      for (let wrap = -1; wrap <= 1; wrap++) {
        x.beginPath();
        const pts = 24;
        for (let s = 0; s <= pts; s++) {
          const u = s / pts;
          const px = u * S + wrap * S;
          const wave = Math.sin(u * Math.PI * 4 + seed * 0.08) * 14 + Math.cos(u * Math.PI * 6 - seed * 0.05) * 6;
          const py = ((yBase - u * S * 0.58 + wave) % S + S) % S;
          if (s === 0) x.moveTo(px, py);
          else {
            const prevU = (s - 1) / pts;
            const prevWave = Math.sin(prevU * Math.PI * 4 + seed * 0.08) * 14 + Math.cos(prevU * Math.PI * 6 - seed * 0.05) * 6;
            const prevPy = ((yBase - prevU * S * 0.58 + prevWave) % S + S) % S;
            if (Math.abs(py - prevPy) > S * 0.5) x.moveTo(px, py);
            else x.lineTo(px, py);
          }
        }
        x.strokeStyle = strokeCol;
        x.lineWidth = strokeW;
        x.globalAlpha = 0.76;
        x.stroke();
      }
    }

    // Fine vertical ascending wind needles & light motes
    x.globalAlpha = 1;
    for (let k = 0; k < 56; k++) {
      const lx = ((k * 67.31) % 1) * S;
      const ly = ((k * 39.17) % 1) * S;
      const len = 18 + (k % 5) * 12;
      const grad = x.createLinearGradient(lx, ly + len, lx + 4, ly);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      grad.addColorStop(0.5, k % 3 === 0 ? 'rgba(254, 249, 195, 0.92)' : 'rgba(224, 242, 254, 0.86)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      x.strokeStyle = grad;
      x.lineWidth = 1.6 + (k % 3) * 0.7;
      x.beginPath();
      x.moveTo(lx, ly + len);
      x.lineTo(lx + 4, ly);
      x.stroke();
    }

    x.globalCompositeOperation = 'destination-in';
    const mask = x.createLinearGradient(0, 0, 0, S);
    mask.addColorStop(0, 'rgba(255,255,255,0)');
    mask.addColorStop(0.1, 'rgba(255,255,255,0.92)');
    mask.addColorStop(0.86, 'rgba(255,255,255,0.94)');
    mask.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = mask;
    x.fillRect(0, 0, S, S);
    x.restore();
  }, 512, 8);
  _skyLaunchStreamTex.wrapS = THREE.RepeatWrapping;
  _skyLaunchStreamTex.wrapT = THREE.ClampToEdgeWrapping;
  return _skyLaunchStreamTex;
}

let _skyLaunchGroundSealTex: THREE.CanvasTexture | null = null;
/**
 * 512x512 radial wind-rose launch pad decal for Skylaunch ground contact.
 */
export function getSkyLaunchGroundSealTex(): THREE.CanvasTexture {
  if (_skyLaunchGroundSealTex) return _skyLaunchGroundSealTex;
  _skyLaunchGroundSealTex = mkTex((x, S) => {
    const c = S / 2;
    x.clearRect(0, 0, S, S);

    const glow = x.createRadialGradient(c, c, S * 0.03, c, c, c * 0.96);
    glow.addColorStop(0, 'rgba(254, 249, 195, 0.94)');
    glow.addColorStop(0.22, 'rgba(253, 224, 71, 0.72)');
    glow.addColorStop(0.45, 'rgba(56, 189, 248, 0.54)');
    glow.addColorStop(0.76, 'rgba(14, 165, 233, 0.24)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    x.fillStyle = glow;
    x.beginPath();
    x.arc(c, c, c * 0.96, 0, Math.PI * 2);
    x.fill();

    x.save();
    x.lineCap = 'round';
    // 8 swept turbine gale blades
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * Math.PI * 2;
      x.beginPath();
      const steps = 28;
      for (let s = 0; s <= steps; s++) {
        const f = s / steps;
        const r = (0.1 + f * 0.36) * S;
        const a = a0 + f * 1.45;
        const px = c + Math.cos(a) * r;
        const py = c + Math.sin(a) * r;
        if (s === 0) x.moveTo(px, py);
        else x.lineTo(px, py);
      }
      x.strokeStyle = i % 2 === 0 ? 'rgba(224, 242, 254, 0.86)' : 'rgba(254, 240, 138, 0.78)';
      x.lineWidth = i % 2 === 0 ? 7 : 5;
      x.stroke();
    }

    // Crisp inner solar compass & outer wind-rune ring
    x.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    x.lineWidth = 3;
    x.beginPath();
    x.arc(c, c, S * 0.23, 0, Math.PI * 2);
    x.stroke();

    x.strokeStyle = 'rgba(125, 211, 252, 0.68)';
    x.lineWidth = 4;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      x.beginPath();
      x.arc(c, c, S * 0.42, a, a + 0.62);
      x.stroke();
    }
    x.restore();
  }, 512, 8);
  _skyLaunchGroundSealTex.wrapS = _skyLaunchGroundSealTex.wrapT = THREE.ClampToEdgeWrapping;
  return _skyLaunchGroundSealTex;
}

let _ancientBarkVeinTex: THREE.CanvasTexture | null = null;
/**
 * Tileable 512x512 ancient gnarled bark texture with deep ridges, moss seams,
 * and luminous emerald-chartreuse sap veins for the recreated Tree root attack.
 */
export function getAncientBarkVeinTex(): THREE.CanvasTexture {
  if (_ancientBarkVeinTex) return _ancientBarkVeinTex;
  _ancientBarkVeinTex = mkTex((x, S) => {
    const base = x.createLinearGradient(0, 0, S, 0);
    base.addColorStop(0, '#2a1a10');
    base.addColorStop(0.28, '#3d2616');
    base.addColorStop(0.55, '#2c1c11');
    base.addColorStop(0.82, '#432b19');
    base.addColorStop(1, '#2a1a10');
    x.fillStyle = base;
    x.fillRect(0, 0, S, S);

    // Tileable longitudinal bark ridges & fibrous grain plates
    for (let i = 0; i < 42; i++) {
      const xBase = (i * 37.9 + 11) % S;
      const width = 10 + (i % 5) * 6;
      const swayAmp = 6 + (i % 4) * 4;
      const swayPh = i * 1.13;
      const shade = i % 3 === 0 ? '#1b1109' : i % 3 === 1 ? '#4d321c' : '#362113';

      x.save();
      x.strokeStyle = shade;
      x.lineWidth = width;
      x.lineCap = 'round';
      x.globalAlpha = 0.72;
      for (const ox of [-S, 0, S]) {
        x.beginPath();
        for (let s = 0; s <= 16; s++) {
          const v = s / 16;
          const px = xBase + ox + Math.sin(v * Math.PI * 2 + swayPh) * swayAmp;
          const py = v * S;
          if (s === 0) x.moveTo(px, py);
          else x.lineTo(px, py);
        }
        x.stroke();
      }
      x.restore();
    }

    // Fine diagonal bark plate splits and dark grain hatches
    x.save();
    x.lineCap = 'round';
    for (let i = 0; i < 95; i++) {
      const px = (i * 53.7) % S;
      const py = (i * 91.3) % S;
      const len = 18 + (i % 6) * 14;
      const drift = ((i % 7) - 3) * 4.5;
      x.strokeStyle = i % 4 === 0 ? 'rgba(18, 10, 5, 0.88)' : 'rgba(101, 69, 41, 0.44)';
      x.lineWidth = i % 4 === 0 ? 3.2 : 1.5;
      for (const oy of [-S, 0, S]) {
        x.beginPath();
        x.moveTo(px, py + oy);
        x.lineTo(px + drift, py + oy + len);
        x.stroke();
      }
    }
    x.restore();

    // Mossy forest-green crevices hugging bark fissures
    for (let i = 0; i < 28; i++) {
      const mx = (i * 71.13 + 19) % S;
      const my = (i * 117.7 + 43) % S;
      const rx = 14 + (i % 4) * 10;
      const ry = 28 + (i % 5) * 18;
      for (const oy of [-S, 0, S]) {
        for (const ox of [-S, 0, S]) {
          if (Math.abs(mx + ox - S * 0.5) > S * 0.9 || Math.abs(my + oy - S * 0.5) > S * 0.9) continue;
          const mg = x.createRadialGradient(mx + ox, my + oy, 2, mx + ox, my + oy, Math.max(rx, ry));
          mg.addColorStop(0, 'rgba(63, 128, 42, 0.62)');
          mg.addColorStop(0.55, 'rgba(42, 84, 30, 0.34)');
          mg.addColorStop(1, 'rgba(30, 60, 20, 0)');
          x.fillStyle = mg;
          x.beginPath();
          x.ellipse(mx + ox, my + oy, rx, ry, ((i % 5) - 2) * 0.14, 0, Math.PI * 2);
          x.fill();
        }
      }
    }

    // Glowing emerald-lime sap veins snaking vertically through the fissures
    x.save();
    x.lineCap = 'round';
    x.lineJoin = 'round';
    for (let vIdx = 0; vIdx < 7; vIdx++) {
      const baseV = (vIdx + 0.5) * (S / 7);
      const ph = vIdx * 1.9;
      for (const ox of [-S, 0, S]) {
        x.beginPath();
        for (let s = 0; s <= 24; s++) {
          const t = s / 24;
          const px = baseV + ox + Math.sin(t * Math.PI * 2 + ph) * 18 + Math.sin(t * Math.PI * 4 - ph * 0.6) * 7;
          const py = t * S;
          if (s === 0) x.moveTo(px, py);
          else x.lineTo(px, py);
        }
        x.strokeStyle = 'rgba(74, 222, 128, 0.38)';
        x.lineWidth = 10;
        x.stroke();

        x.strokeStyle = 'rgba(190, 242, 100, 0.9)';
        x.lineWidth = 2.6;
        x.stroke();
      }
    }
    x.restore();
  }, 512, 8);
  _ancientBarkVeinTex.wrapS = _ancientBarkVeinTex.wrapT = THREE.RepeatWrapping;
  return _ancientBarkVeinTex;
}

let _rootSigilGroundTex: THREE.CanvasTexture | null = null;
/**
 * 512x512 radial earthen crater + interlocking root mandala decal for Tree root attack.
 */
export function getRootSigilGroundTex(): THREE.CanvasTexture {
  if (_rootSigilGroundTex) return _rootSigilGroundTex;
  _rootSigilGroundTex = mkTex((x, S) => {
    const c = S / 2;
    x.clearRect(0, 0, S, S);

    // Rich torn-earth base & moss halo
    const earth = x.createRadialGradient(c, c, S * 0.04, c, c, c * 0.95);
    earth.addColorStop(0, 'rgba(34, 20, 10, 0.96)');
    earth.addColorStop(0.28, 'rgba(54, 34, 18, 0.88)');
    earth.addColorStop(0.54, 'rgba(42, 68, 28, 0.66)');
    earth.addColorStop(0.8, 'rgba(32, 52, 22, 0.28)');
    earth.addColorStop(1, 'rgba(0, 0, 0, 0)');
    x.fillStyle = earth;
    x.beginPath();
    x.arc(c, c, c * 0.95, 0, Math.PI * 2);
    x.fill();

    // Inner glowing emerald sap pool
    const sap = x.createRadialGradient(c, c, 4, c, c, S * 0.24);
    sap.addColorStop(0, 'rgba(190, 242, 100, 0.85)');
    sap.addColorStop(0.45, 'rgba(74, 222, 128, 0.42)');
    sap.addColorStop(1, 'rgba(34, 197, 94, 0)');
    x.fillStyle = sap;
    x.beginPath();
    x.arc(c, c, S * 0.24, 0, Math.PI * 2);
    x.fill();

    x.save();
    x.lineCap = 'round';
    // 12 radial earth-cracking root fractures
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * Math.PI * 2;
      const isMajor = i % 2 === 0;
      const steps = 18;
      x.beginPath();
      for (let s = 0; s <= steps; s++) {
        const f = s / steps;
        const r = (0.08 + f * (isMajor ? 0.39 : 0.3)) * S;
        const wobble = Math.sin(f * 10 + i * 2.1) * (0.045 + f * 0.09);
        const px = c + Math.cos(a0 + wobble) * r;
        const py = c + Math.sin(a0 + wobble) * r;
        if (s === 0) x.moveTo(px, py);
        else x.lineTo(px, py);
      }
      x.strokeStyle = 'rgba(18, 10, 5, 0.92)';
      x.lineWidth = isMajor ? 10 : 6;
      x.stroke();

      x.strokeStyle = isMajor ? 'rgba(134, 239, 172, 0.9)' : 'rgba(74, 222, 128, 0.68)';
      x.lineWidth = isMajor ? 3 : 2;
      x.stroke();
    }

    // Concentric druidic vine seal rings
    x.strokeStyle = 'rgba(163, 230, 53, 0.72)';
    x.lineWidth = 3.5;
    x.beginPath();
    x.arc(c, c, S * 0.22, 0, Math.PI * 2);
    x.stroke();

    x.strokeStyle = 'rgba(74, 222, 128, 0.56)';
    x.lineWidth = 4;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      x.beginPath();
      x.arc(c, c, S * 0.36, a + 0.06, a + 0.56);
      x.stroke();
      x.fillStyle = 'rgba(217, 249, 157, 0.9)';
      x.beginPath();
      x.arc(c + Math.cos(a + 0.06) * S * 0.36, c + Math.sin(a + 0.06) * S * 0.36, 4.2, 0, Math.PI * 2);
      x.fill();
    }
    x.restore();
  }, 512, 8);
  _rootSigilGroundTex.wrapS = _rootSigilGroundTex.wrapT = THREE.ClampToEdgeWrapping;
  return _rootSigilGroundTex;
}

let _rootLeafClusterTex: THREE.CanvasTexture | null = null;
/**
 * 256x256 botanical emerald leaf-sprig alpha texture for root foliage bursts.
 */
export function getRootLeafClusterTex(): THREE.CanvasTexture {
  if (_rootLeafClusterTex) return _rootLeafClusterTex;
  _rootLeafClusterTex = mkTex((x, S) => {
    x.clearRect(0, 0, S, S);
    const drawLeaf = (cx: number, cy: number, len: number, wid: number, ang: number, cLight: string, cDark: string) => {
      x.save();
      x.translate(cx, cy);
      x.rotate(ang);
      const g = x.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, cDark);
      g.addColorStop(0.55, cLight);
      g.addColorStop(1, '#d9f99d');
      x.fillStyle = g;
      x.beginPath();
      x.moveTo(0, 0);
      x.bezierCurveTo(len * 0.25, -wid, len * 0.72, -wid * 0.65, len, 0);
      x.bezierCurveTo(len * 0.72, wid * 0.65, len * 0.25, wid, 0, 0);
      x.closePath();
      x.fill();
      x.strokeStyle = 'rgba(22, 60, 18, 0.7)';
      x.lineWidth = 2;
      x.stroke();

      x.beginPath();
      x.moveTo(len * 0.08, 0);
      x.lineTo(len * 0.88, 0);
      x.strokeStyle = 'rgba(217, 249, 157, 0.82)';
      x.lineWidth = 1.8;
      x.stroke();
      x.restore();
    };

    const bx = S * 0.28;
    const by = S * 0.76;
    drawLeaf(bx, by, S * 0.56, S * 0.16, -1.28, '#22c55e', '#14532d');
    drawLeaf(bx, by, S * 0.5, S * 0.14, -0.35, '#4ade80', '#166534');
    drawLeaf(bx, by, S * 0.68, S * 0.18, -0.82, '#65a30d', '#14532d');

    x.strokeStyle = '#4a3019';
    x.lineWidth = 6;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(S * 0.18, S * 0.86);
    x.lineTo(bx + S * 0.06, by - S * 0.06);
    x.stroke();
  }, 256, 4);
  _rootLeafClusterTex.wrapS = _rootLeafClusterTex.wrapT = THREE.ClampToEdgeWrapping;
  return _rootLeafClusterTex;
}

let _graveBoneTex: THREE.CanvasTexture | null = null;
/**
 * Tileable 512x512 weathered ancient bone / obsidian-ash texture with hairline cracks,
 * grave dust mottling, and glowing violet-amethyst necrotic rune veins.
 */
export function getGraveBoneTex(): THREE.CanvasTexture {
  if (_graveBoneTex) return _graveBoneTex;
  _graveBoneTex = mkTex((x, S) => {
    const base = x.createLinearGradient(0, 0, S, 0);
    base.addColorStop(0, '#1d142a');
    base.addColorStop(0.28, '#322444');
    base.addColorStop(0.54, '#241a34');
    base.addColorStop(0.8, '#3c2e50');
    base.addColorStop(1, '#1d142a');
    x.fillStyle = base;
    x.fillRect(0, 0, S, S);

    // Striated bleached-ash bone grain & weathered grave-soot mottling
    for (let i = 0; i < 48; i++) {
      const bx = (i * 33.7 + 13) % S;
      const bw = 6 + (i % 5) * 5;
      x.save();
      x.strokeStyle = i % 3 === 0 ? 'rgba(205, 192, 224, 0.16)' : i % 3 === 1 ? 'rgba(12, 6, 20, 0.5)' : 'rgba(120, 96, 150, 0.18)';
      x.lineWidth = bw;
      x.lineCap = 'round';
      for (const ox of [-S, 0, S]) {
        x.beginPath();
        for (let s = 0; s <= 12; s++) {
          const v = s / 12;
          const px = bx + ox + Math.sin(v * Math.PI * 2 + i * 0.9) * 8;
          const py = v * S;
          if (s === 0) x.moveTo(px, py);
          else x.lineTo(px, py);
        }
        x.stroke();
      }
      x.restore();
    }

    // Fine fracture cracks etched across the skeletal plating
    x.save();
    x.lineCap = 'round';
    for (let i = 0; i < 42; i++) {
      let cx = (i * 67.3) % S;
      let cy = (i * 109.1) % S;
      x.beginPath();
      x.moveTo(cx, cy);
      for (let seg = 0; seg < 4; seg++) {
        cx += ((i * 17 + seg * 29) % 28) - 14;
        cy += 16 + ((i + seg * 7) % 18);
        x.lineTo(cx, cy);
      }
      x.strokeStyle = i % 3 === 0 ? 'rgba(10, 4, 18, 0.85)' : 'rgba(192, 132, 252, 0.25)';
      x.lineWidth = i % 3 === 0 ? 2.4 : 1.4;
      x.stroke();
    }
    x.restore();

    // Glowing amethyst-lavender necrotic veins pulsing up the arm
    x.save();
    x.lineCap = 'round';
    for (let vIdx = 0; vIdx < 6; vIdx++) {
      const baseV = (vIdx + 0.5) * (S / 6);
      const ph = vIdx * 1.7;
      for (const ox of [-S, 0, S]) {
        x.beginPath();
        for (let s = 0; s <= 22; s++) {
          const t = s / 22;
          const px = baseV + ox + Math.sin(t * Math.PI * 2 + ph) * 16 + Math.cos(t * Math.PI * 4 - ph) * 6;
          const py = t * S;
          if (s === 0) x.moveTo(px, py);
          else x.lineTo(px, py);
        }
        x.strokeStyle = 'rgba(168, 85, 247, 0.42)';
        x.lineWidth = 9;
        x.stroke();
        x.strokeStyle = 'rgba(233, 213, 255, 0.92)';
        x.lineWidth = 2.4;
        x.stroke();
      }
    }
    x.restore();
  }, 512, 8);
  _graveBoneTex.wrapS = _graveBoneTex.wrapT = THREE.RepeatWrapping;
  return _graveBoneTex;
}

let _graveRiftGroundTex: THREE.CanvasTexture | null = null;
/**
 * 512x512 cracked abyssal grave pit + occult necromantic sigil decal.
 */
export function getGraveRiftGroundTex(): THREE.CanvasTexture {
  if (_graveRiftGroundTex) return _graveRiftGroundTex;
  _graveRiftGroundTex = mkTex((x, S) => {
    const c = S / 2;
    x.clearRect(0, 0, S, S);

    // Abyssal void sinkhole base
    const pit = x.createRadialGradient(c, c, S * 0.04, c, c, c * 0.96);
    pit.addColorStop(0, 'rgba(3, 1, 8, 0.98)');
    pit.addColorStop(0.32, 'rgba(18, 6, 36, 0.94)');
    pit.addColorStop(0.62, 'rgba(64, 22, 118, 0.68)');
    pit.addColorStop(0.84, 'rgba(107, 33, 168, 0.25)');
    pit.addColorStop(1, 'rgba(0, 0, 0, 0)');
    x.fillStyle = pit;
    x.beginPath();
    x.arc(c, c, c * 0.96, 0, Math.PI * 2);
    x.fill();

    x.save();
    x.lineCap = 'round';
    // 10 jagged slab cracks radiating outward from the open grave
    for (let i = 0; i < 10; i++) {
      const a0 = (i / 10) * Math.PI * 2;
      const major = i % 2 === 0;
      x.beginPath();
      for (let s = 0; s <= 14; s++) {
        const f = s / 14;
        const r = (0.14 + f * (major ? 0.34 : 0.26)) * S;
        const wob = Math.sin(f * 11 + i * 2.3) * 0.07;
        const px = c + Math.cos(a0 + wob) * r;
        const py = c + Math.sin(a0 + wob) * r;
        if (s === 0) x.moveTo(px, py);
        else x.lineTo(px, py);
      }
      x.strokeStyle = 'rgba(10, 3, 18, 0.95)';
      x.lineWidth = major ? 9 : 5;
      x.stroke();
      x.strokeStyle = major ? 'rgba(216, 180, 254, 0.88)' : 'rgba(168, 85, 247, 0.65)';
      x.lineWidth = major ? 2.6 : 1.6;
      x.stroke();
    }

    // Concentric cursed occult rune ring
    x.strokeStyle = 'rgba(192, 132, 252, 0.78)';
    x.lineWidth = 3.2;
    x.beginPath();
    x.arc(c, c, S * 0.29, 0, Math.PI * 2);
    x.stroke();

    // 5-point necromantic seal ticks (matching the 5 rising hands)
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
      const hx = c + Math.cos(a) * S * 0.33;
      const hy = c + Math.sin(a) * S * 0.33;
      x.strokeStyle = 'rgba(233, 213, 255, 0.82)';
      x.lineWidth = 3;
      x.beginPath();
      x.arc(hx, hy, S * 0.055, 0, Math.PI * 2);
      x.stroke();

      x.fillStyle = 'rgba(168, 85, 247, 0.55)';
      x.beginPath();
      x.arc(hx, hy, S * 0.032, 0, Math.PI * 2);
      x.fill();
    }

    // Broken outer binding arc segments
    x.strokeStyle = 'rgba(147, 51, 234, 0.65)';
    x.lineWidth = 4;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      x.beginPath();
      x.arc(c, c, S * 0.42, a + 0.09, a + 0.52);
      x.stroke();
    }
    x.restore();
  }, 512, 8);
  _graveRiftGroundTex.wrapS = _graveRiftGroundTex.wrapT = THREE.ClampToEdgeWrapping;
  return _graveRiftGroundTex;
}

let _graveWispTex: THREE.CanvasTexture | null = null;
/**
 * 256x256 wispy spectral soul-mist sprite texture for rising Grave hands fog.
 */
export function getGraveWispTex(): THREE.CanvasTexture {
  if (_graveWispTex) return _graveWispTex;
  _graveWispTex = mkTex((x, S) => {
    const c = S / 2;
    x.clearRect(0, 0, S, S);
    for (let i = 0; i < 6; i++) {
      const ox = c + Math.sin(i * 1.9) * S * 0.14;
      const oy = c + Math.cos(i * 2.3) * S * 0.14;
      const rad = S * (0.28 + (i % 3) * 0.06);
      const g = x.createRadialGradient(ox, oy, 2, ox, oy, rad);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(233, 213, 255, 0.48)' : 'rgba(168, 85, 247, 0.42)');
      g.addColorStop(0.5, 'rgba(107, 33, 168, 0.22)');
      g.addColorStop(1, 'rgba(20, 4, 40, 0)');
      x.fillStyle = g;
      x.beginPath();
      x.arc(ox, oy, rad, 0, Math.PI * 2);
      x.fill();
    }
  }, 256, 4);
  _graveWispTex.wrapS = _graveWispTex.wrapT = THREE.ClampToEdgeWrapping;
  return _graveWispTex;
}

let _blackHoleAccretionTex: THREE.CanvasTexture | null = null;
/**
 * 512x512 relativistic accretion disk texture featuring coiled plasma lanes,
 * hot photon inner rim, and dusty nebula shear tapering into space.
 */
export function getBlackHoleAccretionTex(): THREE.CanvasTexture {
  if (_blackHoleAccretionTex) return _blackHoleAccretionTex;
  _blackHoleAccretionTex = mkTex((x, S) => {
    const c = S / 2;
    x.clearRect(0, 0, S, S);

    // Base radial accretion glow disc
    const base = x.createRadialGradient(c, c, S * 0.11, c, c, c * 0.96);
    base.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
    base.addColorStop(0.14, 'rgba(254, 240, 255, 0.95)');
    base.addColorStop(0.28, 'rgba(216, 180, 254, 0.85)');
    base.addColorStop(0.54, 'rgba(147, 51, 234, 0.52)');
    base.addColorStop(0.78, 'rgba(88, 28, 135, 0.22)');
    base.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    x.fillStyle = base;
    x.beginPath();
    x.arc(c, c, c * 0.96, 0, Math.PI * 2);
    x.fill();

    // Sweeping spiral accretion plasma wisps
    x.save();
    x.lineCap = 'round';
    for (let arm = 0; arm < 14; arm++) {
      const a0 = (arm / 14) * Math.PI * 2;
      const isHot = arm % 3 === 0;
      x.beginPath();
      const steps = 36;
      for (let s = 0; s <= steps; s++) {
        const f = s / steps;
        const r = (0.14 + f * 0.34) * S;
        const a = a0 + f * 3.1 + Math.sin(f * 5 + arm) * 0.18;
        const px = c + Math.cos(a) * r;
        const py = c + Math.sin(a) * r;
        if (s === 0) x.moveTo(px, py);
        else x.lineTo(px, py);
      }
      x.strokeStyle = isHot ? 'rgba(255, 255, 255, 0.72)' : 'rgba(192, 132, 252, 0.45)';
      x.lineWidth = isHot ? 6 : 11;
      x.stroke();
    }

    // Crisp inner photon ring highlight
    x.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    x.lineWidth = 4.5;
    x.beginPath();
    x.arc(c, c, S * 0.155, 0, Math.PI * 2);
    x.stroke();

    // Punch clean black central event-horizon cutout
    x.globalCompositeOperation = 'destination-out';
    const hole = x.createRadialGradient(c, c, 0, c, c, S * 0.145);
    hole.addColorStop(0, 'rgba(0,0,0,1)');
    hole.addColorStop(0.75, 'rgba(0,0,0,0.98)');
    hole.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = hole;
    x.beginPath();
    x.arc(c, c, S * 0.145, 0, Math.PI * 2);
    x.fill();
    x.restore();
  }, 512, 8);
  _blackHoleAccretionTex.wrapS = _blackHoleAccretionTex.wrapT = THREE.ClampToEdgeWrapping;
  return _blackHoleAccretionTex;
}

let _blackHoleLensingHaloTex: THREE.CanvasTexture | null = null;
/**
 * 512x512 Einstein gravitational lensing ring + radial light-shear filaments.
 */
export function getBlackHoleLensingHaloTex(): THREE.CanvasTexture {
  if (_blackHoleLensingHaloTex) return _blackHoleLensingHaloTex;
  _blackHoleLensingHaloTex = mkTex((x, S) => {
    const c = S / 2;
    x.clearRect(0, 0, S, S);

    // Subtle lensing ring peak around ~0.34*S
    const ring = x.createRadialGradient(c, c, S * 0.18, c, c, S * 0.48);
    ring.addColorStop(0.0, 'rgba(0,0,0,0)');
    ring.addColorStop(0.28, 'rgba(243, 232, 255, 0.9)');
    ring.addColorStop(0.45, 'rgba(192, 132, 252, 0.56)');
    ring.addColorStop(0.76, 'rgba(107, 33, 168, 0.16)');
    ring.addColorStop(1.0, 'rgba(0,0,0,0)');
    x.fillStyle = ring;
    x.beginPath();
    x.arc(c, c, S * 0.48, 0, Math.PI * 2);
    x.fill();

    // Fine bent light filaments arcing around the Einstein ring
    x.save();
    x.lineCap = 'round';
    for (let i = 0; i < 24; i++) {
      const a0 = (i / 24) * Math.PI * 2;
      const r = (0.27 + (i % 5) * 0.032) * S;
      const span = 0.35 + (i % 3) * 0.25;
      x.strokeStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.72)' : 'rgba(216, 180, 254, 0.48)';
      x.lineWidth = i % 2 === 0 ? 2.6 : 4;
      x.beginPath();
      x.arc(c, c, r, a0, a0 + span);
      x.stroke();
    }
    x.restore();
  }, 512, 8);
  _blackHoleLensingHaloTex.wrapS = _blackHoleLensingHaloTex.wrapT = THREE.ClampToEdgeWrapping;
  return _blackHoleLensingHaloTex;
}

let _meteoricBeamCoreTex: THREE.CanvasTexture | null = null;
/**
 * Tileable 512x256 cosmic-purple plasma beam texture with incandescent axial lanes,
 * helical energy striations, and sparkling astral dust flecks.
 */
export function getMeteoricBeamCoreTex(): THREE.CanvasTexture {
  if (_meteoricBeamCoreTex) return _meteoricBeamCoreTex;
  _meteoricBeamCoreTex = mkTex((x, S) => {
    const W = S;
    const H = S;
    const bg = x.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0.0, 'rgba(88, 28, 135, 0.2)');
    bg.addColorStop(0.28, 'rgba(168, 85, 247, 0.65)');
    bg.addColorStop(0.5, 'rgba(255, 245, 255, 0.98)');
    bg.addColorStop(0.72, 'rgba(168, 85, 247, 0.65)');
    bg.addColorStop(1.0, 'rgba(88, 28, 135, 0.2)');
    x.fillStyle = bg;
    x.fillRect(0, 0, W, H);

    // Sweeping horizontal relativistic plasma streaks (tile smoothly across X)
    x.save();
    x.lineCap = 'round';
    for (let i = 0; i < 28; i++) {
      const yBase = ((i + 0.5) / 28) * H;
      const centerProx = 1 - Math.abs(yBase / H - 0.5) * 2;
      const amp = 4 + (1 - centerProx) * 18;
      const freq = 1 + (i % 3);
      const phase = i * 1.4;
      x.beginPath();
      for (let px = 0; px <= W; px += 8) {
        const u = px / W;
        const py = yBase + Math.sin(u * Math.PI * 2 * freq + phase) * amp;
        if (px === 0) x.moveTo(px, py);
        else x.lineTo(px, py);
      }
      x.strokeStyle =
        centerProx > 0.62
          ? 'rgba(255, 255, 255, 0.78)'
          : i % 2 === 0
            ? 'rgba(240, 171, 252, 0.52)'
            : 'rgba(192, 38, 211, 0.42)';
      x.lineWidth = centerProx > 0.62 ? 5.5 : 8.5;
      x.stroke();
    }

    // Diagonal crackling helical plasma bands
    for (let k = 0; k < 6; k++) {
      const x0 = (k / 6) * W;
      x.beginPath();
      x.moveTo(x0, 0);
      x.quadraticCurveTo(x0 + W * 0.14, H * 0.5, x0 + W * 0.26, H);
      x.strokeStyle = 'rgba(253, 244, 255, 0.52)';
      x.lineWidth = 4;
      x.stroke();
    }

    // Crisp astral starlight flecks drifting inside the beam
    for (let s = 0; s < 55; s++) {
      const sx = ((s * 97.3) % 1) * W;
      const sy = ((Math.sin(s * 12.7) * 0.5 + 0.5) * 0.8 + 0.1) * H;
      const sr = 1.6 + (s % 4) * 1.2;
      x.fillStyle = s % 3 === 0 ? 'rgba(255, 255, 255, 0.95)' : 'rgba(245, 208, 254, 0.72)';
      x.beginPath();
      x.arc(sx, sy, sr, 0, Math.PI * 2);
      x.fill();
    }
    x.restore();
  }, 512, 8);
  _meteoricBeamCoreTex.wrapS = _meteoricBeamCoreTex.wrapT = THREE.RepeatWrapping;
  return _meteoricBeamCoreTex;
}

let _meteoricImpactSealTex: THREE.CanvasTexture | null = null;
/**
 * 512x512 supernova starburst corona & shattered-star seal texture for Meteoric Beam impacts and muzzle.
 */
export function getMeteoricImpactSealTex(): THREE.CanvasTexture {
  if (_meteoricImpactSealTex) return _meteoricImpactSealTex;
  _meteoricImpactSealTex = mkTex((x, S) => {
    const c = S / 2;
    x.clearRect(0, 0, S, S);

    const glow = x.createRadialGradient(c, c, S * 0.04, c, c, c * 0.96);
    glow.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    glow.addColorStop(0.18, 'rgba(245, 208, 254, 0.92)');
    glow.addColorStop(0.42, 'rgba(192, 38, 211, 0.58)');
    glow.addColorStop(0.72, 'rgba(107, 33, 168, 0.24)');
    glow.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    x.fillStyle = glow;
    x.beginPath();
    x.arc(c, c, c * 0.96, 0, Math.PI * 2);
    x.fill();

    // Jagged radiating supernova energy spikes
    x.save();
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const len = S * (i % 2 === 0 ? 0.45 : 0.31 + (i % 3) * 0.04);
      const halfSpan = i % 2 === 0 ? 0.065 : 0.045;
      x.beginPath();
      x.moveTo(c + Math.cos(a - halfSpan) * S * 0.1, c + Math.sin(a - halfSpan) * S * 0.1);
      x.lineTo(c + Math.cos(a) * len, c + Math.sin(a) * len);
      x.lineTo(c + Math.cos(a + halfSpan) * S * 0.1, c + Math.sin(a + halfSpan) * S * 0.1);
      x.closePath();
      x.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.82)' : 'rgba(232, 121, 249, 0.62)';
      x.fill();
    }

    // Concentric arcane shock rings
    x.strokeStyle = 'rgba(250, 232, 255, 0.78)';
    x.lineWidth = 4;
    x.beginPath();
    x.arc(c, c, S * 0.24, 0, Math.PI * 2);
    x.stroke();

    x.strokeStyle = 'rgba(192, 132, 252, 0.56)';
    x.lineWidth = 3;
    x.setLineDash([16, 10]);
    x.beginPath();
    x.arc(c, c, S * 0.36, 0, Math.PI * 2);
    x.stroke();
    x.restore();
  }, 512, 8);
  _meteoricImpactSealTex.wrapS = _meteoricImpactSealTex.wrapT = THREE.ClampToEdgeWrapping;
  return _meteoricImpactSealTex;
}

let _leviathanScaleTex: THREE.CanvasTexture | null = null;
/**
 * 512x512 seamless deep-ocean abyssal sea-serpent scales and bioluminescent lateral markings.
 */
export function getLeviathanScaleTex(): THREE.CanvasTexture {
  if (_leviathanScaleTex) return _leviathanScaleTex;
  _leviathanScaleTex = mkTex((x, S) => {
    const grad = x.createLinearGradient(0, 0, S, S);
    grad.addColorStop(0, '#031222');
    grad.addColorStop(0.5, '#072744');
    grad.addColorStop(1, '#04172b');
    x.fillStyle = grad;
    x.fillRect(0, 0, S, S);

    // Subtle deep-sea dermal mottling
    for (let i = 0; i < 42; i++) {
      const rx = ((i * 97) % S);
      const ry = ((i * 151) % S);
      const rad = 28 + (i % 5) * 14;
      const g = x.createRadialGradient(rx, ry, 2, rx, ry, rad);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(14, 165, 233, 0.16)' : 'rgba(2, 132, 199, 0.14)');
      g.addColorStop(1, 'rgba(3, 18, 34, 0)');
      x.fillStyle = g;
      x.beginPath();
      x.arc(rx, ry, rad, 0, Math.PI * 2);
      x.fill();
    }

    // Overlapping armored leviathan scale rows (tiling cleanly across X and Y)
    const cols = 12;
    const rows = 14;
    const cellW = S / cols;
    const cellH = S / rows;
    for (let r = -1; r <= rows; r++) {
      const offsetX = (r % 2) * (cellW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const cx = c * cellW + offsetX;
        const cy = r * cellH;
        const sg = x.createRadialGradient(cx, cy - cellH * 0.1, 2, cx, cy, cellW * 0.68);
        sg.addColorStop(0, '#0e4a73');
        sg.addColorStop(0.55, '#072f4f');
        sg.addColorStop(0.88, '#021526');
        sg.addColorStop(1, '#010a14');

        x.beginPath();
        x.arc(cx, cy, cellW * 0.54, 0, Math.PI, false);
        x.quadraticCurveTo(cx - cellW * 0.3, cy - cellH * 0.45, cx, cy - cellH * 0.6);
        x.quadraticCurveTo(cx + cellW * 0.3, cy - cellH * 0.45, cx + cellW * 0.54, cy);
        x.closePath();
        x.fillStyle = sg;
        x.fill();

        // Bioluminescent turquoise scale rim highlight
        x.strokeStyle = (r + c) % 3 === 0 ? 'rgba(103, 232, 249, 0.52)' : 'rgba(56, 189, 248, 0.28)';
        x.lineWidth = 1.6;
        x.stroke();
      }
    }

    // Lateral bioluminescent nerve-stripe nodes
    for (let r = 0; r < rows; r++) {
      const ny = (r + 0.5) * cellH;
      for (const nx of [S * 0.25, S * 0.75]) {
        const bg = x.createRadialGradient(nx, ny, 0, nx, ny, 10);
        bg.addColorStop(0, 'rgba(165, 243, 252, 0.92)');
        bg.addColorStop(0.45, 'rgba(34, 211, 238, 0.45)');
        bg.addColorStop(1, 'rgba(34, 211, 238, 0)');
        x.fillStyle = bg;
        x.beginPath();
        x.arc(nx, ny, 10, 0, Math.PI * 2);
        x.fill();
      }
    }
  }, 512, 8);
  _leviathanScaleTex.wrapS = _leviathanScaleTex.wrapT = THREE.RepeatWrapping;
  return _leviathanScaleTex;
}

let _leviathanWhirlpoolTex: THREE.CanvasTexture | null = null;
/**
 * 512x512 sunken abyssal maelstrom whirlpool texture with ink-black eye, logarithmic currents, and foaming sea spray.
 */
export function getLeviathanWhirlpoolTex(): THREE.CanvasTexture {
  if (_leviathanWhirlpoolTex) return _leviathanWhirlpoolTex;
  _leviathanWhirlpoolTex = mkTex((x, S) => {
    const c = S / 2;
    x.clearRect(0, 0, S, S);

    // Abyssal dark-trench to cerulean water base
    const base = x.createRadialGradient(c, c, S * 0.05, c, c, c * 0.96);
    base.addColorStop(0.0, 'rgba(1, 6, 15, 0.98)');
    base.addColorStop(0.18, 'rgba(3, 21, 42, 0.94)');
    base.addColorStop(0.45, 'rgba(6, 62, 106, 0.74)');
    base.addColorStop(0.74, 'rgba(14, 116, 168, 0.42)');
    base.addColorStop(1.0, 'rgba(14, 165, 233, 0)');
    x.fillStyle = base;
    x.beginPath();
    x.arc(c, c, c * 0.96, 0, Math.PI * 2);
    x.fill();

    // Logarithmic spiral foaming currents pulling into the abyssal eye
    x.save();
    x.lineCap = 'round';
    for (let arm = 0; arm < 14; arm++) {
      const startA = (arm / 14) * Math.PI * 2;
      x.beginPath();
      const steps = 42;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const r = THREE.MathUtils.lerp(S * 0.47, S * 0.1, u);
        const a = startA + u * 3.1;
        const px = c + Math.cos(a) * r;
        const py = c + Math.sin(a) * r;
        if (s === 0) x.moveTo(px, py);
        else x.lineTo(px, py);
      }
      x.strokeStyle = arm % 2 === 0 ? 'rgba(186, 230, 253, 0.56)' : 'rgba(34, 211, 238, 0.44)';
      x.lineWidth = arm % 2 === 0 ? 4.2 : 2.6;
      x.stroke();
    }

    // Sunken tidal rune arcs around the throat of the abyss
    x.strokeStyle = 'rgba(103, 232, 249, 0.58)';
    x.lineWidth = 2.4;
    for (let k = 0; k < 6; k++) {
      const a0 = (k / 6) * Math.PI * 2;
      x.beginPath();
      x.arc(c, c, S * 0.24, a0, a0 + 0.65);
      x.stroke();
    }
    x.restore();
  }, 512, 8);
  _leviathanWhirlpoolTex.wrapS = _leviathanWhirlpoolTex.wrapT = THREE.ClampToEdgeWrapping;
  return _leviathanWhirlpoolTex;
}

let _leviathanFinMembraneTex: THREE.CanvasTexture | null = null;
/**
 * 256x256 translucent bioluminescent spine-rayed fin & crest membrane texture for Leviathan dorsal crests, cheek fins, and hydro-wings.
 */
export function getLeviathanFinMembraneTex(): THREE.CanvasTexture {
  if (_leviathanFinMembraneTex) return _leviathanFinMembraneTex;
  _leviathanFinMembraneTex = mkTex((x, S) => {
    x.clearRect(0, 0, S, S);

    // Deep cerulean base membrane fading toward outer tips
    const grad = x.createLinearGradient(0, S, 0, 0);
    grad.addColorStop(0.0, 'rgba(7, 47, 79, 0.94)');
    grad.addColorStop(0.42, 'rgba(14, 116, 168, 0.72)');
    grad.addColorStop(0.78, 'rgba(56, 189, 248, 0.45)');
    grad.addColorStop(1.0, 'rgba(186, 230, 253, 0.08)');
    x.fillStyle = grad;
    x.fillRect(0, 0, S, S);

    // Radiating chitinous fin spines + glowing bioluminescent veins
    x.save();
    x.lineCap = 'round';
    const rays = 9;
    for (let i = 0; i < rays; i++) {
      const f = i / (rays - 1);
      const bx = S * (0.14 + f * 0.72);
      const tx = S * (0.04 + f * 0.92);
      const ctrlX = (bx + tx) * 0.5 + (f - 0.5) * 18;
      x.beginPath();
      x.moveTo(bx, S * 0.98);
      x.quadraticCurveTo(ctrlX, S * 0.48, tx, S * 0.04);
      x.strokeStyle = i % 2 === 0 ? 'rgba(165, 243, 252, 0.85)' : 'rgba(56, 189, 248, 0.65)';
      x.lineWidth = i % 2 === 0 ? 4.2 : 2.6;
      x.stroke();

      // Glowing bioluminescent bead near tip of major fin spines
      if (i % 2 === 0) {
        const bg = x.createRadialGradient(tx, S * 0.12, 0, tx, S * 0.12, 12);
        bg.addColorStop(0, 'rgba(224, 242, 254, 0.95)');
        bg.addColorStop(0.45, 'rgba(34, 211, 238, 0.5)');
        bg.addColorStop(1, 'rgba(34, 211, 238, 0)');
        x.fillStyle = bg;
        x.beginPath();
        x.arc(tx, S * 0.12, 12, 0, Math.PI * 2);
        x.fill();
      }
    }

    // Subtle scalloped edge mask at top edge so fins look organically webbed
    x.globalCompositeOperation = 'destination-in';
    const edgeMask = x.createLinearGradient(0, S, 0, 0);
    edgeMask.addColorStop(0, 'rgba(255,255,255,1)');
    edgeMask.addColorStop(0.75, 'rgba(255,255,255,0.9)');
    edgeMask.addColorStop(1, 'rgba(255,255,255,0.0)');
    x.fillStyle = edgeMask;
    x.fillRect(0, 0, S, S);
    x.restore();
  }, 256, 8);
  _leviathanFinMembraneTex.wrapS = _leviathanFinMembraneTex.wrapT = THREE.ClampToEdgeWrapping;
  return _leviathanFinMembraneTex;
}

let _infernoDrivePhotosphereTex: THREE.CanvasTexture | null = null;
/**
 * 512x512 boiling solar photosphere granulation texture with incandescent gold-white convection cells,
 * darker plasma lanes, and small sunspot umbrae for Inferno Drive.
 */
export function getInfernoDrivePhotosphereTex(): THREE.CanvasTexture {
  if (_infernoDrivePhotosphereTex) return _infernoDrivePhotosphereTex;
  _infernoDrivePhotosphereTex = mkTex((x, S) => {
    // Base fiery convection gradient
    x.fillStyle = '#5c1400';
    x.fillRect(0, 0, S, S);

    // Pseudo-random seeded cells so texture is deterministic and wraps cleanly across edges
    let seed = 0x51a9f2d;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };

    // Broad glowing plasma convection basins
    for (let i = 0; i < 65; i++) {
      const px = rng() * S;
      const py = rng() * S;
      const rad = 28 + rng() * 58;
      for (const ox of [-S, 0, S]) {
        for (const oy of [-S, 0, S]) {
          if (px + ox < -rad || px + ox > S + rad || py + oy < -rad || py + oy > S + rad) continue;
          const g = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, rad);
          g.addColorStop(0.0, 'rgba(255, 198, 72, 0.42)');
          g.addColorStop(0.5, 'rgba(234, 88, 12, 0.25)');
          g.addColorStop(1.0, 'rgba(124, 24, 0, 0)');
          x.fillStyle = g;
          x.beginPath();
          x.arc(px + ox, py + oy, rad, 0, Math.PI * 2);
          x.fill();
        }
      }
    }

    // Fine incandescent solar granules
    for (let i = 0; i < 320; i++) {
      const px = rng() * S;
      const py = rng() * S;
      const rad = 6 + rng() * 19;
      const hot = rng() > 0.35;
      for (const ox of [-S, 0, S]) {
        for (const oy of [-S, 0, S]) {
          if (px + ox < -rad || px + ox > S + rad || py + oy < -rad || py + oy > S + rad) continue;
          const g = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, rad);
          if (hot) {
            g.addColorStop(0.0, 'rgba(255, 251, 235, 0.85)');
            g.addColorStop(0.45, 'rgba(254, 240, 138, 0.62)');
            g.addColorStop(0.82, 'rgba(249, 115, 22, 0.22)');
            g.addColorStop(1.0, 'rgba(180, 40, 0, 0)');
          } else {
            g.addColorStop(0.0, 'rgba(253, 186, 116, 0.6)');
            g.addColorStop(0.55, 'rgba(220, 60, 0, 0.35)');
            g.addColorStop(1.0, 'rgba(90, 14, 0, 0)');
          }
          x.fillStyle = g;
          x.beginPath();
          x.arc(px + ox, py + oy, rad, 0, Math.PI * 2);
          x.fill();
        }
      }
    }

    // Darker sunspot umbrae ringed with molten amber rims for high-contrast read
    for (let i = 0; i < 9; i++) {
      const px = rng() * S;
      const py = rng() * S;
      const rad = 14 + rng() * 22;
      const g = x.createRadialGradient(px, py, rad * 0.15, px, py, rad);
      g.addColorStop(0.0, 'rgba(32, 6, 2, 0.82)');
      g.addColorStop(0.42, 'rgba(92, 18, 4, 0.56)');
      g.addColorStop(0.76, 'rgba(251, 146, 60, 0.28)');
      g.addColorStop(1.0, 'rgba(251, 146, 60, 0)');
      x.fillStyle = g;
      x.beginPath();
      x.arc(px, py, rad, 0, Math.PI * 2);
      x.fill();
    }
  }, 512, 8);
  _infernoDrivePhotosphereTex.wrapS = _infernoDrivePhotosphereTex.wrapT = THREE.RepeatWrapping;
  _infernoDrivePhotosphereTex.colorSpace = THREE.SRGBColorSpace;
  return _infernoDrivePhotosphereTex;
}

let _infernoDriveFlareTex: THREE.CanvasTexture | null = null;
/**
 * 512x512 radial solar coronal streamer & sunburst flare texture for Inferno Drive halo and prominence arcs.
 */
export function getInfernoDriveFlareTex(): THREE.CanvasTexture {
  if (_infernoDriveFlareTex) return _infernoDriveFlareTex;
  _infernoDriveFlareTex = mkTex((x, S) => {
    x.clearRect(0, 0, S, S);
    const c = S * 0.5;

    // Soft multi-tier coronal glow
    const bg = x.createRadialGradient(c, c, S * 0.03, c, c, S * 0.5);
    bg.addColorStop(0.0, 'rgba(255, 255, 245, 0.96)');
    bg.addColorStop(0.18, 'rgba(254, 240, 138, 0.78)');
    bg.addColorStop(0.42, 'rgba(251, 146, 60, 0.42)');
    bg.addColorStop(0.72, 'rgba(220, 38, 38, 0.14)');
    bg.addColorStop(1.0, 'rgba(180, 20, 0, 0)');
    x.fillStyle = bg;
    x.fillRect(0, 0, S, S);

    // Sweeping coronal streamer rays
    x.save();
    x.translate(c, c);
    const rays = 24;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + Math.sin(i * 3.1) * 0.08;
      const major = i % 3 === 0;
      const len = S * (major ? 0.47 : 0.31 + (i % 2) * 0.08);
      const w = major ? 15 : 8;
      x.save();
      x.rotate(a);
      const rg = x.createLinearGradient(0, 0, len, 0);
      rg.addColorStop(0.0, 'rgba(255, 251, 235, 0.9)');
      rg.addColorStop(0.28, major ? 'rgba(254, 240, 138, 0.65)' : 'rgba(251, 146, 60, 0.48)');
      rg.addColorStop(0.72, 'rgba(234, 88, 12, 0.18)');
      rg.addColorStop(1.0, 'rgba(234, 88, 12, 0)');
      x.fillStyle = rg;
      x.beginPath();
      x.moveTo(S * 0.04, -w * 0.45);
      x.quadraticCurveTo(len * 0.55, -w * 0.18, len, 0);
      x.quadraticCurveTo(len * 0.55, w * 0.18, S * 0.04, w * 0.45);
      x.closePath();
      x.fill();
      x.restore();
    }
    x.restore();
  }, 512, 8);
  _infernoDriveFlareTex.wrapS = _infernoDriveFlareTex.wrapT = THREE.ClampToEdgeWrapping;
  _infernoDriveFlareTex.colorSpace = THREE.SRGBColorSpace;
  return _infernoDriveFlareTex;
}

let _infernoDriveCraterTex: THREE.CanvasTexture | null = null;
/**
 * 512x512 molten solar impact crater decal with radiating magma fissures and outer scorch ring.
 */
export function getInfernoDriveCraterTex(): THREE.CanvasTexture {
  if (_infernoDriveCraterTex) return _infernoDriveCraterTex;
  _infernoDriveCraterTex = mkTex((x, S) => {
    x.clearRect(0, 0, S, S);
    const c = S * 0.5;

    // Charred scorch depression & glowing molten heart
    const base = x.createRadialGradient(c, c, S * 0.02, c, c, S * 0.49);
    base.addColorStop(0.0, 'rgba(255, 245, 190, 0.96)');
    base.addColorStop(0.18, 'rgba(249, 115, 22, 0.85)');
    base.addColorStop(0.36, 'rgba(120, 22, 6, 0.72)');
    base.addColorStop(0.68, 'rgba(28, 10, 6, 0.62)');
    base.addColorStop(0.92, 'rgba(16, 6, 4, 0.25)');
    base.addColorStop(1.0, 'rgba(16, 6, 4, 0)');
    x.fillStyle = base;
    x.beginPath();
    x.arc(c, c, S * 0.49, 0, Math.PI * 2);
    x.fill();

    // Jagged glowing radial magma cracks
    x.save();
    x.translate(c, c);
    x.lineCap = 'round';
    const cracks = 14;
    for (let i = 0; i < cracks; i++) {
      const ang = (i / cracks) * Math.PI * 2 + Math.sin(i * 4.7) * 0.14;
      const maxLen = S * (0.28 + ((i * 7) % 5) * 0.042);
      x.beginPath();
      x.moveTo(Math.cos(ang) * S * 0.04, Math.sin(ang) * S * 0.04);
      const segs = 5;
      for (let s = 1; s <= segs; s++) {
        const d = (s / segs) * maxLen;
        const wob = Math.sin(i * 2.9 + s * 3.1) * 0.12;
        x.lineTo(Math.cos(ang + wob) * d, Math.sin(ang + wob) * d);
      }
      x.strokeStyle = 'rgba(234, 88, 12, 0.82)';
      x.lineWidth = 7.5;
      x.stroke();
      x.strokeStyle = 'rgba(254, 240, 138, 0.92)';
      x.lineWidth = 2.6;
      x.stroke();
    }

    // Concentric seared rune ring near crater rim
    x.beginPath();
    x.arc(0, 0, S * 0.31, 0, Math.PI * 2);
    x.strokeStyle = 'rgba(251, 146, 60, 0.58)';
    x.lineWidth = 3.2;
    x.stroke();
    x.beginPath();
    x.setLineDash([12, 10]);
    x.arc(0, 0, S * 0.36, 0, Math.PI * 2);
    x.strokeStyle = 'rgba(254, 240, 138, 0.48)';
    x.lineWidth = 2.2;
    x.stroke();
    x.restore();
  }, 512, 8);
  _infernoDriveCraterTex.wrapS = _infernoDriveCraterTex.wrapT = THREE.ClampToEdgeWrapping;
  _infernoDriveCraterTex.colorSpace = THREE.SRGBColorSpace;
  return _infernoDriveCraterTex;
}

let _tectonicBasaltTex: THREE.CanvasTexture | null = null;
/**
 * 512x512 seamless fractured volcanic basalt texture with layered slate strata
 * and glowing amber-magma hairline veins for Tectonic Titan monoliths & gauntlets.
 */
export function getTectonicBasaltTex(): THREE.CanvasTexture {
  if (_tectonicBasaltTex) return _tectonicBasaltTex;
  _tectonicBasaltTex = mkTex((x, S) => {
    const img = x.createImageData(S, S);
    const d = img.data;
    const freq = 6;
    for (let py = 0; py < S; py++) {
      for (let px = 0; px < S; px++) {
        const u = px / S;
        const v = py / S;
        const vor = tileableVoronoi(u, v, freq, 41);
        const strata = tileableFbm(u * 2, v * 5, 1, 5, 4, 83);
        const grain = tileableFbm(u, v, 10, 10, 3, 127);
        const edge = Math.max(0, 1 - vor.edge * 13.5);
        const magma = Math.pow(edge, 2.2) * (0.45 + 0.55 * Math.max(0, strata - 0.15));

        let r = 34 + strata * 34 + grain * 18;
        let g = 28 + strata * 26 + grain * 14;
        let b = 26 + strata * 18 + grain * 10;

        const ochre = Math.max(0, (vor.f1 - 0.35) * 1.4);
        r += ochre * 26;
        g += ochre * 16;
        b += ochre * 6;

        if (magma > 0.04) {
          r += magma * 235;
          g += magma * 125;
          b += magma * 22;
        }
        const i = (py * S + px) * 4;
        d[i] = Math.min(255, Math.max(0, Math.round(r)));
        d[i + 1] = Math.min(255, Math.max(0, Math.round(g)));
        d[i + 2] = Math.min(255, Math.max(0, Math.round(b)));
        d[i + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
  }, 512, 8);
  _tectonicBasaltTex.wrapS = _tectonicBasaltTex.wrapT = THREE.RepeatWrapping;
  _tectonicBasaltTex.colorSpace = THREE.SRGBColorSpace;
  return _tectonicBasaltTex;
}

let _tectonicFaultGroundTex: THREE.CanvasTexture | null = null;
/**
 * 512x512 subterranean tectonic fault-line ground decal with radial shattered basalt plates,
 * blazing molten fissures, and carved earth rune rings.
 */
export function getTectonicFaultGroundTex(): THREE.CanvasTexture {
  if (_tectonicFaultGroundTex) return _tectonicFaultGroundTex;
  _tectonicFaultGroundTex = mkTex((x, S) => {
    x.clearRect(0, 0, S, S);
    const c = S * 0.5;

    const pit = x.createRadialGradient(c, c, S * 0.02, c, c, S * 0.49);
    pit.addColorStop(0.0, 'rgba(255, 226, 130, 0.96)');
    pit.addColorStop(0.11, 'rgba(234, 88, 12, 0.88)');
    pit.addColorStop(0.24, 'rgba(66, 28, 12, 0.86)');
    pit.addColorStop(0.62, 'rgba(32, 22, 18, 0.72)');
    pit.addColorStop(0.88, 'rgba(24, 18, 14, 0.28)');
    pit.addColorStop(1.0, 'rgba(24, 18, 14, 0)');
    x.fillStyle = pit;
    x.beginPath();
    x.arc(c, c, S * 0.49, 0, Math.PI * 2);
    x.fill();

    x.save();
    x.translate(c, c);
    x.lineCap = 'round';
    x.lineJoin = 'round';
    const rays = 12;
    for (let i = 0; i < rays; i++) {
      const a0 = (i / rays) * Math.PI * 2 + Math.sin(i * 3.7) * 0.14;
      const maxR = S * (i % 2 === 0 ? 0.47 : 0.37);
      x.beginPath();
      x.moveTo(Math.cos(a0) * S * 0.03, Math.sin(a0) * S * 0.03);
      for (let s = 1; s <= 6; s++) {
        const rr = (s / 6) * maxR;
        const jitter = Math.sin(i * 5.3 + s * 2.9) * 0.14;
        x.lineTo(Math.cos(a0 + jitter) * rr, Math.sin(a0 + jitter) * rr);
      }
      x.strokeStyle = 'rgba(217, 119, 6, 0.85)';
      x.lineWidth = i % 2 === 0 ? 9.5 : 5.5;
      x.stroke();
      x.strokeStyle = 'rgba(254, 240, 138, 0.95)';
      x.lineWidth = i % 2 === 0 ? 3.2 : 1.8;
      x.stroke();
    }

    const drawRing = (r: number, lw: number, col: string, dash: number[] = []) => {
      x.beginPath();
      x.setLineDash(dash);
      x.arc(0, 0, r, 0, Math.PI * 2);
      x.strokeStyle = col;
      x.lineWidth = lw;
      x.stroke();
    };
    drawRing(S * 0.25, 4.5, 'rgba(245, 158, 11, 0.72)');
    drawRing(S * 0.36, 3.0, 'rgba(254, 240, 138, 0.65)', [18, 10]);
    drawRing(S * 0.42, 2.2, 'rgba(180, 83, 9, 0.55)');
    x.setLineDash([]);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      x.save();
      x.rotate(a);
      x.translate(S * 0.36, 0);
      x.fillStyle = 'rgba(254, 240, 138, 0.85)';
      x.beginPath();
      x.moveTo(11, 0);
      x.lineTo(0, 7);
      x.lineTo(-11, 0);
      x.lineTo(0, -7);
      x.closePath();
      x.fill();
      x.restore();
    }
    x.restore();
  }, 512, 8);
  _tectonicFaultGroundTex.wrapS = _tectonicFaultGroundTex.wrapT = THREE.ClampToEdgeWrapping;
  _tectonicFaultGroundTex.colorSpace = THREE.SRGBColorSpace;
  return _tectonicFaultGroundTex;
}

let _tectonicRuneTrimTex: THREE.CanvasTexture | null = null;
/**
 * 512x256 brushed dark-bronze & gold carved earth-rune trim texture for Titan gauntlet braces & monolith collars.
 */
export function getTectonicRuneTrimTex(): THREE.CanvasTexture {
  if (_tectonicRuneTrimTex) return _tectonicRuneTrimTex;
  _tectonicRuneTrimTex = mkTex((x, S) => {
    const W = S;
    const H = S;
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0.0, '#443222');
    g.addColorStop(0.18, '#855824');
    g.addColorStop(0.5, '#3b2b1e');
    g.addColorStop(0.82, '#855824');
    g.addColorStop(1.0, '#2c1f16');
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);

    x.fillStyle = '#fbbf24';
    x.fillRect(0, H * 0.14, W, H * 0.045);
    x.fillRect(0, H * 0.815, W, H * 0.045);

    const cells = 8;
    const cw = W / cells;
    x.strokeStyle = '#fde68a';
    x.lineWidth = 6;
    x.lineCap = 'square';
    for (let i = 0; i < cells; i++) {
      const cx = (i + 0.5) * cw;
      const cy = H * 0.5;
      x.beginPath();
      x.moveTo(cx - cw * 0.28, cy);
      x.lineTo(cx, cy - H * 0.16);
      x.lineTo(cx + cw * 0.28, cy);
      x.lineTo(cx, cy + H * 0.16);
      x.closePath();
      x.stroke();

      x.fillStyle = '#f59e0b';
      x.beginPath();
      x.arc(cx, cy, H * 0.045, 0, Math.PI * 2);
      x.fill();
    }
  }, 512, 8);
  _tectonicRuneTrimTex.wrapS = _tectonicRuneTrimTex.wrapT = THREE.RepeatWrapping;
  _tectonicRuneTrimTex.colorSpace = THREE.SRGBColorSpace;
  return _tectonicRuneTrimTex;
}
