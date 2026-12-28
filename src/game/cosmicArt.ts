import type { MapThemeId } from './types';

/**
 * Pure 4x4 Bayer ordered-dither matrix (values 0..15 normalized to 0..1).
 * Used for authentic lo-fi 16-bit / PICO-8 cosmic nebula transitions with zero gradients.
 */
export const BAYER_4X4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export const COSMIC_PALETTE = {
  // Deep Void Base (~70%)
  voidDeep: '#0e0817',
  voidMid: '#120a1d',
  voidHigh: '#160d24',
  // Dithered Midtones (~20%)
  plumDark: '#2d183b',
  plumMid: '#432159',
  slateDark: '#1b334f',
  slateMid: '#274a6e',
  // High-Chroma Focal Signals (~10%)
  mint: '#4de6c5',
  cyan: '#2de2e6',
  gold: '#f4c842',
  coral: '#ff8c6b',
  offWhite: '#eef2f6',
  // Low-contrast structural silhouette shades
  silhouetteDeep: '#0b0613',
  silhouetteMid: '#140c21',
  silhouetteEdge: '#23364f',
} as const;

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '');
  const v = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return {
    r: (v >> 16) & 255,
    g: (v >> 8) & 255,
    b: v & 255,
  };
}

/**
 * Returns the Bayer 4x4 threshold in [0.03125, 0.96875] for pixel coordinate (x, y).
 */
export function sampleBayerThreshold(x: number, y: number): number {
  const row = BAYER_4X4[((y | 0) & 3)];
  const cell = row[((x | 0) & 3)];
  return (cell + 0.5) / 16;
}

/**
 * Picks deterministically between two palette stops using Bayer 4x4 ordered dithering.
 */
export function pickDitheredIndex(t: number, x: number, y: number, stops: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  if (stops <= 1) return 0;
  const scaled = clamped * (stops - 1);
  const lo = Math.floor(scaled);
  const frac = scaled - lo;
  if (lo >= stops - 1) return stops - 1;
  return frac > sampleBayerThreshold(x, y) ? lo + 1 : lo;
}

interface NebulaBlob {
  nx: number; // normalized 0..1 center X
  ny: number; // normalized 0..1 center Y
  rx: number; // normalized X radius
  ry: number; // normalized Y radius
  weight: number; // strength 0..1
  tone: 'slate' | 'plum';
}

function getThemeBlobs(themeId: MapThemeId): NebulaBlob[] {
  if (themeId === 'hyperbolic_wasteland') {
    return [
      { nx: 0.2, ny: 0.24, rx: 0.3, ry: 0.26, weight: 0.92, tone: 'plum' },
      { nx: 0.36, ny: 0.42, rx: 0.26, ry: 0.22, weight: 0.72, tone: 'slate' },
      { nx: 0.74, ny: 0.28, rx: 0.28, ry: 0.24, weight: 0.85, tone: 'slate' },
      { nx: 0.84, ny: 0.56, rx: 0.25, ry: 0.24, weight: 0.78, tone: 'plum' },
      { nx: 0.52, ny: 0.68, rx: 0.32, ry: 0.2, weight: 0.55, tone: 'plum' },
    ];
  }
  if (themeId === 'hidden_leaf') {
    return [
      { nx: 0.24, ny: 0.3, rx: 0.32, ry: 0.26, weight: 0.92, tone: 'slate' },
      { nx: 0.14, ny: 0.62, rx: 0.26, ry: 0.22, weight: 0.74, tone: 'plum' },
      { nx: 0.78, ny: 0.24, rx: 0.28, ry: 0.25, weight: 0.82, tone: 'slate' },
      { nx: 0.62, ny: 0.52, rx: 0.3, ry: 0.24, weight: 0.7, tone: 'plum' },
      { nx: 0.44, ny: 0.18, rx: 0.24, ry: 0.18, weight: 0.6, tone: 'plum' },
    ];
  }
  // stark_tower (default lobby showcase)
  return [
    { nx: 0.22, ny: 0.38, rx: 0.32, ry: 0.28, weight: 0.96, tone: 'slate' },
    { nx: 0.32, ny: 0.24, rx: 0.24, ry: 0.2, weight: 0.78, tone: 'plum' },
    { nx: 0.12, ny: 0.68, rx: 0.28, ry: 0.22, weight: 0.66, tone: 'plum' },
    { nx: 0.72, ny: 0.24, rx: 0.3, ry: 0.22, weight: 0.82, tone: 'plum' },
    { nx: 0.82, ny: 0.56, rx: 0.28, ry: 0.26, weight: 0.86, tone: 'slate' },
    { nx: 0.54, ny: 0.52, rx: 0.22, ry: 0.2, weight: 0.58, tone: 'slate' },
  ];
}

