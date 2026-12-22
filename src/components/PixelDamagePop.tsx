import React, { memo, useEffect, useMemo, useRef } from 'react';
import type { DamageNumber } from '../game/types';

// Crisp 5x7 pixel bitmap font glyphs (width 5 unless specified, height 7)
const GLYPHS: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '-': ['0000', '0000', '0000', '1111', '0000', '0000', '0000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '!': ['11', '11', '11', '11', '00', '11', '11'],
  '.': ['00', '00', '00', '00', '00', '11', '11'],
  ':': ['00', '11', '11', '00', '11', '11', '00'],
  '%': ['11001', '11010', '00100', '01000', '10110', '00110', '00000'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['111', '010', '010', '010', '010', '010', '111'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
};

// 4x4 ordered Bayer matrix normalized 0..15 for crisp retro pixel dissolve
const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const SPARK_ANGLES = [-0.42, 0.36, 2.72, 3.48, 1.57, -1.57];

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function parseHexColor(hex: string): Rgb {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16) || 239,
      g: parseInt(clean[1] + clean[1], 16) || 68,
      b: parseInt(clean[2] + clean[2], 16) || 68,
    };
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(num)) return { r: 239, g: 68, b: 68 };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = Math.max(0, Math.min(1, t));
  return {
    r: Math.round(a.r + (b.r - a.r) * k),
    g: Math.round(a.g + (b.g - a.g) * k),
    b: Math.round(a.b + (b.b - a.b) * k),
  };
}

interface TextBitmap {
  width: number;
  height: number;
  fill: Uint8Array;
  outline: Uint8Array;
}

function buildTextBitmap(text: string): TextBitmap {
  const upper = text.toUpperCase();
  const glyphList: string[][] = [];
  for (let i = 0; i < upper.length; i++) {
    glyphList.push(GLYPHS[upper[i]] ?? GLYPHS[' ']);
  }
  const coreW = glyphList.reduce((sum, g, idx) => sum + g[0].length + (idx > 0 ? 1 : 0), 0);
  const width = Math.max(1, coreW) + 2;
  const height = 9; // 7 rows + 1px outline top & bottom
  const fill = new Uint8Array(width * height);
  const outline = new Uint8Array(width * height);

  let cx = 1;
  for (const glyph of glyphList) {
    const gw = glyph[0].length;
    for (let gy = 0; gy < 7; gy++) {
      const row = glyph[gy];
      for (let gx = 0; gx < gw; gx++) {
        if (row[gx] === '1') {
          fill[(gy + 1) * width + (cx + gx)] = 1;
        }
      }
    }
    cx += gw + 1;
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (fill[y * width + x]) continue;
      let touch = false;
      for (let dy = -1; dy <= 1 && !touch; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < width && ny >= 0 && ny < height && fill[ny * width + nx]) {
            touch = true;
            break;
          }
        }
      }
      if (touch) outline[y * width + x] = 1;
    }
  }

  return { width, height, fill, outline };
}

