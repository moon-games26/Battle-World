import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  createArena,
  getMapTheme,
  getPlatformBottomY,
  getPlatformSurfaceY,
} from './arena';
import {
  COSMIC_PALETTE,
  hexToRgb,
  pickDitheredIndex,
  sampleBayerThreshold,
  type RgbColor,
} from './cosmicArt';
import type {
  DestructibleProp,
  EnergyRift,
  HangingLantern,
  JumpPad,
  MapTheme,
  MapThemeId,
  Platform,
  WindCurrent,
} from './types';

const skyCache = new Map<string, HTMLCanvasElement>();
const arenaPreviewCache = new Map<MapThemeId, ReturnType<typeof createArena>>();

function getCachedPreviewArena(themeId: MapThemeId) {
  let arena = arenaPreviewCache.get(themeId);
  if (!arena) {
    arena = createArena(themeId, 42);
    arenaPreviewCache.set(themeId, arena);
  }
  return arena;
}

function hash2d(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function setPixel(
  data: Uint8ClampedArray,
  pw: number,
  ph: number,
  x: number,
  y: number,
  c: RgbColor
): void {
  if (x < 0 || y < 0 || x >= pw || y >= ph) return;
  const idx = (y * pw + x) * 4;
  data[idx] = c.r;
  data[idx + 1] = c.g;
  data[idx + 2] = c.b;
  data[idx + 3] = 255;
}

function blendPixel(
  data: Uint8ClampedArray,
  pw: number,
  ph: number,
  x: number,
  y: number,
  c: RgbColor,
  alpha: number
): void {
  if (x < 0 || y < 0 || x >= pw || y >= ph) return;
  const idx = (y * pw + x) * 4;
  const inv = 1 - alpha;
  data[idx] = Math.round(data[idx] * inv + c.r * alpha);
  data[idx + 1] = Math.round(data[idx + 1] * inv + c.g * alpha);
  data[idx + 2] = Math.round(data[idx + 2] * inv + c.b * alpha);
  data[idx + 3] = 255;
}

function drawPixelTickHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  angleOffset: number,
  sz: number
): void {
  ctx.fillStyle = color;
  for (let i = 0; i < 8; i++) {
    const a = angleOffset + (i * Math.PI) / 4;
    const x = Math.round(cx + Math.cos(a) * r - sz * 0.5);
    const y = Math.round(cy + Math.sin(a) * r - sz * 0.5);
    ctx.fillRect(x, y, sz, sz);
  }
}

function drawDashedEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  dashCount: number,
  dashDuty: number,
  angleOffset = 0,
  px = 1
): void {
  ctx.fillStyle = color;
  const sub = 3;
  const totalSteps = dashCount * sub;
  const segSpan = (Math.PI * 2) / totalSteps;
  const stepSz = Math.max(px, px);
  for (let i = 0; i < totalSteps; i++) {
    if ((i % sub) / sub >= dashDuty) continue;
    const a = i * segSpan + angleOffset;
    const x = Math.round((cx + Math.cos(a) * rx) / stepSz) * stepSz;
    const y = Math.round((cy + Math.sin(a) * ry) / stepSz) * stepSz;
    ctx.fillRect(x, y, stepSz, stepSz);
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
): void {
  const sx = Math.round(x / ps) * ps;
  const sy = Math.round(y / ps) * ps;
  ctx.fillStyle = rayColor;
  ctx.fillRect(sx - arm * ps, sy, arm * 2 * ps + ps, ps);
  ctx.fillRect(sx, sy - arm * ps, ps, arm * 2 * ps + ps);
  ctx.fillStyle = coreColor;
  ctx.fillRect(sx, sy, ps, ps);
}

interface ArenaSkyBlob {
  nx: number;
  ny: number;
  rx: number;
  ry: number;
  weight: number;
  tone: 'a' | 'b';
}

function getArenaSkyConfig(themeId: MapThemeId): {
  voidStops: RgbColor[];
  toneAStops: RgbColor[];
  toneBStops: RgbColor[];
  horizonStops: RgbColor[];
  horizonStart: number;
  blobs: ArenaSkyBlob[];
} {
  if (themeId === 'stark_tower') {
    // Deep indigo void + twilight slate-blue & plum nebula + restrained coral/gold sunset horizon dither
    return {
      voidStops: [hexToRgb('#0e0817'), hexToRgb('#130b1f'), hexToRgb('#191029')],
      toneAStops: [hexToRgb('#191029'), hexToRgb('#1b334f'), hexToRgb('#274a6e')],
      toneBStops: [hexToRgb('#160d24'), hexToRgb('#2d183b'), hexToRgb('#4a2352')],
      horizonStops: [hexToRgb('#191029'), hexToRgb('#3f1e3f'), hexToRgb('#6d2c3f'), hexToRgb('#a64949')],
      horizonStart: 0.56,
      blobs: [
        { nx: 0.18, ny: 0.28, rx: 0.28, ry: 0.24, weight: 0.92, tone: 'a' },
        { nx: 0.42, ny: 0.18, rx: 0.24, ry: 0.18, weight: 0.7, tone: 'b' },
        { nx: 0.72, ny: 0.26, rx: 0.3, ry: 0.24, weight: 0.86, tone: 'a' },
        { nx: 0.86, ny: 0.48, rx: 0.24, ry: 0.2, weight: 0.78, tone: 'b' },
        { nx: 0.32, ny: 0.48, rx: 0.26, ry: 0.2, weight: 0.74, tone: 'b' },
      ],
    };
  }
  if (themeId === 'hyperbolic_wasteland') {
    // Cosmic plum/indigo zenith + cool slate pockets + warm dusty rose/coral desert strata horizon
    return {
      voidStops: [hexToRgb('#0e0817'), hexToRgb('#160d24'), hexToRgb('#20132e')],
      toneAStops: [hexToRgb('#1c1229'), hexToRgb('#273352'), hexToRgb('#384d6e')],
      toneBStops: [hexToRgb('#1b1028'), hexToRgb('#391e42'), hexToRgb('#592d50')],
      horizonStops: [hexToRgb('#20132e'), hexToRgb('#472742'), hexToRgb('#78424a'), hexToRgb('#ad6456')],
      horizonStart: 0.5,
      blobs: [
        { nx: 0.22, ny: 0.22, rx: 0.28, ry: 0.22, weight: 0.92, tone: 'b' },
        { nx: 0.5, ny: 0.32, rx: 0.24, ry: 0.2, weight: 0.72, tone: 'a' },
        { nx: 0.78, ny: 0.2, rx: 0.28, ry: 0.22, weight: 0.88, tone: 'a' },
        { nx: 0.14, ny: 0.48, rx: 0.24, ry: 0.2, weight: 0.76, tone: 'a' },
        { nx: 0.68, ny: 0.46, rx: 0.26, ry: 0.18, weight: 0.78, tone: 'b' },
      ],
    };
  }
  // hidden_leaf: Midnight indigo void + teal-slate nebula + mint aurora wisps
  return {
    voidStops: [hexToRgb('#0e0817'), hexToRgb('#0c0e1e'), hexToRgb('#0f1629')],
    toneAStops: [hexToRgb('#0f1629'), hexToRgb('#133142'), hexToRgb('#1d4f5c')],
    toneBStops: [hexToRgb('#0e0a1c'), hexToRgb('#221738'), hexToRgb('#33204d')],
    horizonStops: [hexToRgb('#0f1629'), hexToRgb('#112d3a'), hexToRgb('#18474c')],
    horizonStart: 0.62,
    blobs: [
      { nx: 0.2, ny: 0.24, rx: 0.32, ry: 0.24, weight: 0.9, tone: 'a' },
      { nx: 0.52, ny: 0.16, rx: 0.26, ry: 0.16, weight: 0.68, tone: 'b' },
      { nx: 0.78, ny: 0.28, rx: 0.28, ry: 0.24, weight: 0.88, tone: 'a' },
      { nx: 0.34, ny: 0.48, rx: 0.26, ry: 0.2, weight: 0.74, tone: 'b' },
      { nx: 0.66, ny: 0.52, rx: 0.28, ry: 0.2, weight: 0.78, tone: 'a' },
    ],
  };
}

/**
 * Offscreen-cached Bayer 4x4 ordered-dithered sky buffer unique to each arena theme.
 * Rendered at low pixel resolution (pixelScale = 3 full, 2 mini) and blitted nearest-neighbor.
 */
function getSkyCanvas(
  pw: number,
  ph: number,
  theme: MapTheme,
  mini: boolean
): HTMLCanvasElement {
  const key = `${theme.id}:${pw}:${ph}:${mini ? 1 : 0}`;
  const cached = skyCache.get(key);
  if (cached) return cached;

  if (skyCache.size > 24) {
    const first = skyCache.keys().next().value;
    if (first) skyCache.delete(first);
  }

  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.floor(pw));
  c.height = Math.max(1, Math.floor(ph));
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.imageSmoothingEnabled = false;

  const cfg = getArenaSkyConfig(theme.id);
  const img = ctx.createImageData(pw, ph);
  const data = img.data;

  // 1. Bayer 4x4 ordered-dithered void + floating nebula clouds + theme horizon band
  for (let y = 0; y < ph; y++) {
    const ny = y / ph;
    const baseT = Math.min(1, ny * 0.82);
    const horT = ny > cfg.horizonStart ? Math.min(1, (ny - cfg.horizonStart) / (1 - cfg.horizonStart)) : 0;

    for (let x = 0; x < pw; x++) {
      const nx = x / pw;
      let aStrength = 0;
      let bStrength = 0;

      for (let i = 0; i < cfg.blobs.length; i++) {
        const b = cfg.blobs[i];
        const dx = (nx - b.nx) / b.rx;
        const dy = (ny - b.ny) / b.ry;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 1.15) continue;
        const wobble = Math.sin(nx * 19 + i * 2.7) * 0.08 + Math.cos(ny * 15 - i * 1.9) * 0.08;
        const falloff = Math.max(0, 1 - Math.sqrt(Math.max(0, d2)) + wobble) * b.weight;
        if (b.tone === 'a') {
          if (falloff > aStrength) aStrength = falloff;
        } else {
          if (falloff > bStrength) bStrength = falloff;
        }
      }

      let color: RgbColor;
      if (horT > 0.04) {
        // Subtle wavy dithered horizon glow preserving each arena's theme feel
        const wave = Math.sin(nx * 12 + (theme.id === 'hidden_leaf' ? 1.4 : 0)) * 0.08;
        const hIdx = pickDitheredIndex(Math.min(0.95, Math.max(0, (horT + wave) * 0.88)), x, y, cfg.horizonStops.length);
        if (hIdx > 0) {
          color = cfg.horizonStops[hIdx];
        } else {
          color = cfg.voidStops[pickDitheredIndex(baseT, x, y, cfg.voidStops.length)];
        }
      } else if (aStrength >= bStrength && aStrength > 0.02) {
        const intensity = Math.min(0.95, Math.pow(aStrength, 1.35) * 0.96);
        const idx = pickDitheredIndex(intensity, x, y, cfg.toneAStops.length);
        color = idx === 0 ? cfg.voidStops[pickDitheredIndex(baseT, x, y, cfg.voidStops.length)] : cfg.toneAStops[idx];
      } else if (bStrength > 0.02) {
        const intensity = Math.min(0.95, Math.pow(bStrength, 1.35) * 0.96);
        const idx = pickDitheredIndex(intensity, x, y, cfg.toneBStops.length);
        color = idx === 0 ? cfg.voidStops[pickDitheredIndex(baseT, x, y, cfg.voidStops.length)] : cfg.toneBStops[idx];
      } else {
        color = cfg.voidStops[pickDitheredIndex(baseT, x, y, cfg.voidStops.length)];
      }

      // Hidden Leaf mint aurora stipple wisps across upper sky (gentle behind crescent moon)
      if (theme.id === 'hidden_leaf' && ny > 0.08 && ny < 0.34) {
        const ribbon = Math.sin(nx * 9.5) * 0.04 + Math.cos(nx * 5.2 + 1.1) * 0.025;
        const dist = Math.abs(ny - (0.2 + ribbon));
        if (dist < 0.055) {
          const glow = (1 - dist / 0.055) * 0.36;
          if (glow > sampleBayerThreshold(x, y)) {
            color = glow > 0.27 ? hexToRgb('#4de6c5') : hexToRgb('#1d6b6d');
          }
        }
      }

      setPixel(data, pw, ph, x, y, color);
    }
  }
  // 2. Crisp Bayer-dithered celestial landmark per arena (written directly to ImageData)
  const offWhiteRgb = hexToRgb(COSMIC_PALETTE.offWhite);
  const goldRgb = hexToRgb(COSMIC_PALETTE.gold);
  const coralRgb = hexToRgb(COSMIC_PALETTE.coral);
  const mintRgb = hexToRgb(COSMIC_PALETTE.mint);
  const slateMidRgb = hexToRgb(COSMIC_PALETTE.slateMid);
  const slateDarkRgb = hexToRgb(COSMIC_PALETTE.slateDark);
  const plumMidRgb = hexToRgb(COSMIC_PALETTE.plumMid);
  const plumDarkRgb = hexToRgb(COSMIC_PALETTE.plumDark);
  const voidDeepRgb = hexToRgb(COSMIC_PALETTE.voidDeep);

  if (theme.id === 'stark_tower') {
    const sx = Math.round(pw * 0.68);
    const sy = Math.round(ph * 0.42);
    const sr = mini ? 10 : Math.max(18, Math.round(Math.min(pw, ph) * 0.14));
    const haloR = Math.round(sr * 1.9);
    const roseRgb = hexToRgb('#6d2c3f');
    for (let dy = -haloR; dy <= haloR; dy++) {
      for (let dx = -haloR; dx <= haloR; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 > haloR * haloR) continue;
        const d = Math.sqrt(d2);
        const b = sampleBayerThreshold(sx + dx, sy + dy);
        if (d <= sr) {
          const band = (dy / sr) * 0.5 + 0.5;
          const col =
            band < 0.28 + b * 0.12
              ? offWhiteRgb
              : band < 0.58 + b * 0.14
                ? goldRgb
                : coralRgb;
          setPixel(data, pw, ph, sx + dx, sy + dy, col);
        } else {
          const norm = 1 - (d - sr) / Math.max(1, haloR - sr);
          if (norm * 0.48 > b) {
            blendPixel(data, pw, ph, sx + dx, sy + dy, norm > 0.55 ? coralRgb : roseRgb, norm > 0.55 ? 0.36 : 0.34);
          }
        }
      }
    }

    const px = Math.round(pw * 0.24);
    const py = Math.round(ph * 0.22);
    const pr = mini ? 5 : Math.max(8, Math.round(ph * 0.055));
    for (let dy = -pr; dy <= pr; dy++) {
      for (let dx = -pr; dx <= pr; dx++) {
        if (dx * dx + dy * dy > pr * pr) continue;
        const shade = (-dx * 0.55 - dy * 0.65) / pr + 0.52;
        const b = sampleBayerThreshold(px + dx, py + dy);
        const col =
          shade > 0.72 + b * 0.16
            ? slateMidRgb
            : shade > 0.35 + b * 0.15
              ? slateDarkRgb
              : plumDarkRgb;
        setPixel(data, pw, ph, px + dx, py + dy, col);
      }
    }

    // 3. Cached Bayer-dithered dark anchor strip at bottom edge
    if (!mini) {
      const stripY = Math.max(0, ph - 10);
      for (let row = 0; row < 10; row++) {
        const t = row / 9;
        for (let col = 0; col < pw; col++) {
          if (t * 0.65 > sampleBayerThreshold(col, row)) {
            setPixel(data, pw, ph, col, stripY + row, voidDeepRgb);
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    drawDashedEllipse(ctx, px, py, pr * 2.1, pr * 0.54, 'rgba(45, 226, 230, 0.42)', 10, 0.55, -0.25);
    drawDashedEllipse(ctx, sx, sy, sr * 1.48, sr * 1.48, 'rgba(244, 200, 66, 0.22)', 18, 0.42, 0.2);
    drawDashedEllipse(ctx, sx, sy, sr * 2.15, sr * 0.52, 'rgba(45, 226, 230, 0.26)', 16, 0.5, -0.1);
  } else if (theme.id === 'hyperbolic_wasteland') {
    const ex = Math.round(pw * 0.74);
    const ey = Math.round(ph * 0.24);
    const er = mini ? 9 : Math.max(16, Math.round(Math.min(pw, ph) * 0.13));
    const rustRgb = hexToRgb('#78424a');
    for (let dy = -er; dy <= er; dy++) {
      for (let dx = -er; dx <= er; dx++) {
        if (dx * dx + dy * dy > er * er) continue;
        const band = Math.sin((dy / er) * 7 + dx * 0.05) * 0.24;
        const light = (-dx * 0.5 - dy * 0.55) / er + 0.5 + band;
        const b = sampleBayerThreshold(ex + dx, ey + dy);
        const col =
          light > 0.78 + b * 0.14
            ? coralRgb
            : light > 0.52 + b * 0.14
              ? rustRgb
              : light > 0.28 + b * 0.14
                ? plumMidRgb
                : plumDarkRgb;
        setPixel(data, pw, ph, ex + dx, ey + dy, col);
      }
    }

    const mx = Math.round(pw * 0.18);
    const my = Math.round(ph * 0.26);
    const mr = mini ? 4 : Math.max(6, Math.round(ph * 0.036));
    for (let dy = -mr; dy <= mr; dy++) {
      for (let dx = -mr; dx <= mr; dx++) {
        if (dx * dx + dy * dy > mr * mr) continue;
        const b = sampleBayerThreshold(mx + dx, my + dy);
        setPixel(data, pw, ph, mx + dx, my + dy, (-dx - dy) / mr > b ? offWhiteRgb : slateMidRgb);
      }
    }

    if (!mini) {
      const stripY = Math.max(0, ph - 10);
      for (let row = 0; row < 10; row++) {
        const t = row / 9;
        for (let col = 0; col < pw; col++) {
          if (t * 0.65 > sampleBayerThreshold(col, row)) {
            setPixel(data, pw, ph, col, stripY + row, voidDeepRgb);
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    drawDashedEllipse(ctx, ex, ey, er * 2.05, er * 0.46, 'rgba(244, 200, 66, 0.45)', 14, 0.58, 0.18);
    drawDashedEllipse(ctx, ex, ey, er * 1.48, er * 0.34, 'rgba(77, 230, 197, 0.28)', 10, 0.46, -0.35);
  } else {
    const mx = Math.round(pw * 0.74);
    const my = Math.round(ph * 0.22);
    const mr = mini ? 9 : Math.max(15, Math.round(Math.min(pw, ph) * 0.11));
    const hr = Math.round(mr * 1.8);
    for (let dy = -hr; dy <= hr; dy++) {
      for (let dx = -hr; dx <= hr; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 > hr * hr || d2 <= mr * mr) continue;
        const d = Math.sqrt(d2);
        const norm = 1 - (d - mr) / Math.max(1, hr - mr);
        if (norm * 0.28 > sampleBayerThreshold(mx + dx, my + dy)) {
          blendPixel(data, pw, ph, mx + dx, my + dy, mintRgb, 0.36);
        }
      }
    }
    const cutR2 = (mr * 0.84) ** 2;
    for (let dy = -mr; dy <= mr; dy++) {
      for (let dx = -mr; dx <= mr; dx++) {
        if (dx * dx + dy * dy > mr * mr) continue;
        const cdx = dx - mr * 0.38;
        const cdy = dy + mr * 0.14;
        if (cdx * cdx + cdy * cdy <= cutR2) continue;
        const b = sampleBayerThreshold(mx + dx, my + dy);
        setPixel(data, pw, ph, mx + dx, my + dy, b > 0.32 ? offWhiteRgb : mintRgb);
      }
    }

    if (!mini) {
      const stripY = Math.max(0, ph - 10);
      for (let row = 0; row < 10; row++) {
        const t = row / 9;
        for (let col = 0; col < pw; col++) {
          if (t * 0.65 > sampleBayerThreshold(col, row)) {
            setPixel(data, pw, ph, col, stripY + row, voidDeepRgb);
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    drawDashedEllipse(ctx, mx, my, mr * 1.72, mr * 1.72, 'rgba(77, 230, 197, 0.34)', 16, 0.44, 0.15);
    drawDashedEllipse(ctx, mx, my, mr * 2.2, mr * 0.6, 'rgba(244, 200, 66, 0.22)', 14, 0.4, -0.25);
  }

  skyCache.set(key, c);
  return c;
}

/**
 * Multi-layer Bayer 4x4 ordered-dithered parallax backdrop unique to each of the 3 arenas.
 * Preserves each arena's theme identity (Twilight Skyline, Cosmic Badlands, Moonlit Village)
 * with exact lobby pixel-art detail and nearest-neighbor rendering.
 */
export function drawParallaxBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: MapTheme,
  time: number,
  camX: number,
  _camY: number,
  opts: { mini?: boolean } = {}
): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  const mini = Boolean(opts.mini);
  const iw = Math.max(1, Math.floor(w));
  const ih = Math.max(1, Math.floor(h));
  const ps = mini ? 2 : 3;
  const pw = Math.max(48, Math.ceil(iw / ps));
  const ph = Math.max(28, Math.ceil(ih / ps));

  if (typeof document !== 'undefined') {
    const sky = getSkyCanvas(pw, ph, theme, mini);
    ctx.drawImage(sky, 0, 0, pw, ph, 0, 0, iw, ih);
  } else {
    ctx.fillStyle = theme.skyStops[0];
    ctx.fillRect(0, 0, iw, ih);
  }

  // Twinkling sparse 1-3px pixel stars & occasional 4-point cross sparkles
  const starCount = mini ? 18 : 66;
  const starColors =
    theme.id === 'hidden_leaf'
      ? [COSMIC_PALETTE.offWhite, COSMIC_PALETTE.mint, COSMIC_PALETTE.cyan, COSMIC_PALETTE.gold]
      : theme.id === 'hyperbolic_wasteland'
        ? [COSMIC_PALETTE.offWhite, COSMIC_PALETTE.gold, COSMIC_PALETTE.coral, COSMIC_PALETTE.cyan]
        : [COSMIC_PALETTE.offWhite, COSMIC_PALETTE.cyan, COSMIC_PALETTE.gold, COSMIC_PALETTE.coral];

  for (let i = 0; i < starCount; i++) {
    const gx = Math.floor(hash2d(i * 19 + 5) * pw);
    const gy = Math.floor(hash2d(i * 29 + 11) * Math.floor(ph * 0.68));
    const twinkle = Math.sin(time * (1.2 + hash2d(i * 7) * 1.7) + i * 1.7);
    if (twinkle < -0.58) continue;
    const sizePx = i % 11 === 0 && !mini ? ps : Math.max(1, ps - 1);
    ctx.globalAlpha = twinkle > 0.3 ? 0.92 : 0.45;
    ctx.fillStyle = i % 3 === 0 ? starColors[i % starColors.length] : COSMIC_PALETTE.offWhite;
    ctx.fillRect(gx * ps, gy * ps, sizePx, sizePx);
  }
  ctx.globalAlpha = 1;

  if (!mini) {
    const sparkles = [
      { nx: 0.11, ny: 0.16, arm: 2, color: starColors[1] },
      { nx: 0.33, ny: 0.12, arm: 1, color: starColors[2] },
      { nx: 0.62, ny: 0.28, arm: 2, color: starColors[3] },
      { nx: 0.87, ny: 0.15, arm: 2, color: starColors[1] },
      { nx: 0.44, ny: 0.36, arm: 1, color: COSMIC_PALETTE.offWhite },
      { nx: 0.92, ny: 0.42, arm: 1, color: starColors[2] },
    ];
    for (let i = 0; i < sparkles.length; i++) {
      const sp = sparkles[i];
      const pulse = Math.sin(time * 2 + i * 1.5);
      if (pulse < -0.25) continue;
      drawCrossSparkle(
        ctx,
        sp.nx * iw,
        sp.ny * ih,
        pulse > 0.45 ? sp.arm : 1,
        COSMIC_PALETTE.offWhite,
        sp.color,
        ps
      );
    }
  }

  const pFar = Math.round(camX * 0.08);
  const pMid = Math.round(camX * 0.2);

  if (theme.id === 'stark_tower') {
    drawStarkTowerParallax(ctx, iw, ih, theme, time, camX, pFar, pMid, ps, mini);
  } else if (theme.id === 'hyperbolic_wasteland') {
    drawWastelandParallax(ctx, iw, ih, theme, time, camX, pFar, pMid, ps, mini);
  } else {
    drawHiddenLeafParallax(ctx, iw, ih, theme, time, camX, pFar, pMid, ps, mini);
  }

  // Drifting pixel motes / embers / jade specks
  if (!mini) {
    ctx.fillStyle = theme.ambientParticle;
    for (let i = 0; i < 20; i++) {
      const px = Math.floor((((i * 173 + time * (20 + (i % 5) * 9)) % (iw + 40)) - 20) / ps) * ps;
      const py =
        Math.floor(
          (((i * 97 + Math.sin(time * 1.4 + i) * 28 - time * (theme.id === 'stark_tower' ? 16 : -8)) % ih + ih) % ih) /
            ps
        ) * ps;
      const sz = i % 4 === 0 ? ps * 2 : ps;
      ctx.globalAlpha = 0.26 + ((i * 17) % 8) * 0.05;
      ctx.fillRect(px, py, sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

function drawStarkTowerParallax(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: MapTheme,
  time: number,
  camX: number,
  pFar: number,
  pMid: number,
  ps: number,
  mini: boolean
): void {
  // Stepped pixel twilight cloud bands (zero smooth alpha blur)
  if (!mini) {
    const cStep = 360;
    for (let x = -cStep; x < w + cStep; x += cStep) {
      const cx = Math.floor((x - ((pFar * 0.4 + time * 7) % cStep)) / ps) * ps;
      const idx = Math.floor((x + pFar * 0.4) / cStep);
      const cy = Math.floor((h * 0.16 + (Math.abs(idx * 19) % 3) * 44) / ps) * ps;
      ctx.fillStyle = idx % 2 === 0 ? '#274a6e' : '#3d1e48';
      ctx.globalAlpha = 0.42;
      ctx.fillRect(cx, cy, 132, ps * 3);
      ctx.fillRect(cx + 24, cy - ps * 2, 84, ps * 2);
      ctx.fillStyle = COSMIC_PALETTE.coral;
      ctx.globalAlpha = 0.36;
      ctx.fillRect(cx + 6, cy + ps * 3, 120, ps);
    }
    ctx.globalAlpha = 1;
  }

  // Far pixel skyline with crisp cyan/coral rim edges & beacons
  const bStep = mini ? 20 : 90;
  for (let x = -bStep; x < w + bStep; x += bStep) {
    const idx = Math.floor((x + pFar) / bStep);
    const bh = Math.round((h * (0.24 + (Math.abs(idx * 37) % 9) * 0.03)) / ps) * ps;
    const bx = Math.floor((x - (((pFar % bStep) + bStep) % bStep)) / ps) * ps;
    const top = h - bh;
    const bw = Math.max(ps * 2, bStep - (mini ? 2 : 6));
    ctx.fillStyle = theme.farSilhouette;
    ctx.fillRect(bx, top, bw, bh);
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(45, 226, 230, 0.3)' : 'rgba(255, 140, 107, 0.25)';
    ctx.fillRect(bx, top, ps, bh);
    ctx.fillRect(bx, top, bw, ps);

    if (Math.abs(idx) % 3 === 0) {
      ctx.fillStyle = theme.farSilhouette;
      ctx.fillRect(bx + Math.floor(bw * 0.25), top - (mini ? 4 : 18), Math.floor(bw * 0.5), mini ? 4 : 18);
      ctx.fillRect(bx + Math.floor(bw * 0.5) - ps, top - (mini ? 8 : 42), ps, mini ? 4 : 24);
      if (!mini && Math.sin(time * 2.8 + idx) > 0.1) {
        ctx.fillStyle = COSMIC_PALETTE.gold;
        ctx.fillRect(bx + Math.floor(bw * 0.5) - ps, top - 45, ps * 2, ps * 2);
      }
    }
  }

  // Iconic damaged Stark Tower hero landmark with orbital telemetry rings
  const tx = Math.round((w * 0.52 - (camX - 1100) * 0.12) / ps) * ps;
  const tw = Math.round((mini ? 22 : 114) / ps) * ps;
  const th = Math.round((h * 0.72) / ps) * ps;
  const ty = h - th;

  // Main tower shaft + stepped wings
  ctx.fillStyle = COSMIC_PALETTE.silhouetteMid;
  ctx.fillRect(tx - Math.floor(tw / 2), ty + Math.round(th * 0.16), tw, Math.round(th * 0.84));
  ctx.fillRect(tx - Math.floor(tw * 0.78), ty + Math.round(th * 0.42), Math.floor(tw * 0.3), Math.round(th * 0.58));
  ctx.fillRect(tx + Math.floor(tw * 0.48), ty + Math.round(th * 0.34), Math.floor(tw * 0.28), Math.round(th * 0.66));
  // Upper crown & spire
  const cw = Math.round(tw * 1.16);
  ctx.fillRect(tx - Math.floor(cw / 2), ty + Math.round(th * 0.08), cw, Math.round(th * 0.12));
  ctx.fillRect(tx - Math.floor(tw * 0.36), ty, Math.round(tw * 0.72), Math.round(th * 0.1));
  // Broken rebar spikes on roof
  ctx.fillStyle = COSMIC_PALETTE.coral;
  ctx.fillRect(tx - Math.floor(tw * 0.28), ty - ps * 4, ps, ps * 4);
  ctx.fillRect(tx - Math.floor(tw * 0.16), ty - ps * 6, ps, ps * 6);
  // Crisp cyan left rim & warm coral/gold sunlit right rim
  ctx.fillStyle = 'rgba(45, 226, 230, 0.48)';
  ctx.fillRect(tx - Math.floor(tw / 2), ty + Math.round(th * 0.16), ps, Math.round(th * 0.84));
  ctx.fillRect(tx - Math.floor(cw / 2), ty + Math.round(th * 0.08), cw, ps);
  ctx.fillStyle = 'rgba(255, 140, 107, 0.52)';
  ctx.fillRect(tx + Math.floor(tw / 2) - ps, ty + Math.round(th * 0.16), ps, Math.round(th * 0.84));

  // Glowing cyan Arc Reactor square emblem near crown
  const ringY = ty + Math.round(th * 0.14);
  const rad = mini ? 4 : 15;
  drawDashedEllipse(ctx, tx, ringY, rad * 1.55, rad * 1.55, 'rgba(45, 226, 230, 0.55)', 12, 0.55, time * 0.25, ps);
  ctx.fillStyle = COSMIC_PALETTE.cyan;
  ctx.fillRect(tx - rad, ringY - rad, rad * 2, rad * 2);
  ctx.fillStyle = COSMIC_PALETTE.offWhite;
  ctx.fillRect(tx - Math.floor(rad * 0.5), ringY - Math.floor(rad * 0.5), rad, rad);

  // Subtle orbital telemetry rings around Stark Tower
  drawDashedEllipse(
    ctx,
    tx,
    ringY + Math.round(th * 0.14),
    mini ? 30 : Math.round(tw * 1.55),
    mini ? 12 : Math.round(tw * 0.52),
    'rgba(244, 200, 66, 0.3)',
    14,
    0.5,
    -0.25,
    ps
  );

  // Mid-layer buildings with crisp cyan & gold pixel window matrices
  const mStep = mini ? 28 : 138;
  for (let x = -mStep; x < w + mStep; x += mStep) {
    const idx = Math.floor((x + pMid) / mStep);
    const bh = Math.round((h * (0.18 + (Math.abs(idx * 53) % 7) * 0.03)) / ps) * ps;
    const bx = Math.floor((x - (((pMid % mStep) + mStep) % mStep)) / ps) * ps;
    const top = h - bh;
    const bw = Math.max(ps * 4, mStep - (mini ? 4 : 16));
    ctx.fillStyle = theme.midSilhouette;
    ctx.fillRect(bx, top, bw, bh);
    // 1-pixel stepped roof highlight
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(244, 200, 66, 0.38)' : 'rgba(45, 226, 230, 0.36)';
    ctx.fillRect(bx, top, bw, ps);
    ctx.fillStyle = 'rgba(255, 140, 107, 0.28)';
    ctx.fillRect(bx + bw - ps, top, ps, bh);

    if (!mini) {
      for (let wy = top + ps * 5; wy < h - ps * 6; wy += ps * 7) {
        for (let wx = bx + ps * 4; wx < bx + bw - ps * 6; wx += ps * 6) {
          const roll = hash2d(idx * 41 + wy * 7 + wx * 3);
          if (roll > 0.72) {
            ctx.fillStyle =
              roll > 0.9 ? 'rgba(244, 200, 66, 0.5)' : roll > 0.8 ? 'rgba(255, 140, 107, 0.36)' : 'rgba(45, 226, 230, 0.32)';
            ctx.fillRect(wx, wy, ps * 2, ps * 3);
          }
        }
      }
      // Rooftop water tank / AC box
      ctx.fillStyle = COSMIC_PALETTE.silhouetteDeep;
      ctx.fillRect(bx + ps * 5, top - ps * 4, ps * 10, ps * 4);
    }
  }
}

function drawWastelandParallax(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: MapTheme,
  time: number,
  camX: number,
  pFar: number,
  pMid: number,
  ps: number,
  mini: boolean
): void {
  // Crisp stepped cosmic badland clouds with coral underlit rims
  if (!mini) {
    const cStep = 340;
    for (let x = -cStep; x < w + cStep; x += cStep) {
      const cx = Math.floor((x - ((pFar * 0.45 + time * 6) % cStep)) / ps) * ps;
      const idx = Math.floor((x + pFar * 0.45) / cStep);
      const cy = Math.floor((h * 0.2 + (Math.abs(idx * 23) % 3) * 38) / ps) * ps;
      ctx.fillStyle = '#384d6e';
      ctx.globalAlpha = 0.44;
      ctx.fillRect(cx, cy, 120, ps * 3);
      ctx.fillRect(cx + 22, cy - ps * 3, 72, ps * 3);
      ctx.fillStyle = COSMIC_PALETTE.gold;
      ctx.globalAlpha = 0.28;
      ctx.fillRect(cx + 18, cy - ps * 3, 76, ps);
    }
    ctx.globalAlpha = 1;
  }

  // Iconic Hyperbolic Time Chamber dome silhouette (crisp 2-tone pixel art)
  const dx = Math.round((w * 0.28 - (camX - 1100) * 0.08) / ps) * ps;
  const domeY = Math.round((h * 0.64) / ps) * ps;
  const dr = mini ? 10 : 39;
  ctx.fillStyle = '#273352';
  ctx.fillRect(dx - dr, domeY, dr * 2, h - domeY);
  // Stepped pixel hemisphere
  for (let row = 0; row <= dr; row += ps) {
    const span = Math.round(Math.sqrt(Math.max(0, dr * dr - row * row)) / ps) * ps;
    if (span <= 0) continue;
    ctx.fillStyle = row > dr * 0.45 ? '#384d6e' : '#273352';
    ctx.fillRect(dx - span, domeY - row, span * 2, ps);
    // Warm sunlit coral rim highlight on right crescent
    ctx.fillStyle = 'rgba(255, 140, 107, 0.52)';
    ctx.fillRect(dx + span - ps * 2, domeY - row, ps * 2, ps);
  }
  // Spire antenna
  ctx.fillStyle = COSMIC_PALETTE.gold;
  ctx.fillRect(dx - Math.floor(ps / 2), domeY - dr - (mini ? 10 : 36), ps, mini ? 10 : 36);
  if (!mini) {
    ctx.fillStyle = 'rgba(45, 226, 230, 0.45)';
    ctx.fillRect(dx - 24, domeY + 12, 48, ps * 2);
    ctx.fillRect(dx - 15, domeY + 24, 30, ps * 2);
  }

  // Distant stepped desert canyon mesas with Bayer strata & coral rim highlights
  const farMesas = mini ? 6 : 12;
  const mStep = Math.ceil(w / farMesas) + (mini ? 24 : 96);
  for (let i = -1; i <= farMesas + 1; i++) {
    const bx = Math.floor((i * mStep - (((pFar % mStep) + mStep) % mStep)) / ps) * ps;
    const mh = Math.round((h * (0.28 + (Math.abs(i * 29) % 5) * 0.045)) / ps) * ps;
    const top = h - mh;
    const steps = 4;
    for (let s = 0; s < steps; s++) {
      const inset = s * (mini ? 4 : 18);
      const sy = top + s * Math.floor(mh / steps);
      const sw = mStep - inset * 2;
      if (sw <= ps * 2) continue;
      ctx.fillStyle = s % 2 === 0 ? theme.farSilhouette : '#2f203f';
      ctx.fillRect(bx + inset, sy, sw, h - sy);
      // Warm coral/gold rim strip along plateau crests
      ctx.fillStyle = s === 0 ? 'rgba(255, 140, 107, 0.45)' : 'rgba(244, 200, 66, 0.2)';
      ctx.fillRect(bx + inset, sy, sw, ps);
    }
  }

  // Mid-layer jagged sandstone spires & strata ridges
  const midStep = mini ? 30 : 144;
  for (let x = -midStep; x < w + midStep; x += midStep) {
    const idx = Math.floor((x + pMid) / midStep);
    const bx = Math.floor((x - (((pMid % midStep) + midStep) % midStep)) / ps) * ps;
    const mh = Math.round((h * (0.18 + (Math.abs(idx * 41) % 6) * 0.032)) / ps) * ps;
    const top = h - mh;
    const wSeg = midStep - (mini ? 4 : 14);
    ctx.fillStyle = theme.midSilhouette;
    ctx.fillRect(bx, top, wSeg, mh);
    ctx.fillStyle = '#57364d';
    ctx.fillRect(bx + ps * 2, top + Math.floor(mh * 0.32), wSeg - ps * 4, ps * 2);
    ctx.fillStyle = '#78424a';
    ctx.fillRect(bx + ps * 4, top + Math.floor(mh * 0.62), wSeg - ps * 8, ps * 2);
    // Bright top rim so canyon depth separates clearly
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(244, 200, 66, 0.48)' : 'rgba(77, 230, 197, 0.3)';
    ctx.fillRect(bx, top, wSeg, ps);
  }
}

function drawHiddenLeafParallax(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: MapTheme,
  _time: number,
  _camX: number,
  pFar: number,
  pMid: number,
  ps: number,
  mini: boolean
): void {
  // Distant Hokage cliff ridge & forest pines (crisp stepped pixel art, 4x faster)
  const ridgeStep = mini ? ps * 2 : ps * 4;
  for (let x = 0; x < w; x += ridgeStep) {
    const wx = x + pFar;
    const ridge = Math.floor((h * 0.66 + Math.sin(wx * 0.008) * (mini ? 6 : 26) + Math.cos(wx * 0.021) * (mini ? 3 : 12)) / ps) * ps;
    ctx.fillStyle = theme.farSilhouette;
    ctx.fillRect(x, ridge, ridgeStep, h - ridge);
    ctx.fillStyle = 'rgba(77, 230, 197, 0.22)';
    ctx.fillRect(x, ridge, ridgeStep, ps);
  }

  // Far multi-tier peaked pagodas silhouetted across mountain ridge
  const pagStep = mini ? 44 : 210;
  for (let x = -pagStep; x < w + pagStep; x += pagStep) {
    const idx = Math.floor((x + pFar * 1.1) / pagStep);
    const cx = Math.floor((x - (((pFar * 1.1) % pagStep + pagStep) % pagStep) + pagStep * 0.5) / ps) * ps;
    const baseY = Math.round((h * 0.72) / ps) * ps;
    const tiers = mini ? 2 : idx % 2 === 0 ? 3 : 2;
    let y = baseY;
    for (let t = 0; t < tiers; t++) {
      const tw = Math.round(((mini ? 18 : 66) - t * (mini ? 4 : 16)) / ps) * ps;
      const th = mini ? 8 : 24;
      ctx.fillStyle = COSMIC_PALETTE.silhouetteMid;
      ctx.fillRect(cx - Math.floor(tw / 2), y - th, tw, th);
      // Upturned stepped pagoda eaves
      const ew = Math.round(tw * 1.4);
      ctx.fillStyle = COSMIC_PALETTE.silhouetteDeep;
      ctx.fillRect(cx - Math.floor(ew / 2), y - th - ps, ew, ps * 2);
      ctx.fillStyle = 'rgba(77, 230, 197, 0.42)';
      ctx.fillRect(cx - Math.floor(ew / 2), y - th - ps, ew, ps);
      // Gold/mint lantern shoji window
      if (!mini) {
        ctx.fillStyle = t % 2 === 0 ? 'rgba(244, 200, 66, 0.52)' : 'rgba(77, 230, 197, 0.46)';
        ctx.fillRect(cx - ps * 3, y - Math.floor(th * 0.6), ps * 6, ps * 3);
      }
      y -= th + ps;
    }
    // Golden finial spire
    ctx.fillStyle = COSMIC_PALETTE.gold;
    ctx.fillRect(cx, y - (mini ? 6 : 20), ps, mini ? 6 : 20);
  }

  // Mid-layer crimson-eaved ninja houses with glowing shoji windows & neon teal signs
  const mStep = mini ? 28 : 138;
  for (let x = -mStep; x < w + mStep; x += mStep) {
    const idx = Math.floor((x + pMid) / mStep);
    const bh = Math.round((h * (0.18 + (Math.abs(idx * 31) % 6) * 0.028)) / ps) * ps;
    const bx = Math.floor((x - (((pMid % mStep) + mStep) % mStep)) / ps) * ps;
    const top = h - bh;
    const bw = Math.max(ps * 4, mStep - (mini ? 4 : 14));

    ctx.fillStyle = theme.midSilhouette;
    ctx.fillRect(bx, top, bw, bh);
    // Stepped crimson-lacquer gable roof cap
    ctx.fillStyle = '#6e1d2c';
    ctx.fillRect(bx - ps * 2, top, bw + ps * 4, ps * 2);
    ctx.fillRect(bx + ps * 2, top - ps * 2, bw - ps * 4, ps * 2);
    ctx.fillStyle = '#a3263a';
    ctx.fillRect(bx - ps * 2, top, bw + ps * 4, ps);
    ctx.fillStyle = 'rgba(244, 200, 66, 0.35)';
    ctx.fillRect(bx + ps * 2, top - ps * 2, bw - ps * 4, ps);

    if (!mini) {
      for (let wy = top + ps * 6; wy < h - ps * 6; wy += ps * 8) {
        for (let wx = bx + ps * 4; wx < bx + bw - ps * 7; wx += ps * 8) {
          const roll = hash2d(idx * 17 + wy + wx);
          if (roll > 0.56) {
            ctx.fillStyle =
              Math.abs(idx) % 3 === 0 ? 'rgba(77, 230, 197, 0.42)' : 'rgba(244, 200, 66, 0.46)';
            ctx.fillRect(wx, wy, ps * 4, ps * 4);
            ctx.fillStyle = COSMIC_PALETTE.silhouetteDeep;
            ctx.fillRect(wx + ps * 2, wy, ps, ps * 4);
            ctx.fillRect(wx, wy + ps * 2, ps * 4, ps);
          }
        }
      }
    }
  }
}

/* =========================================================================
   SHARED 1:1 PIXEL-ART ARENA GEOMETRY RENDERERS
   Used by both live gameplay (`renderer.ts`) AND lobby previews (`BiomeArtCanvas.tsx`)
   ========================================================================= */

export function drawWindCurrentPixelArt(
  ctx: CanvasRenderingContext2D,
  wc: WindCurrent,
  t: number
): void {
  ctx.save();
  const isUp = Math.abs(wc.fy) > Math.abs(wc.fx);

  // Subtle Bayer stipple fill band (zero smooth gradient)
  ctx.fillStyle = 'rgba(77, 230, 197, 0.08)';
  ctx.fillRect(Math.round(wc.x), Math.round(wc.y), Math.round(wc.w), Math.round(wc.h));

  // Crisp dashed mint side rails
  ctx.fillStyle = 'rgba(77, 230, 197, 0.36)';
  if (isUp) {
    for (let y = wc.y; y < wc.y + wc.h; y += 20) {
      ctx.fillRect(Math.round(wc.x), Math.round(y), 2, 10);
      ctx.fillRect(Math.round(wc.x + wc.w - 2), Math.round(y + 6), 2, 10);
    }
  } else {
    for (let x = wc.x; x < wc.x + wc.w; x += 24) {
      ctx.fillRect(Math.round(x), Math.round(wc.y), 12, 2);
      ctx.fillRect(Math.round(x + 8), Math.round(wc.y + wc.h - 2), 12, 2);
    }
  }

  // Animated crisp wind streak ribbons & jade pixel leaves
  for (let i = 0; i < 9; i++) {
    if (isUp) {
      const sy = wc.y + wc.h - ((t * (250 + (i % 3) * 65) + i * 94) % wc.h);
      const sway = Math.sin(t * 5 + i * 1.4) * 8;
      const sx = wc.x + 14 + (i % 4) * ((wc.w - 28) / 3) + sway;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(77, 230, 197, 0.72)' : 'rgba(238, 242, 246, 0.48)';
      ctx.fillRect(Math.floor(sx), Math.floor(sy), 3, 28);
      if (i % 3 === 0) {
        ctx.fillStyle = COSMIC_PALETTE.mint;
        ctx.fillRect(Math.floor(sx - 6), Math.floor(sy + 12), 6, 3);
      }
    } else {
      const sx = wc.x + ((t * (380 + (i % 3) * 60) + i * 125) % wc.w);
      const sy = wc.y + 18 + (i % 4) * 24 + Math.sin(t * 4 + i) * 5;
      ctx.fillStyle = 'rgba(77, 230, 197, 0.65)';
      ctx.fillRect(Math.floor(sx), Math.floor(sy), 38, 3);
    }
  }
  ctx.restore();
}

export function drawEnergyRiftPixelArt(
  ctx: CanvasRenderingContext2D,
  rift: EnergyRift,
  t: number
): void {
  ctx.save();
  ctx.translate(Math.round(rift.x), Math.round(rift.y));
  const pulse = 1 + Math.sin(t * 6) * 0.06;

  // Crisp outer dashed orbital telemetry ring (zero soft blur)
  drawDashedEllipse(ctx, 0, 0, 42 * pulse, 58 * pulse, rift.color, 14, 0.48, t * 0.9, 4);
  drawDashedEllipse(ctx, 0, 0, 32, 46, COSMIC_PALETTE.gold, 10, 0.42, -t * 1.3, 3);

  // Void core octagon
  ctx.fillStyle = COSMIC_PALETTE.voidDeep;
  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  // Crisp stepped pixel inner rim
  ctx.strokeStyle = COSMIC_PALETTE.offWhite;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 0, 18 + Math.sin(t * 10) * 2, 30, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Orbiting 4-point pixel sparkles
  for (let i = 0; i < 4; i++) {
    const a = t * 2.8 + (i * Math.PI) / 2;
    ctx.fillStyle = i % 2 === 0 ? COSMIC_PALETTE.offWhite : rift.color;
    ctx.fillRect(Math.round(Math.cos(a) * 32 - 3), Math.round(Math.sin(a) * 44 - 3), 6, 6);
  }
  ctx.restore();
}

export function drawLanternPixelArt(
  ctx: CanvasRenderingContext2D,
  lan: HangingLantern,
  t: number
): void {
  const lx = lan.x + Math.sin(lan.angle) * lan.len;
  const ly = lan.y + Math.cos(lan.angle) * lan.len;

  // Crisp 8-point pixel telemetry halo instead of blurry radial glow or heavy ellipse loop
  ctx.save();
  const rOuter = 26 + (Math.sin(t * 4 + lan.x) > 0.3 ? 3 : 0);
  drawPixelTickHalo(ctx, lx, ly, rOuter, lan.color, t * 0.35, 3);

  // Anchor rope
  ctx.strokeStyle = COSMIC_PALETTE.voidDeep;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(lan.x, lan.y);
  ctx.lineTo(lx, ly - 10);
  ctx.stroke();

  // Sharp pixel paper lantern housing
  const rx = Math.round(lx);
  const ry = Math.round(ly);
  ctx.fillStyle = COSMIC_PALETTE.voidDeep;
  ctx.fillRect(rx - 9, ry - 11, 18, 22);
  ctx.fillStyle = '#2c223c';
  ctx.fillRect(rx - 7, ry - 10, 14, 3);
  ctx.fillRect(rx - 7, ry + 7, 14, 3);
  ctx.fillStyle = lan.color;
  ctx.fillRect(rx - 7, ry - 7, 14, 14);
  ctx.fillStyle = COSMIC_PALETTE.gold;
  ctx.fillRect(rx - 4, ry - 4, 8, 8);
  ctx.fillStyle = COSMIC_PALETTE.offWhite;
  ctx.fillRect(rx - 2, ry - 2, 4, 4);
  // Crisp tassel
  ctx.fillStyle = COSMIC_PALETTE.coral;
  ctx.fillRect(rx - 1, ry + 10, 2, 6);
  ctx.restore();
}

export function drawJumpPadPixelArt(
  ctx: CanvasRenderingContext2D,
  jp: JumpPad,
  t: number
): void {
  const activePulse = jp.cooldown > 0 ? 1 : 0.72 + Math.sin(t * 8) * 0.28;
  const bounce = jp.cooldown > 0 ? -4 : 0;
  const lift = Math.round(Math.sin(t * 7) * 3);
  const cx = jp.x + jp.w / 2;

  ctx.save();
  // Crisp stepped pixel launch column ticks (zero smooth linear gradient)
  ctx.fillStyle = jp.cooldown > 0 ? COSMIC_PALETTE.gold : COSMIC_PALETTE.cyan;
  ctx.globalAlpha = 0.22 * activePulse;
  for (let row = 0; row < 4; row++) {
    ctx.fillRect(Math.round(jp.x + 8 + row * 4), Math.round(jp.y - 10 - row * 9), Math.round(jp.w - 16 - row * 8), 4);
  }
  ctx.globalAlpha = 1;

  // Hard pixel housing seated flush on sloped ledges
  ctx.fillStyle = COSMIC_PALETTE.voidDeep;
  ctx.beginPath();
  ctx.moveTo(jp.x - 5, jp.y + jp.h + 7);
  ctx.lineTo(jp.x + 3, jp.y - 3 + bounce);
  ctx.lineTo(jp.x + jp.w - 3, jp.y - 3 + bounce);
  ctx.lineTo(jp.x + jp.w + 5, jp.y + jp.h + 7);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#274a6e';
  ctx.fillRect(jp.x + 3, jp.y + 1 + bounce, jp.w - 6, jp.h + 3);
  ctx.fillStyle = COSMIC_PALETTE.cyan;
  ctx.fillRect(jp.x + 8, jp.y - 1 + bounce, jp.w - 16, 4);
  ctx.fillStyle = COSMIC_PALETTE.offWhite;
  ctx.fillRect(jp.x + 14, jp.y - 1 + bounce, jp.w - 28, 2);

  // Rising crisp chevrons
  ctx.strokeStyle = jp.cooldown > 0 ? COSMIC_PALETTE.gold : COSMIC_PALETTE.cyan;
  ctx.lineWidth = 3;
  for (let i = 0; i < 2; i++) {
    const cy = jp.y - 12 - i * 11 + lift;
    ctx.globalAlpha = (i === 0 ? 0.92 : 0.5) * activePulse;
    ctx.beginPath();
    ctx.moveTo(cx - 14 + i * 3, cy + 5);
    ctx.lineTo(cx, cy - 2);
    ctx.lineTo(cx + 14 - i * 3, cy + 5);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPlatformPixelArt(
  ctx: CanvasRenderingContext2D,
  pl: Platform,
  theme: MapTheme,
  time: number
): void {
  const steps = Math.max(6, Math.min(28, Math.ceil(pl.w / 32)));
  const topPts: { x: number; y: number }[] = [];
  const botPts: { x: number; y: number }[] = [];

  for (let i = 0; i <= steps; i++) {
    const x = pl.x + (pl.w * i) / steps;
    topPts.push({ x, y: getPlatformSurfaceY(pl, x, time) });
    botPts.push({ x, y: getPlatformBottomY(pl, x, time) });
  }

  const traceBody = () => {
    ctx.beginPath();
    ctx.moveTo(topPts[0].x, topPts[0].y);
    for (let i = 1; i < topPts.length; i++) ctx.lineTo(topPts[i].x, topPts[i].y);
    for (let i = botPts.length - 1; i >= 0; i--) ctx.lineTo(botPts[i].x, botPts[i].y);
    ctx.closePath();
  };

  // --- Glass Skybridge (Stark Tower) ---
  if (pl.kind === 'glass_bridge') {
    ctx.save();
    traceBody();
    ctx.strokeStyle = COSMIC_PALETTE.voidDeep;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = 'rgba(45, 226, 230, 0.36)';
    ctx.fill();

    // Crisp off-white walkable top sheen
    ctx.strokeStyle = COSMIC_PALETTE.offWhite;
    ctx.lineWidth = 3;
    ctx.beginPath();
    topPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y + 1) : ctx.lineTo(pt.x, pt.y + 1)));
    ctx.stroke();

    // Stepped diagonal glint ticks
    ctx.strokeStyle = 'rgba(238, 242, 246, 0.55)';
    ctx.lineWidth = 2;
    for (let gx = pl.x + 28; gx < pl.x + pl.w - 22; gx += 48) {
      const ty = getPlatformSurfaceY(pl, gx, time);
      const by = getPlatformBottomY(pl, gx, time);
      ctx.beginPath();
      ctx.moveTo(gx, ty + 3);
      ctx.lineTo(gx - 8, by - 3);
      ctx.stroke();
    }

    if (pl.hp !== undefined && pl.maxHp && pl.hp < pl.maxHp * 0.7) {
      ctx.strokeStyle = COSMIC_PALETTE.offWhite;
      ctx.lineWidth = 2;
      for (const frac of [0.33, 0.66]) {
        const cx = pl.x + pl.w * frac;
        const cy = getPlatformSurfaceY(pl, cx, time);
        ctx.beginPath();
        ctx.moveTo(cx - 10, cy + 1);
        ctx.lineTo(cx + 2, cy + 9);
        ctx.lineTo(cx + 12, cy + pl.h - 2);
        ctx.moveTo(cx + 2, cy + 9);
        ctx.lineTo(cx - 6, cy + pl.h - 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  // --- Shinobi Wire Walkway (Hidden Leaf) ---
  if (pl.kind === 'oneway' && pl.h <= 14) {
    ctx.save();
    ctx.strokeStyle = COSMIC_PALETTE.voidDeep;
    ctx.lineWidth = 10;
    ctx.beginPath();
    topPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y + 3) : ctx.lineTo(pt.x, pt.y + 3)));
    ctx.stroke();
    ctx.strokeStyle = '#3c5a7a';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = COSMIC_PALETTE.gold;
    for (let i = 0; i < topPts.length - 1; i++) {
      const a = topPts[i];
      const b = topPts[i + 1];
      const segs = Math.max(1, Math.floor((b.x - a.x) / 16));
      for (let s = 0; s < segs; s++) {
        const sx = a.x + (b.x - a.x) * (s / segs);
        const sy = a.y + (b.y - a.y) * (s / segs) + 2;
        ctx.fillRect(Math.round(sx), Math.round(sy), 8, 2);
      }
    }
    ctx.restore();
    return;
  }

  ctx.save();
  // Hard dark pixel outline + solid void-tinted body
  traceBody();
  ctx.strokeStyle = COSMIC_PALETTE.voidDeep;
  ctx.lineWidth = 6;
  ctx.lineJoin = 'miter';
  ctx.stroke();
  ctx.fillStyle = theme.platformBody;
  ctx.fill();

  if (theme.id === 'stark_tower') {
    // 2-tone cel-stepped steel truss bracing & cyan/gold rivet details (no ctx.clip stall)
    ctx.strokeStyle = '#243a59';
    ctx.lineWidth = 3;
    const cell = 44;
    for (let rx = pl.x; rx < pl.x + pl.w; rx += cell) {
      const nx = Math.min(pl.x + pl.w, rx + cell);
      const ty = getPlatformSurfaceY(pl, rx, time);
      const by = getPlatformBottomY(pl, rx, time);
      const nby = getPlatformBottomY(pl, nx, time);
      ctx.beginPath();
      ctx.moveTo(rx, ty + 10);
      ctx.lineTo(rx, by - 2);
      if (by - ty > 16) {
        ctx.moveTo(rx, ty + 10);
        ctx.lineTo(nx, nby - 2);
      }
      ctx.stroke();
      if (by - ty > 24) {
        ctx.fillStyle = 'rgba(45, 226, 230, 0.5)';
        ctx.fillRect(Math.round(rx + 6), Math.round(ty + 18), 3, 3);
      }
      if (Math.floor(rx / cell) % 3 === 0 && by - ty > 40) {
        ctx.fillStyle = 'rgba(244, 200, 66, 0.42)';
        ctx.fillRect(Math.round(rx + 18), Math.round(ty + 30), 6, 4);
      }
    }
    if (pl.h <= 46) {
      ctx.strokeStyle = 'rgba(45, 226, 230, 0.52)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      botPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y - 3) : ctx.lineTo(pt.x, pt.y - 3)));
      ctx.stroke();
    }
  } else if (theme.id === 'hyperbolic_wasteland') {
    // Hard cel-stepped sandstone strata bands clamped inside platform body
    const strataCols = ['#6b4553', '#492d4a', '#311f3b'];
    strataCols.forEach((sc, sIdx) => {
      const offset = 18 + sIdx * 20;
      if (pl.h <= offset + 4) return;
      ctx.strokeStyle = sc;
      ctx.lineWidth = 6 + sIdx * 2;
      ctx.beginPath();
      let started = false;
      topPts.forEach((pt, i) => {
        const by = botPts[i].y - 5;
        const sy = Math.min(by, pt.y + offset + Math.sin(i * 1.3 + sIdx) * 3);
        if (sy <= pt.y + 10) return;
        if (!started) {
          ctx.moveTo(pt.x, sy);
          started = true;
        } else {
          ctx.lineTo(pt.x, sy);
        }
      });
      if (started) ctx.stroke();
    });
    // Vertical cliff fault cracks
    ctx.fillStyle = 'rgba(14, 8, 23, 0.45)';
    for (let cx = pl.x + 32; cx < pl.x + pl.w - 16; cx += 52) {
      const ty = getPlatformSurfaceY(pl, cx, time);
      const by = getPlatformBottomY(pl, cx, time);
      const ch = Math.round(by - ty - 18);
      if (ch > 4) ctx.fillRect(Math.round(cx), Math.round(ty + 14), 3, ch);
    }
  } else {
    // Hidden Leaf dark indigo timber rafters & teal/gold accent beam (zero ctx.clip!)
    ctx.fillStyle = '#0e0817';
    for (let tx = pl.x + 20; tx < pl.x + pl.w - 8; tx += 36) {
      const ty = getPlatformSurfaceY(pl, tx, time);
      const by = getPlatformBottomY(pl, tx, time);
      const th = Math.round(by - ty - 14);
      if (th > 2) ctx.fillRect(Math.round(tx), Math.round(ty + 14), 4, th);
    }
    if (pl.h >= 60) {
      for (let tx = pl.x + 40; tx < pl.x + pl.w - 40; tx += 72) {
        const ty = getPlatformSurfaceY(pl, tx, time);
        const by = getPlatformBottomY(pl, tx, time);
        if (by - ty > 48) {
          ctx.fillStyle = 'rgba(77, 230, 197, 0.25)';
          ctx.fillRect(Math.round(tx), Math.round(ty + 28), 18, 16);
        }
      }
    }
    ctx.strokeStyle = '#6e1d2c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    botPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y - 3) : ctx.lineTo(pt.x, pt.y - 3)));
    ctx.stroke();
  }

  // Top walkable deck cap following exact slope curve
  ctx.strokeStyle = theme.platformTop;
  ctx.lineWidth = Math.min(18, Math.max(10, pl.h * 0.42));
  ctx.beginPath();
  topPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y + 4) : ctx.lineTo(pt.x, pt.y + 4)));
  ctx.stroke();

  // Crisp high-chroma walkable edge highlight
  ctx.strokeStyle =
    theme.id === 'hyperbolic_wasteland'
      ? '#f4c842'
      : theme.id === 'hidden_leaf'
        ? '#ff8c6b'
        : '#eef2f6';
  ctx.lineWidth = 3;
  ctx.beginPath();
  topPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y + 1) : ctx.lineTo(pt.x, pt.y + 1)));
  ctx.stroke();

  // Signature 1px/3px trim rail directly below deck cap
  ctx.strokeStyle = theme.platformTrim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  topPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y + 13) : ctx.lineTo(pt.x, pt.y + 13)));
  ctx.stroke();

  // Exposed coral/gold rebar under floating debris (Stark Tower)
  if (theme.id === 'stark_tower' && pl.jaggedBottom) {
    ctx.fillStyle = COSMIC_PALETTE.coral;
    for (let i = 1; i < botPts.length; i += 2) {
      const bp = botPts[i];
      ctx.fillRect(Math.round(bp.x - 1), Math.round(bp.y - 2), 3, 12 + (i % 3) * 5);
    }
  }

  // Upturned Japanese eaves & gold ridge finials (Hidden Leaf)
  if (pl.kind === 'roof') {
    const lpt = topPts[0];
    const rpt = topPts[topPts.length - 1];
    for (const [pt, dir] of [
      [lpt, -1],
      [rpt, 1],
    ] as const) {
      ctx.fillStyle = COSMIC_PALETTE.voidDeep;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - 2);
      ctx.lineTo(pt.x + dir * 20, pt.y - 10);
      ctx.lineTo(pt.x + dir * 16, pt.y + 9);
      ctx.lineTo(pt.x, pt.y + 11);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a3263a';
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x + dir * 15, pt.y - 6);
      ctx.lineTo(pt.x + dir * 12, pt.y + 6);
      ctx.lineTo(pt.x, pt.y + 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = COSMIC_PALETTE.gold;
      ctx.fillRect(Math.round(pt.x + dir * 12), Math.round(pt.y - 5), 3, 3);
    }
    if (pl.peakHeight && pl.peakHeight > 12) {
      const peakX = pl.x + pl.w * 0.5;
      const peakY = getPlatformSurfaceY(pl, peakX, time);
      ctx.fillStyle = COSMIC_PALETTE.voidDeep;
      ctx.fillRect(Math.round(peakX - 9), Math.round(peakY - 12), 18, 12);
      ctx.fillStyle = COSMIC_PALETTE.gold;
      ctx.fillRect(Math.round(peakX - 6), Math.round(peakY - 9), 12, 8);
      ctx.fillStyle = COSMIC_PALETTE.offWhite;
      ctx.fillRect(Math.round(peakX - 2), Math.round(peakY - 14), 4, 6);
    }
  }

  ctx.restore();
}

export function drawPropPixelArt(
  ctx: CanvasRenderingContext2D,
  pr: DestructibleProp,
  t: number
): void {
  const cx = pr.x + pr.w / 2;
  const dmgPct = pr.hp / pr.maxHp;

  ctx.save();
  if (pr.hitFlash > 0) {
    ctx.fillStyle = COSMIC_PALETTE.offWhite;
    ctx.fillRect(pr.x - 2, pr.y - 2, pr.w + 4, pr.h + 4);
    ctx.restore();
    return;
  }

  // Grounding skirt
  ctx.fillStyle = COSMIC_PALETTE.voidDeep;
  ctx.fillRect(pr.x + 2, pr.y + pr.h - 2, pr.w - 4, 7);

  if (pr.kind === 'boulder') {
    ctx.fillStyle = COSMIC_PALETTE.voidDeep;
    ctx.beginPath();
    ctx.moveTo(pr.x + 2, pr.y + pr.h);
    ctx.lineTo(pr.x - 2, pr.y + pr.h * 0.48);
    ctx.lineTo(pr.x + pr.w * 0.24, pr.y);
    ctx.lineTo(pr.x + pr.w * 0.78, pr.y + 4);
    ctx.lineTo(pr.x + pr.w + 2, pr.y + pr.h * 0.52);
    ctx.lineTo(pr.x + pr.w - 4, pr.y + pr.h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#5c4154';
    ctx.beginPath();
    ctx.moveTo(pr.x + 5, pr.y + pr.h - 3);
    ctx.lineTo(pr.x + 2, pr.y + pr.h * 0.48);
    ctx.lineTo(pr.x + pr.w * 0.26, pr.y + 4);
    ctx.lineTo(pr.x + pr.w * 0.75, pr.y + 7);
    ctx.lineTo(pr.x + pr.w - 2, pr.y + pr.h * 0.52);
    ctx.lineTo(pr.x + pr.w - 7, pr.y + pr.h - 3);
    ctx.closePath();
    ctx.fill();

    // Crisp sunlit coral/sand facet
    ctx.fillStyle = '#b0806e';
    ctx.beginPath();
    ctx.moveTo(pr.x + 5, pr.y + pr.h * 0.46);
    ctx.lineTo(pr.x + pr.w * 0.26, pr.y + 4);
    ctx.lineTo(pr.x + pr.w * 0.62, pr.y + 8);
    ctx.lineTo(pr.x + pr.w * 0.4, pr.y + pr.h * 0.48);
    ctx.closePath();
    ctx.fill();
    // Deep violet shadow face
    ctx.fillStyle = '#33203d';
    ctx.beginPath();
    ctx.moveTo(pr.x + pr.w * 0.58, pr.y + pr.h * 0.45);
    ctx.lineTo(pr.x + pr.w - 2, pr.y + pr.h * 0.52);
    ctx.lineTo(pr.x + pr.w - 7, pr.y + pr.h - 3);
    ctx.lineTo(pr.x + pr.w * 0.48, pr.y + pr.h - 3);
    ctx.closePath();
    ctx.fill();
  } else if (pr.kind === 'reactor_core') {
    // Crisp 8-point pixel telemetry halo instead of blurry circle glow
    drawPixelTickHalo(ctx, cx, pr.y + pr.h * 0.5, pr.w * 0.78, 'rgba(45, 226, 230, 0.5)', t * 0.8, 3);

    ctx.fillStyle = COSMIC_PALETTE.voidDeep;
    ctx.fillRect(pr.x - 2, pr.y - 2, pr.w + 4, pr.h + 4);
    ctx.fillStyle = '#1b2640';
    ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
    ctx.fillStyle = '#355475';
    ctx.fillRect(pr.x + 2, pr.y + 2, pr.w - 4, 8);
    ctx.fillRect(pr.x + 2, pr.y + pr.h - 10, pr.w - 4, 8);

    const pulse = 0.78 + Math.sin(t * 8) * 0.22;
    ctx.fillStyle = '#1b334f';
    ctx.fillRect(pr.x + 8, pr.y + 12, pr.w - 16, pr.h - 24);
    ctx.fillStyle = COSMIC_PALETTE.cyan;
    ctx.globalAlpha = pulse;
    ctx.fillRect(pr.x + 12, pr.y + 12, pr.w - 24, pr.h - 24);
    ctx.fillStyle = COSMIC_PALETTE.offWhite;
    ctx.fillRect(pr.x + 16, pr.y + 14, 6, pr.h - 28);
    ctx.globalAlpha = 1;
    // Gold coil bands
    ctx.fillStyle = COSMIC_PALETTE.gold;
    ctx.fillRect(pr.x + 4, pr.y + 22, pr.w - 8, 4);
    ctx.fillRect(pr.x + 4, pr.y + pr.h - 26, pr.w - 8, 4);
  } else if (pr.kind === 'crate') {
    ctx.fillStyle = COSMIC_PALETTE.voidDeep;
    ctx.fillRect(pr.x - 3, pr.y - 3, pr.w + 6, pr.h + 6);
    ctx.fillStyle = '#6b3a4a';
    ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
    ctx.fillStyle = '#b06d54';
    ctx.fillRect(pr.x + 5, pr.y + 5, pr.w - 10, pr.h - 10);
    ctx.strokeStyle = '#3d1e32';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(pr.x + 4, pr.y + 4);
    ctx.lineTo(pr.x + pr.w - 4, pr.y + pr.h - 4);
    ctx.moveTo(pr.x + pr.w - 4, pr.y + 4);
    ctx.lineTo(pr.x + 4, pr.y + pr.h - 4);
    ctx.stroke();
    // Crisp cyan/slate corner rivets
    ctx.fillStyle = '#274a6e';
    for (const [bx, by] of [
      [pr.x, pr.y],
      [pr.x + pr.w - 8, pr.y],
      [pr.x, pr.y + pr.h - 8],
      [pr.x + pr.w - 8, pr.y + pr.h - 8],
    ]) {
      ctx.fillRect(bx, by, 8, 8);
      ctx.fillStyle = COSMIC_PALETTE.cyan;
      ctx.fillRect(bx + 2, by + 2, 2, 2);
      ctx.fillStyle = '#274a6e';
    }
  } else if (pr.kind === 'lantern_post') {
    drawPixelTickHalo(ctx, cx, pr.y + 20, 26, 'rgba(244, 200, 66, 0.48)', t * 0.4, 3);
    ctx.fillStyle = COSMIC_PALETTE.voidDeep;
    ctx.fillRect(cx - 6, pr.y + 18, 12, pr.h - 18);
    ctx.fillStyle = '#4a2335';
    ctx.fillRect(cx - 4, pr.y + 20, 8, pr.h - 20);
    ctx.fillStyle = COSMIC_PALETTE.voidDeep;
    ctx.fillRect(pr.x, pr.y + 8, pr.w, 22);
    ctx.fillStyle = COSMIC_PALETTE.coral;
    ctx.fillRect(pr.x + 3, pr.y + 11, pr.w - 6, 16);
    ctx.fillStyle = COSMIC_PALETTE.gold;
    ctx.fillRect(pr.x + 7, pr.y + 14, pr.w - 14, 10);
    // Pitched crimson roof cap
    ctx.fillStyle = COSMIC_PALETTE.voidDeep;
    ctx.beginPath();
    ctx.moveTo(pr.x - 8, pr.y + 10);
    ctx.lineTo(cx, pr.y - 4);
    ctx.lineTo(pr.x + pr.w + 8, pr.y + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a3263a';
    ctx.beginPath();
    ctx.moveTo(pr.x - 4, pr.y + 9);
    ctx.lineTo(cx, pr.y);
    ctx.lineTo(pr.x + pr.w + 4, pr.y + 9);
    ctx.closePath();
    ctx.fill();
  }

  if (dmgPct < 0.65) {
    ctx.strokeStyle = COSMIC_PALETTE.voidDeep;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 8, pr.y + 6);
    ctx.lineTo(cx + 2, pr.y + pr.h * 0.45);
    ctx.lineTo(cx - 4, pr.y + pr.h - 10);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Renders a genuine 1:1 miniature snapshot of how the actual playable arena looks —
 * exact Bayer 4x4 dithered backdrop + scaled real `createArena(themeId)` geometry,
 * bridges, wind currents, teleport rifts, swaying lanterns, jump pads, and props.
 */
export function drawArenaScenePreview(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  themeId: MapThemeId,
  time: number,
  opts: { mini?: boolean } = {}
): void {
  const mini = Boolean(opts.mini);
  const theme = getMapTheme(themeId);
  const arena = getCachedPreviewArena(themeId);

  drawParallaxBackdrop(ctx, w, h, theme, time, ARENA_WIDTH / 2, ARENA_HEIGHT / 2, { mini });

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Frame the full playable arena cleanly inside the preview card above the bottom label strip
  const padX = mini ? 4 : 10;
  const padTop = mini ? 6 : 22;
  const padBottom = mini ? 18 : Math.min(148, Math.round(h * 0.25));
  const availW = Math.max(20, w - padX * 2);
  const availH = Math.max(20, h - padTop - padBottom);
  const scale = Math.min(availW / arena.width, availH / arena.height);
  const drawW = arena.width * scale;
  const drawH = arena.height * scale;
  const offX = (w - drawW) / 2;
  const offY = padTop + (availH - drawH) * 0.92;

  ctx.translate(offX, offY);
  ctx.scale(scale, scale);

  for (const wc of arena.windCurrents) {
    drawWindCurrentPixelArt(ctx, wc, time);
  }
  for (const rift of arena.energyRifts) {
    drawEnergyRiftPixelArt(ctx, rift, time);
  }
  for (const pl of arena.platforms) {
    drawPlatformPixelArt(ctx, pl, theme, time);
  }
  for (const lan of arena.lanterns) {
    drawLanternPixelArt(ctx, lan, time);
  }
  for (const jp of arena.jumpPads) {
    drawJumpPadPixelArt(ctx, jp, time);
  }
  for (const pr of arena.props) {
    drawPropPixelArt(ctx, pr, time);
  }

  ctx.restore();
}