// Deterministic pseudo-random helper so stars never jitter across resizes
function hash2d(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const cosmicCache = new Map<string, HTMLCanvasElement>();

function setPixel(
  data: Uint8ClampedArray,
  pw: number,
  ph: number,
  x: number,
  y: number,
  c: RgbColor
) {
  if (x < 0 || y < 0 || x >= pw || y >= ph) return;
  const idx = (y * pw + x) * 4;
  data[idx] = c.r;
  data[idx + 1] = c.g;
  data[idx + 2] = c.b;
  data[idx + 3] = 255;
}

function drawDashedOrbitRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  dashCount: number,
  dashDuty: number,
  angleOffset = 0,
  thickness = 1
) {
  ctx.fillStyle = color;
  const totalSteps = dashCount * 12;
  for (let i = 0; i < totalSteps; i++) {
    const phase = (i % 12) / 12;
    if (phase > dashDuty) continue;
    const a = (i / totalSteps) * Math.PI * 2 + angleOffset;
    const x = Math.round(cx + Math.cos(a) * rx);
    const y = Math.round(cy + Math.sin(a) * ry);
    ctx.fillRect(x, y, thickness, thickness);
  }
}

function drawCrossSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  arm: number,
  coreColor: string,
  rayColor: string,
  ps: number
) {
  const sx = Math.round(x);
  const sy = Math.round(y);
  ctx.fillStyle = rayColor;
  ctx.fillRect(sx - arm * ps, sy, arm * 2 * ps + ps, ps);
  ctx.fillRect(sx, sy - arm * ps, ps, arm * 2 * ps + ps);
  ctx.fillStyle = coreColor;
  ctx.fillRect(sx, sy, ps, ps);
}

/**
 * Generates the cached low-res pixel-art cosmic buffer (Bayer 4x4 ordered dithering
 * + nebula cloud blobs + celestial body + low-contrast landmark silhouettes).
 */