export const PixelDamagePop: React.FC<{ pop: DamageNumber }> = memo(({ pop }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const text = pop.label ? pop.label : `-${pop.amount}`;
  const isLabel = Boolean(pop.label);

  // Use a crimson accent by default for raw numbers or preserve spell hue
  const accentHex = pop.color || '#ef4444';
  const accentRgb = useMemo(() => parseHexColor(accentHex), [accentHex]);
  const bitmap = useMemo(() => buildTextBitmap(text), [text]);
  const pixelScale = text.length > 10 ? 2 : 2.5;
  const virtW = Math.max(88, Math.ceil(bitmap.width * 1.9) + 28);
  const virtH = 66;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const imgData = ctx.createImageData(virtW, virtH);
    const data = imgData.data;

    const white: Rgb = { r: 255, g: 255, b: 255 };
    const darkBorder: Rgb = { r: 10, g: 6, b: 14 };
    const deepTint: Rgb = mixRgb(accentRgb, { r: 45, g: 8, b: 12 }, 0.25);

    const setPx = (x: number, y: number, r: number, g: number, b: number, a: number) => {
      const ix = x | 0;
      const iy = y | 0;
      if (ix < 0 || ix >= virtW || iy < 0 || iy >= virtH || a <= 0) return;
      const idx = (iy * virtW + ix) * 4;
      const sa = a / 255;
      const inv = 1 - sa;
      data[idx] = Math.min(255, Math.round(data[idx] * inv + r * sa));
      data[idx + 1] = Math.min(255, Math.round(data[idx + 1] * inv + g * sa));
      data[idx + 2] = Math.min(255, Math.round(data[idx + 2] * inv + b * sa));
      data[idx + 3] = Math.min(255, Math.round(data[idx + 3] + a * (1 - data[idx + 3] / 255)));
    };

    const drawPlotCircle = (cx: number, cy: number, r: number, color: Rgb, alpha: number) => {
      if (r <= 0 || alpha <= 0) return;
      const steps = Math.max(12, Math.round(r * 7));
      for (let i = 0; i < steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        setPx(Math.round(cx + Math.cos(ang) * r), Math.round(cy + Math.sin(ang) * r), color.r, color.g, color.b, alpha);
      }
    };

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const durationMs = 960;
    const startMs = performance.now();
    let rafId = 0;

    const renderFrame = (elapsedMs: number) => {
      data.fill(0);
      const t = reducedMotion ? 0.45 : Math.min(1, elapsedMs / durationMs);

      // 1. Scale & position choreography matching 6x6 reference sheet
      let scale = 1.0;
      let floatY = 0;
      if (t < 0.16) {
        const k = t / 0.16;
        const ease = 1 - Math.pow(1 - k, 3);
        scale = 1.72 - 0.72 * ease;
        floatY = 4 - 14 * ease;
      } else if (t < 0.38) {
        const k = (t - 0.16) / 0.22;
        scale = 1.0;
        floatY = -10 + Math.sin(k * Math.PI) * -3 + k * 2;
      } else {
        const k = (t - 0.38) / 0.62;
        scale = 1.0;
        floatY = -8 - k * 5;
      }

      const centerX = Math.floor(virtW / 2);
      const textCenterY = Math.floor(virtH * 0.56 + floatY);
      const burstCenterY = Math.floor(virtH * 0.64);

      // 2. Impact starburst, shockwave ring & flying pixel sparks (frames 0..8)
      if (!reducedMotion && t < 0.28) {
        // Soft warm impact bloom behind ring
        const glowAlpha = Math.max(0, 1 - t / 0.22) * 85;
        if (glowAlpha > 2) {
          const gr = 12;
          for (let dy = -gr; dy <= gr; dy++) {
            for (let dx = -gr; dx <= gr; dx++) {
              const d = Math.hypot(dx, dy);
              if (d <= gr) {
                const ga = Math.round(glowAlpha * Math.pow(1 - d / gr, 1.8));
                setPx(centerX + dx, burstCenterY + dy, accentRgb.r, accentRgb.g, accentRgb.b, ga);
              }
            }
          }
        }

        // Sharp starburst rays at impact (frames 0..2)
        if (t < 0.11) {
          const spikeK = t / 0.11;
          const innerR = 2 + spikeK * 2;
          const outerR = 5.5 + spikeK * 3.5;
          const spikeAlpha = Math.round(255 * (1 - spikeK * 0.4));
          const rayCount = 12;
          for (let i = 0; i < rayCount; i++) {
            const ang = (i / rayCount) * Math.PI * 2;
            const c = Math.cos(ang);
            const s = Math.sin(ang);
            for (let r = innerR; r <= outerR; r += 0.7) {
              const col = r < (innerR + outerR) * 0.55 ? white : accentRgb;
              setPx(Math.round(centerX + c * r), Math.round(burstCenterY + s * r), col.r, col.g, col.b, spikeAlpha);
            }
          }
        }

        // Expanding thin pixel shockwave ring + central glint (frames 2..7)
        if (t >= 0.04 && t < 0.25) {
          const rk = (t - 0.04) / 0.21;
          const ringR = 3 + rk * 8.5;
          const ringAlpha = Math.round(235 * (1 - rk));
          const ringCol = mixRgb(white, accentRgb, Math.min(1, rk * 1.4));
          drawPlotCircle(centerX, burstCenterY, ringR, ringCol, ringAlpha);

          // Tiny central white twinkle cross during frames 3..5
          if (rk < 0.55) {
            const crossAlpha = Math.round(220 * (1 - rk / 0.55));
            setPx(centerX, burstCenterY, 255, 255, 255, crossAlpha);
            setPx(centerX - 1, burstCenterY, 255, 255, 255, crossAlpha);
            setPx(centerX + 1, burstCenterY, 255, 255, 255, crossAlpha);
            setPx(centerX, burstCenterY - 1, 255, 255, 255, crossAlpha);
            setPx(centerX, burstCenterY + 1, 255, 255, 255, crossAlpha);
          }
        }

        // Flying pixel sparks breaking off the ring
        if (t >= 0.06 && t < 0.28) {
          const sk = (t - 0.06) / 0.22;
          const sparkAlpha = Math.round(255 * (1 - sk));
          SPARK_ANGLES.forEach((ang, idx) => {
            const dist = 4 + sk * (10 + (idx % 2) * 3);
            const sx = Math.round(centerX + Math.cos(ang) * dist);
            const sy = Math.round(burstCenterY + Math.sin(ang) * dist * 0.85);
            const col = idx % 3 === 0 ? white : accentRgb;
            setPx(sx, sy, col.r, col.g, col.b, sparkAlpha);
            if (sk < 0.45) setPx(sx + 1, sy, col.r, col.g, col.b, Math.round(sparkAlpha * 0.6));
          });
        }
      }

      // 3. Color ramp transition: white flash (frames 0..1) -> crisp top-white-to-accent gradient
      const colorMix = t < 0.05 ? 0 : Math.min(1, (t - 0.05) / 0.12);

      // Ordered Bayer dither dissolve factor during final 28% (frames 23..30)
      const dissolve = t < 0.72 ? 0 : (t - 0.72) / 0.28;
      const ditherStep = Math.floor(dissolve * 17);

      const drawW = Math.round(bitmap.width * scale);
      const drawH = Math.round(bitmap.height * scale);
      const startX = centerX - Math.floor(drawW / 2);
      const startY = textCenterY - Math.floor(drawH / 2);

      // Soft crimson/accent outer bloom around the digits (subtle, matching rows 2-5)
      if (dissolve < 0.4) {
        const haloStrength = Math.round(75 * (1 - dissolve / 0.4) * Math.min(1, t * 8 + 0.3));
        const haloPad = 2;
        for (let dy = -haloPad; dy < drawH + haloPad; dy++) {
          const sy = Math.min(bitmap.height - 1, Math.max(0, Math.floor((dy / drawH) * bitmap.height)));
          for (let dx = -haloPad; dx < drawW + haloPad; dx++) {
            const sx = Math.min(bitmap.width - 1, Math.max(0, Math.floor((dx / drawW) * bitmap.width)));
            if (bitmap.fill[sy * bitmap.width + sx]) {
              setPx(startX + dx, startY + dy, accentRgb.r, accentRgb.g, accentRgb.b, haloStrength);
            }
          }
        }
      }

      // 4. Nearest-neighbor pixel-snapped bitmap draw + Bayer pixel dissolve
      for (let dy = 0; dy < drawH; dy++) {
        const py = startY + dy;
        const srcY = Math.min(bitmap.height - 1, Math.floor((dy / drawH) * bitmap.height));
        const rowNorm = Math.max(0, Math.min(1, (srcY - 1) / 6));

        // Top rows stay bright white/highlight; lower rows blend into rich accent color
        const rowGoal =
          rowNorm < 0.34
            ? mixRgb(white, accentRgb, 0.08)
            : rowNorm < 0.56
              ? mixRgb(white, accentRgb, 0.52)
              : rowNorm < 0.82
                ? accentRgb
                : deepTint;
        const fillRgb = mixRgb(white, rowGoal, colorMix);

        for (let dx = 0; dx < drawW; dx++) {
          const px = startX + dx;
          const srcX = Math.min(bitmap.width - 1, Math.floor((dx / drawW) * bitmap.width));
          const bIdx = srcY * bitmap.width + srcX;
          const isFill = bitmap.fill[bIdx] === 1;
          const isOut = !isFill && bitmap.outline[bIdx] === 1;
          if (!isFill && !isOut) continue;

          if (ditherStep > 0) {
            const bayerVal = BAYER_4X4[((py % 4) + 4) % 4][((px % 4) + 4) % 4];
            if (bayerVal < ditherStep) continue;
          }

          if (isOut) {
            setPx(px, py, darkBorder.r, darkBorder.g, darkBorder.b, 255);
          } else {
            setPx(px, py, fillRgb.r, fillRgb.g, fillRgb.b, 255);
          }
        }
      }

      ctx.putImageData(imgData, 0, 0);

      if (elapsedMs < durationMs) {
        rafId = requestAnimationFrame(() => renderFrame(performance.now() - startMs));
      }
    };

    renderFrame(0);
    return () => cancelAnimationFrame(rafId);
  }, [accentRgb.r, accentRgb.g, accentRgb.b, bitmap, text, virtH, virtW]);

  return (
    <div
      className="fixed pointer-events-none select-none"
      style={{
        left: pop.x,
        top: pop.y,
        transform: 'translate(-50%, -50%)',
        width: virtW * pixelScale,
        height: virtH * pixelScale,
      }}
      aria-label={isLabel ? pop.label : `${pop.amount} damage`}
    >
      <canvas
        ref={canvasRef}
        width={virtW}
        height={virtH}
        style={{
          width: '100%',
          height: '100%',
          imageRendering: 'pixelated',
        }}
      />
    </div>
  );
});