function buildCosmicBaseCanvas(
  pw: number,
  ph: number,
  themeId: MapThemeId,
  mini: boolean
): HTMLCanvasElement {
  const key = `${themeId}:${pw}:${ph}:${mini ? 1 : 0}`;
  const hit = cosmicCache.get(key);
  if (hit) return hit;

  if (cosmicCache.size > 24) {
    const first = cosmicCache.keys().next().value;
    if (first) cosmicCache.delete(first);
  }

  const c = document.createElement('canvas');
  c.width = pw;
  c.height = ph;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.imageSmoothingEnabled = false;

  const img = ctx.createImageData(pw, ph);
  const data = img.data;

  const voidPalette = [
    hexToRgb(COSMIC_PALETTE.voidDeep),
    hexToRgb(COSMIC_PALETTE.voidMid),
    hexToRgb(COSMIC_PALETTE.voidHigh),
  ];
  const slatePalette = [
    hexToRgb(COSMIC_PALETTE.voidHigh),
    hexToRgb(COSMIC_PALETTE.slateDark),
    hexToRgb(COSMIC_PALETTE.slateMid),
  ];
  const plumPalette = [
    hexToRgb(COSMIC_PALETTE.voidMid),
    hexToRgb(COSMIC_PALETTE.plumDark),
    hexToRgb(COSMIC_PALETTE.plumMid),
  ];

  const blobs = getThemeBlobs(themeId);

  // Layer 1: Bayer 4x4 ordered-dithered deep void + floating slate-blue & plum cloud blobs
  for (let y = 0; y < ph; y++) {
    const ny = y / ph;
    // Gentle vertical indigo shift (bottom slightly richer plum-indigo)
    const baseT = Math.min(1, ny * 0.72 + Math.sin(ny * Math.PI) * 0.14);
    for (let x = 0; x < pw; x++) {
      const nx = x / pw;
      let slateStrength = 0;
      let plumStrength = 0;

      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i];
        const dx = (nx - b.nx) / b.rx;
        const dy = (ny - b.ny) / b.ry;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 1.15) continue;
        // Soft pixel-wobbled edge so cloud blobs feel hand-stippled rather than circular
        const wobble = Math.sin(nx * 19 + i * 2.7) * 0.08 + Math.cos(ny * 15 - i * 1.9) * 0.08;
        const falloff = Math.max(0, 1 - Math.sqrt(Math.max(0, d2)) + wobble) * b.weight;
        if (b.tone === 'slate') {
          if (falloff > slateStrength) slateStrength = falloff;
        } else {
          if (falloff > plumStrength) plumStrength = falloff;
        }
      }

      let color: RgbColor;
      const bayer = sampleBayerThreshold(x, y);
      const useSlate = slateStrength >= plumStrength && slateStrength > 0.02;
      const usePlum = plumStrength > slateStrength && plumStrength > 0.02;

      if (useSlate) {
        // Soft curved ramp so outer cloud edges dissolve cleanly into Bayer stipple
        const intensity = Math.min(0.95, Math.pow(slateStrength, 1.35) * 0.96);
        const idx = pickDitheredIndex(intensity, x, y, slatePalette.length);
        color = idx === 0 ? voidPalette[pickDitheredIndex(baseT, x, y, voidPalette.length)] : slatePalette[idx];
      } else if (usePlum) {
        const intensity = Math.min(0.95, Math.pow(plumStrength, 1.35) * 0.96);
        const idx = pickDitheredIndex(intensity, x, y, plumPalette.length);
        color = idx === 0 ? voidPalette[pickDitheredIndex(baseT, x, y, voidPalette.length)] : plumPalette[idx];
      } else {
        const scaled = baseT * (voidPalette.length - 1);
        const lo = Math.floor(scaled);
        const frac = scaled - lo;
        const idx = lo >= voidPalette.length - 1 ? voidPalette.length - 1 : frac > bayer ? lo + 1 : lo;
        color = voidPalette[idx];
      }

      setPixel(data, pw, ph, x, y, color);
    }
  }
  ctx.putImageData(img, 0, 0);

  // Layer 2: Stylized celestial body & distant low-contrast pixel landmarks
  if (themeId === 'stark_tower') {
    // Distant small dithered ringed planet on upper center-left
    const px = Math.round(pw * 0.44);
    const py = Math.round(ph * 0.25);
    const pr = mini ? 8 : Math.max(12, Math.round(ph * 0.085));
    for (let dy = -pr; dy <= pr; dy++) {
      for (let dx = -pr; dx <= pr; dx++) {
        if (dx * dx + dy * dy > pr * pr) continue;
        const shade = (dx * -0.55 + dy * -0.65) / pr + 0.52;
        const b = sampleBayerThreshold(px + dx, py + dy);
        ctx.fillStyle =
          shade > 0.72 + b * 0.18
            ? COSMIC_PALETTE.slateMid
            : shade > 0.34 + b * 0.15
              ? COSMIC_PALETTE.slateDark
              : COSMIC_PALETTE.plumDark;
        ctx.fillRect(px + dx, py + dy, 1, 1);
      }
    }
    // Faint orbital rings framing planet
    drawDashedOrbitRing(ctx, px, py, pr * 2.05, pr * 0.55, 'rgba(45, 226, 230, 0.34)', 10, 0.58, -0.25);
    drawDashedOrbitRing(ctx, px, py, pr * 1.48, pr * 1.48, 'rgba(244, 200, 66, 0.2)', 12, 0.38, 0.4);

    // Low-contrast pixel city horizon + Stark Tower silhouette (never competes with UI/hero)
    const horizonY = Math.round(ph * 0.8);
    // Faint distant atmospheric ridge band
    ctx.fillStyle = COSMIC_PALETTE.voidHigh;
    ctx.fillRect(0, horizonY + 2, pw, ph - horizonY);

    const bldgCount = mini ? 14 : 28;
    for (let i = 0; i < bldgCount; i++) {
      const bw = Math.max(4, Math.round((hash2d(i * 11 + 3) * 0.045 + 0.025) * pw));
      const bh = Math.round((hash2d(i * 17 + 7) * (mini ? 0.18 : 0.22) + 0.05) * ph);
      const bx = Math.round((i / bldgCount) * pw) - 2;
      const by = ph - bh;
      ctx.fillStyle = i % 2 === 0 ? COSMIC_PALETTE.silhouetteMid : COSMIC_PALETTE.silhouetteDeep;
      ctx.fillRect(bx, by, bw, bh);
      // 1px crisp cool slate rim on left edge
      ctx.fillStyle = 'rgba(39, 74, 110, 0.45)';
      ctx.fillRect(bx, by, 1, bh);
      ctx.fillRect(bx, by, bw, 1);

      // Tiny sparse pixel windows
      if (!mini) {
        for (let wy = by + 4; wy < ph - 6; wy += 5) {
          for (let wx = bx + 2; wx < bx + bw - 2; wx += 4) {
            const roll = hash2d(wx * 31 + wy * 13);
            if (roll > 0.78) {
              ctx.fillStyle = roll > 0.92 ? 'rgba(244, 200, 66, 0.38)' : 'rgba(45, 226, 230, 0.26)';
              ctx.fillRect(wx, wy, 1, 1);
            }
          }
        }
      }
    }

    // Iconic Stark Tower stepped pixel silhouette positioned calmly in center-left sky
    const tx = Math.round(pw * (mini ? 0.52 : 0.48));
    const tw = mini ? 14 : Math.max(22, Math.round(pw * 0.058));
    const th = Math.round(ph * (mini ? 0.58 : 0.54));
    const ty = ph - th;

    // Main shaft
    ctx.fillStyle = COSMIC_PALETTE.silhouetteMid;
    ctx.fillRect(tx - Math.floor(tw / 2), ty + Math.round(th * 0.26), tw, Math.round(th * 0.74));
    // Left stepped wing
    ctx.fillRect(tx - Math.floor(tw * 0.8), ty + Math.round(th * 0.48), Math.floor(tw * 0.32), Math.round(th * 0.52));
    // Right stepped wing
    ctx.fillRect(tx + Math.floor(tw * 0.48), ty + Math.round(th * 0.4), Math.floor(tw * 0.3), Math.round(th * 0.6));
    // Crown overhang
    const cw = Math.round(tw * 1.18);
    ctx.fillRect(tx - Math.floor(cw / 2), ty + Math.round(th * 0.14), cw, Math.round(th * 0.14));
    ctx.fillRect(tx - Math.floor(tw * 0.38), ty + Math.round(th * 0.06), Math.round(tw * 0.76), Math.round(th * 0.1));
    // Top spire
    ctx.fillRect(tx - 1, ty - Math.round(th * 0.08), 2, Math.round(th * 0.16));

    // Crisp 1px slate edge highlight & tiny beacon
    ctx.fillStyle = 'rgba(45, 226, 230, 0.34)';
    ctx.fillRect(tx - Math.floor(tw / 2), ty + Math.round(th * 0.26), 1, Math.round(th * 0.74));
    ctx.fillRect(tx - Math.floor(cw / 2), ty + Math.round(th * 0.14), cw, 1);
    ctx.fillStyle = 'rgba(77, 230, 197, 0.55)';
    ctx.fillRect(tx - Math.floor(tw * 0.22), ty + Math.round(th * 0.19), Math.round(tw * 0.44), mini ? 2 : 3);
    ctx.fillStyle = COSMIC_PALETTE.gold;
    ctx.fillRect(tx - 1, ty - Math.round(th * 0.08) - 1, 2, 2);

    // Faint orbital rings framing Stark Tower landmark
    drawDashedOrbitRing(
      ctx,
      tx,
      ty + Math.round(th * 0.22),
      mini ? 22 : Math.round(tw * 1.9),
      mini ? 22 : Math.round(tw * 1.9),
      'rgba(45, 226, 230, 0.24)',
      14,
      0.45,
      0.2
    );
    drawDashedOrbitRing(
      ctx,
      tx,
      ty + Math.round(th * 0.22),
      mini ? 30 : Math.round(tw * 2.65),
      mini ? 12 : Math.round(tw * 0.85),
      'rgba(244, 200, 66, 0.2)',
      12,
      0.5,
      -0.3
    );
  } else if (themeId === 'hyperbolic_wasteland') {
    // Cosmic exoplanet with stepped dither banding
    const ex = Math.round(pw * 0.68);
    const ey = Math.round(ph * 0.28);
    const er = mini ? 10 : Math.max(18, Math.round(ph * 0.11));
    for (let dy = -er; dy <= er; dy++) {
      for (let dx = -er; dx <= er; dx++) {
        if (dx * dx + dy * dy > er * er) continue;
        const band = Math.sin((dy / er) * 6 + dx * 0.05) * 0.22;
        const light = (-dx * 0.5 - dy * 0.55) / er + 0.48 + band;
        const b = sampleBayerThreshold(ex + dx, ey + dy);
        ctx.fillStyle =
          light > 0.72 + b * 0.16
            ? COSMIC_PALETTE.slateMid
            : light > 0.36 + b * 0.14
              ? COSMIC_PALETTE.plumMid
              : COSMIC_PALETTE.plumDark;
        ctx.fillRect(ex + dx, ey + dy, 1, 1);
      }
    }
    drawDashedOrbitRing(ctx, ex, ey, er * 1.95, er * 0.48, 'rgba(244, 200, 66, 0.32)', 14, 0.55, 0.18);
    drawDashedOrbitRing(ctx, ex, ey, er * 1.45, er * 0.34, 'rgba(77, 230, 197, 0.24)', 10, 0.45, -0.4);

    // Stepped cosmic mesas & craters (plum / slate-blue, zero brown/orange)
    for (let layer = 0; layer < 2; layer++) {
      const baseH = layer === 0 ? 0.64 : 0.78;
      ctx.fillStyle = layer === 0 ? COSMIC_PALETTE.plumDark : COSMIC_PALETTE.silhouetteMid;
      const ridgeCol = layer === 0 ? 'rgba(39, 74, 110, 0.52)' : 'rgba(77, 230, 197, 0.22)';
      for (let x = 0; x < pw; x++) {
        const stepX = Math.floor(x / (mini ? 4 : 6));
        const hOff =
          Math.floor(Math.sin(stepX * 0.32 + layer * 2.1) * (mini ? 4 : 10)) +
          Math.floor(Math.cos(stepX * 0.13 + layer) * (mini ? 3 : 8));
        const yTop = Math.round(ph * baseH) + hOff;
        ctx.fillStyle = layer === 0 ? COSMIC_PALETTE.plumDark : COSMIC_PALETTE.silhouetteMid;
        ctx.fillRect(x, yTop, 1, ph - yTop);
        ctx.fillStyle = ridgeCol;
        ctx.fillRect(x, yTop, 1, 1);
      }
    }
  } else {
    // hidden_leaf: Dithered crescent moon + tiered cosmic pagoda rooftops
    const mx = Math.round(pw * 0.68);
    const my = Math.round(ph * 0.26);
    const mr = mini ? 9 : Math.max(16, Math.round(ph * 0.1));
    for (let dy = -mr; dy <= mr; dy++) {
      for (let dx = -mr; dx <= mr; dx++) {
        const inOuter = dx * dx + dy * dy <= mr * mr;
        const inCut = (dx - mr * 0.38) * (dx - mr * 0.38) + (dy + mr * 0.14) * (dy + mr * 0.14) <= (mr * 0.85) ** 2;
        if (!inOuter || inCut) continue;
        const b = sampleBayerThreshold(mx + dx, my + dy);
        ctx.fillStyle = b > 0.35 ? COSMIC_PALETTE.offWhite : COSMIC_PALETTE.mint;
        ctx.fillRect(mx + dx, my + dy, 1, 1);
      }
    }
    drawDashedOrbitRing(ctx, mx, my, mr * 1.75, mr * 1.75, 'rgba(77, 230, 197, 0.28)', 14, 0.45, 0.1);

    // Distant jagged forest hills
    for (let x = 0; x < pw; x++) {
      const sx = Math.floor(x / 5);
      const yTop = Math.round(ph * 0.7) + Math.floor(Math.sin(sx * 0.45) * (mini ? 3 : 7));
      ctx.fillStyle = COSMIC_PALETTE.plumDark;
      ctx.fillRect(x, yTop, 1, ph - yTop);
    }

    // Tiered pixel pagoda silhouettes
    const pagodas = mini ? [0.24, 0.56, 0.82] : [0.2, 0.44, 0.66, 0.85];
    pagodas.forEach((nx, idx) => {
      const cx = Math.round(pw * nx);
      const baseW = mini ? 14 : 26 + (idx % 2) * 8;
      const tiers = idx === 1 ? 3 : 2;
      let y = ph - (mini ? 8 : 16);
      for (let t = 0; t < tiers; t++) {
        const w = Math.max(8, baseW - t * (mini ? 3 : 6));
        const h = mini ? 6 : 12;
        ctx.fillStyle = COSMIC_PALETTE.silhouetteMid;
        ctx.fillRect(cx - Math.floor(w / 2), y - h, w, h);
        // Upturned stepped eaves
        ctx.fillStyle = COSMIC_PALETTE.silhouetteDeep;
        ctx.fillRect(cx - Math.floor(w * 0.68), y - h - 2, Math.round(w * 1.36), 3);
        ctx.fillStyle = 'rgba(77, 230, 197, 0.32)';
        ctx.fillRect(cx - Math.floor(w * 0.68), y - h - 2, Math.round(w * 1.36), 1);
        // Tiny warm gold / mint lantern speck
        if (hash2d(idx * 23 + t) > 0.35) {
          ctx.fillStyle = t % 2 === 0 ? 'rgba(244, 200, 66, 0.52)' : 'rgba(77, 230, 197, 0.42)';
          ctx.fillRect(cx - 1, y - Math.floor(h * 0.5), 2, 2);
        }
        y -= h + 2;
      }
      // Spire tip
      ctx.fillStyle = COSMIC_PALETTE.silhouetteDeep;
      ctx.fillRect(cx, y - (mini ? 4 : 8), 1, mini ? 4 : 8);
    });
  }

  // Layer 3: Subtle Bayer horizon stipple fade at bottom edge for HUD anchoring
  const fadeStart = Math.round(ph * 0.84);
  for (let y = fadeStart; y < ph; y++) {
    const t = (y - fadeStart) / Math.max(1, ph - fadeStart);
    for (let x = 0; x < pw; x++) {
      if (t * 0.85 > sampleBayerThreshold(x, y)) {
        ctx.fillStyle = COSMIC_PALETTE.voidDeep;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  cosmicCache.set(key, c);
  return c;
}

/**
 * Draws the full cosmic Bayer 4x4 dithered pixel-art backdrop scaled strictly
 * with nearest-neighbor rendering (`imageSmoothingEnabled = false`).
 */
export function drawCosmicBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  themeId: MapThemeId,
  time: number,
  opts: { mini?: boolean } = {}
): void {
  const mini = Boolean(opts.mini);
  const pixelScale = mini ? 2 : 3;
  const pw = Math.max(48, Math.ceil(width / pixelScale));
  const ph = Math.max(28, Math.ceil(height / pixelScale));

  const base = buildCosmicBaseCanvas(pw, ph, themeId, mini);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(base, 0, 0, pw, ph, 0, 0, width, height);

  // Twinkling sparse 1-3px pixel stars (sharp squares snapped to pixel grid)
  const starCount = mini ? 18 : 68;
  const starColors = [
    COSMIC_PALETTE.offWhite,
    COSMIC_PALETTE.mint,
    COSMIC_PALETTE.cyan,
    COSMIC_PALETTE.gold,
    COSMIC_PALETTE.coral,
  ];
  for (let i = 0; i < starCount; i++) {
    const gx = Math.floor(hash2d(i * 19 + 5) * pw);
    const gy = Math.floor(hash2d(i * 29 + 11) * Math.floor(ph * 0.78));
    const twinkle = Math.sin(time * (1.2 + hash2d(i * 7) * 1.8) + i * 1.7);
    if (twinkle < -0.58) continue;
    const sizePx = i % 11 === 0 && !mini ? pixelScale : Math.max(1, pixelScale - 1);
    const col = i % 4 === 0 ? starColors[i % starColors.length] : COSMIC_PALETTE.offWhite;
    ctx.globalAlpha = twinkle > 0.35 ? 0.92 : 0.48;
    ctx.fillStyle = col;
    ctx.fillRect(gx * pixelScale, gy * pixelScale, sizePx, sizePx);
  }
  ctx.globalAlpha = 1;

  // Occasional crisp 4-point pixel cross sparkles
  if (!mini) {
    const sparkles = [
      { nx: 0.14, ny: 0.18, arm: 2, color: COSMIC_PALETTE.mint },
      { nx: 0.37, ny: 0.14, arm: 1, color: COSMIC_PALETTE.gold },
      { nx: 0.56, ny: 0.32, arm: 2, color: COSMIC_PALETTE.cyan },
      { nx: 0.88, ny: 0.16, arm: 2, color: COSMIC_PALETTE.coral },
      { nx: 0.08, ny: 0.52, arm: 1, color: COSMIC_PALETTE.offWhite },
      { nx: 0.46, ny: 0.62, arm: 1, color: COSMIC_PALETTE.gold },
      { nx: 0.93, ny: 0.48, arm: 1, color: COSMIC_PALETTE.mint },
    ];
    for (let i = 0; i < sparkles.length; i++) {
      const sp = sparkles[i];
      const pulse = Math.sin(time * 2.1 + i * 1.5);
      if (pulse < -0.25) continue;
      const sx = Math.round(sp.nx * pw) * pixelScale;
      const sy = Math.round(sp.ny * ph) * pixelScale;
      drawCrossSparkle(
        ctx,
        sx,
        sy,
        pulse > 0.45 ? sp.arm : 1,
        COSMIC_PALETTE.offWhite,
        sp.color,
        pixelScale
      );
    }
  }
}
