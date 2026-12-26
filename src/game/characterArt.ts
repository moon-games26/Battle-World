import { getHero } from './heroes';
import type { AnimPose, HeroId } from './types';

export interface DrawHeroOptions {
  x: number;
  y: number;
  facing?: 1 | -1;
  aimAngle?: number;
  scale?: number;
  walkPhase?: number;
  isFlying?: boolean;
  pose?: AnimPose;
  time?: number;
  hitFlash?: boolean;
  stealth?: boolean;
  portrait?: boolean;
  isClone?: boolean;
  isBoss?: boolean;
  ultGlow?: boolean;
  shieldActive?: boolean;
  reflectActive?: boolean;
  empStunned?: boolean;
  slowed?: boolean;
}

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawOutlinedPx(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline = '#0c0b16'
): void {
  px(ctx, x - 1, y - 1, w + 2, h + 2, outline);
  px(ctx, x, y, w, h, fill);
}

/**
 * 3-tone shaded pixel-art rectangle (base + crisp top/left highlight + bottom/right shadow).
 */
function drawShadedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  hi?: string,
  sh?: string
): void {
  drawOutlinedPx(ctx, x, y, w, h, base);
  if (hi) px(ctx, x, y, w, Math.min(2, Math.max(1, h - 2)), hi);
  if (sh) {
    px(ctx, x, y + h - 2, w, 2, sh);
    px(ctx, x + w - 2, y + 1, 2, h - 2, sh);
  }
}

/**
 * High-craft 3-tone cel-shaded pixel-art sprite renderer for all 9 crossover fighters.
 * Uses crisp integer grids, specular metal highlights, multi-segment flowing capes,
 * expressive hair silhouettes, rim lighting, and hero-specific weapons & energy auras.
 */
export function drawHeroCharacter(
  ctx: CanvasRenderingContext2D,
  heroId: HeroId,
  opts: DrawHeroOptions
): void {
  const hero = getHero(heroId);
  const p = hero.palette;
  const t = opts.time ?? 0;
  const facing = opts.facing ?? 1;
  const scale = (opts.scale ?? 1.75) * (opts.isBoss ? 1.42 : 1);
  const pose = opts.pose ?? (opts.isFlying ? 'fly' : 'idle');
  const walk = opts.walkPhase ?? 0;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(opts.x), Math.round(opts.y));

  if (opts.stealth) ctx.globalAlpha = 0.32;
  else if (opts.isClone) ctx.globalAlpha = 0.78;

  // Surging pixel aura flames & sparks behind Ult-charged / Boss fighters
  if (opts.ultGlow || opts.isBoss || pose === 'ult') {
    const auraR = 21 * scale + Math.sin(t * 22) * 3 * scale;
    const auraCol = opts.isBoss ? '#22c55e' : p.aura;
    ctx.save();
    ctx.globalAlpha *= 0.28;
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + t * 5.2;
      const fx = Math.cos(ang) * (auraR * 0.42);
      const fy = Math.sin(ang) * (auraR * 0.54) - Math.abs(Math.sin(t * 15 + i)) * 6 * scale;
      px(ctx, fx - 4 * scale, fy - 6 * scale, 8 * scale, 12 * scale, auraCol);
    }
    ctx.restore();
    // Rising jagged pixel aura licks
    for (let i = -2; i <= 2; i++) {
      const fh = (10 + (Math.sin(t * 19 + i * 2.1) + 1) * 9) * scale;
      ctx.fillStyle = i % 2 === 0 ? auraCol : '#ffffff';
      ctx.globalAlpha = opts.stealth ? 0.18 : 0.46;
      ctx.fillRect(
        Math.round(i * 6 * scale - 2 * scale),
        Math.round(14 * scale - fh),
        Math.round(4 * scale),
        Math.round(fh)
      );
    }
    // Orbiting mini lightning/energy spark motes
    if (pose === 'ult' || opts.isBoss || heroId === 'goku' || heroId === 'vegeta') {
      ctx.globalAlpha = 0.85;
      for (let i = 0; i < 3; i++) {
        const a = t * 9 + i * 2.1;
        px(
          ctx,
          Math.cos(a) * 18 * scale,
          Math.sin(a * 1.4) * 14 * scale - 4 * scale,
          3 * scale,
          3 * scale,
          i === 0 ? '#ffffff' : auraCol
        );
      }
    }
    ctx.globalAlpha = opts.stealth ? 0.32 : opts.isClone ? 0.78 : 1;
  }

  const bob =
    pose === 'idle' && !opts.portrait
      ? Math.round(Math.sin(t * 5.2) * 1.1)
      : pose === 'fly'
        ? Math.round(Math.sin(t * 9.5) * 1.5)
        : 0;
  const lean =
    pose === 'dash' ? 0.26 : pose === 'fly' ? 0.15 : pose === 'run' ? 0.09 : 0;

  ctx.scale(facing * scale, scale);
  if (lean !== 0) ctx.rotate(lean);
  ctx.translate(0, bob);

  if (opts.portrait) {
    px(ctx, -10, 15, 20, 3, 'rgba(12,11,22,0.5)');
  }

  const stride = pose === 'run' ? Math.sin(walk) * 3.8 : pose === 'fly' ? -1.8 : 0;
  const capeWave = Math.sin(t * (pose === 'fly' || pose === 'dash' ? 16 : 6)) * 2.6;

  // --- MULTI-SEGMENT FLOWING CAPE ---
  if (p.cape) {
    const cBase = p.cape;
    const cDark = '#0c0b1648';
    const cRim = heroId === 'drdoom' ? '#4ade8055' : heroId === 'batman' ? '#47556988' : '#fef08a44';
    const cx = -6 - Math.abs(capeWave * 0.55);
    // Upper cape shoulder drape
    drawOutlinedPx(ctx, cx - 4, -6, 8, 10, cBase);
    px(ctx, cx - 4, -6, 8, 2, cRim);
    // Mid billowing fold
    drawOutlinedPx(ctx, cx - 6 - capeWave * 0.38, 2, 8, 10, cBase);
    px(ctx, cx - 4 - capeWave * 0.3, -2, 2, 12, cDark);
    // Lower tail tip (scalloped for Batman!)
    if (heroId === 'batman') {
      drawOutlinedPx(ctx, cx - 9 - capeWave * 0.72, 9, 4, 6, cBase);
      drawOutlinedPx(ctx, cx - 4 - capeWave * 0.52, 10, 4, 5, cBase);
    } else {
      drawOutlinedPx(ctx, cx - 7 - capeWave * 0.68, 9, 7, 6, cBase);
      px(ctx, cx - 7 - capeWave * 0.68, 13, 7, 2, cDark);
    }
  }

  // --- LEGS & BOOTS ---
  if (!opts.portrait) {
    const legCol =
      heroId === 'spiderman' ? p.secondary : heroId === 'drdoom' ? '#475569' : p.primary;
    const legHi =
      heroId === 'ironman'
        ? '#f87171'
        : heroId === 'goku' || heroId === 'naruto'
          ? '#fb923c'
          : heroId === 'superman'
            ? '#60a5fa'
            : heroId === 'drdoom'
              ? '#94a3b8'
              : 'rgba(255,255,255,0.18)';
    const bootCol =
      heroId === 'ironman' || heroId === 'superman' || heroId === 'thor' || heroId === 'vegeta'
        ? p.secondary
        : heroId === 'batman'
          ? '#0f172a'
          : heroId === 'spiderman'
            ? p.primary
            : '#1e293b';

    // Back leg (slightly shaded for depth separation)
    drawOutlinedPx(ctx, -5 - stride * 0.75, 6, 5, 9, legCol);
    px(ctx, -5 - stride * 0.75, 6, 5, 9, 'rgba(12,11,22,0.22)');
    px(ctx, -5 - stride * 0.75, 11, 5, 4, bootCol);
    px(ctx, -5 - stride * 0.75, 14, 5, 1, '#0c0b16');

    // Front leg (highlighted)
    drawShadedBox(ctx, 1 + stride * 0.75, 6, 5, 9, legCol, legHi, 'rgba(12,11,22,0.24)');
    px(ctx, 1 + stride * 0.75, 11, 5, 4, bootCol);
    px(ctx, 1 + stride * 0.75, 11, 5, 1, 'rgba(255,255,255,0.3)');
    px(ctx, 1 + stride * 0.75, 14, 6, 1, '#0c0b16'); // crisp toe sole

    // Thruster flame plumes under boots while flying / dashing
    if (pose === 'fly' || pose === 'dash') {
      const fl = 5 + Math.sin(t * 32) * 2.8;
      px(ctx, -4 - stride * 0.75, 15, 3, fl, p.aura);
      px(ctx, -3 - stride * 0.75, 15, 1, fl * 0.62, '#ffffff');
      px(ctx, 2 + stride * 0.75, 15, 3, fl, p.aura);
      px(ctx, 3 + stride * 0.75, 15, 1, fl * 0.62, '#ffffff');
    }
  } else {
    drawShadedBox(ctx, -6, 6, 12, 8, p.primary, 'rgba(255,255,255,0.16)', 'rgba(12,11,22,0.3)');
  }

  // --- TORSO (3-tone cel shading) ---
  drawShadedBox(ctx, -6, -5, 12, 12, p.primary, 'rgba(255,255,255,0.22)', 'rgba(12,11,22,0.28)');

  // Hero-specific chest plating, emblems, straps, & highlights
  switch (heroId) {
    case 'ironman':
      px(ctx, -6, -5, 12, 3, p.secondary);
      px(ctx, -6, -5, 12, 1, '#fef08a');
      px(ctx, -5, -2, 2, 5, '#991b1b');
      px(ctx, 3, -2, 2, 5, '#991b1b');
      px(ctx, -2, 3, 4, 4, p.secondary);
      px(ctx, -3, -2, 6, 5, '#0c0b16');
      px(ctx, -2, -1, 4, 3, '#38bdf8');
      px(ctx, -1, -1, 2, 2, '#e0f2fe');
      px(ctx, 0, -1, 1, 1, '#ffffff');
      break;
    case 'superman':
      px(ctx, -4, -3, 8, 5, '#0c0b16');
      px(ctx, -3, -2, 6, 3, p.secondary);
      px(ctx, -2, -2, 4, 2, p.accent);
      px(ctx, -1, -1, 2, 1, p.secondary);
      px(ctx, -6, 4, 12, 2, p.accent);
      px(ctx, -2, 4, 4, 2, p.secondary);
      px(ctx, -5, -4, 3, 1, '#93c5fd'); // muscle chest rim
      break;
    case 'drdoom':
      // Riveted steel chestplate & emerald hooded cowl
      px(ctx, -5, -4, 10, 9, '#64748b');
      px(ctx, -4, -3, 4, 6, '#94a3b8');
      px(ctx, 1, -3, 3, 6, '#475569');
      px(ctx, -6, -5, 12, 3, p.primary);
      px(ctx, -5, -3, 2, 2, '#facc15'); // cloak clasp
      px(ctx, 3, -3, 2, 2, '#facc15');
      px(ctx, -4, -2, 1, 1, '#4ade80');
      px(ctx, 4, -2, 1, 1, '#4ade80');
      px(ctx, -6, 4, 12, 2, '#1e293b');
      px(ctx, -2, 3, 4, 3, '#facc15');
      break;
    case 'thor':
      px(ctx, -6, -5, 12, 2, '#334155');
      px(ctx, -5, -3, 4, 4, '#94a3b8');
      px(ctx, -4, -3, 2, 2, '#f8fafc'); // armor disc glint
      px(ctx, 1, -3, 4, 4, '#94a3b8');
      px(ctx, 2, -3, 2, 2, '#f8fafc');
      px(ctx, -4, 2, 3, 2, '#64748b');
      px(ctx, 1, 2, 3, 2, '#64748b');
      px(ctx, -6, 5, 12, 2, '#78350f');
      px(ctx, -2, 5, 4, 2, '#facc15');
      break;
    case 'batman':
      px(ctx, -5, -4, 10, 8, '#334155');
      px(ctx, -4, -2, 8, 3, '#0c0b16');
      px(ctx, -2, -2, 4, 1, '#64748b');
      px(ctx, -1, 0, 2, 1, '#facc15');
      px(ctx, -6, 4, 12, 2, p.accent);
      px(ctx, -5, 4, 1, 2, '#ca8a04');
      px(ctx, -1, 4, 2, 2, '#0c0b16');
      px(ctx, 3, 4, 1, 2, '#ca8a04');
      break;
    case 'spiderman':
      px(ctx, -6, -1, 2, 7, p.secondary);
      px(ctx, 4, -1, 2, 7, p.secondary);
      // Webbing grid lines
      px(ctx, -4, -3, 8, 1, 'rgba(12,11,22,0.35)');
      px(ctx, -4, 2, 8, 1, 'rgba(12,11,22,0.35)');
      // Spider crest
      px(ctx, -1, -2, 2, 4, '#0c0b16');
      px(ctx, -3, -1, 6, 1, '#0c0b16');
      px(ctx, -3, 1, 6, 1, '#0c0b16');
      px(ctx, -2, -4, 1, 2, '#0c0b16');
      px(ctx, 1, -4, 1, 2, '#0c0b16');
      break;
    case 'goku':
      px(ctx, -3, -5, 6, 5, p.secondary);
      px(ctx, -2, -5, 4, 2, '#3b82f6');
      px(ctx, -6, 4, 12, 2, p.secondary);
      px(ctx, -4, 5, 3, 3, p.secondary); // dangling sash tie
      px(ctx, 1, -1, 3, 3, '#f8fafc');
      px(ctx, 2, 0, 1, 1, '#0c0b16'); // kanji dot
      break;
    case 'vegeta':
      // Crisp white Saiyan battle armor with ribbed shoulder straps
      px(ctx, -6, -5, 12, 10, '#f8fafc');
      px(ctx, -6, -5, 12, 2, '#e2e8f0');
      px(ctx, -6, -5, 3, 5, '#facc15');
      px(ctx, 3, -5, 3, 5, '#facc15');
      px(ctx, -5, -1, 10, 1, '#cbd5e1');
      px(ctx, -5, 1, 10, 1, '#cbd5e1');
      px(ctx, -5, 3, 10, 1, '#94a3b8');
      px(ctx, -6, 5, 12, 2, '#1d4ed8');
      break;
    case 'naruto':
      px(ctx, -6, -5, 12, 4, '#0f172a');
      px(ctx, -5, -5, 10, 1, '#334155');
      px(ctx, -1, -3, 2, 10, '#e2e8f0');
      px(ctx, -6, 4, 12, 2, '#0f172a');
      px(ctx, 2, -2, 3, 2, '#dc2626'); // red Uzumaki shoulder crest hint
      break;
  }

  // --- BACK ARM ---
  drawOutlinedPx(ctx, -8, -4, 3, 8, p.primary);
  px(ctx, -8, -4, 3, 8, 'rgba(12,11,22,0.22)');

  // --- HEAD ---
  const headY = -16;
  if (heroId === 'ironman') {
    drawShadedBox(ctx, -5, headY, 10, 10, p.primary, '#fca5a5', '#7f1d1d');
    px(ctx, -3, headY + 2, 7, 7, p.secondary);
    px(ctx, -3, headY + 2, 7, 1, '#fef9c3'); // gold sheen
    px(ctx, -2, headY + 4, 2, 2, '#38bdf8'); // back eye slit
    px(ctx, 1, headY + 4, 3, 2, '#7dd3fc'); // front glowing visor
    px(ctx, 2, headY + 4, 1, 1, '#ffffff');
    px(ctx, -6, headY + 4, 2, 3, p.secondary);
    px(ctx, -2, headY + 7, 5, 1, '#7f1d1d'); // faceplate mouth line
  } else if (heroId === 'drdoom') {
    drawShadedBox(ctx, -6, headY - 1, 12, 11, p.primary, '#4ade8055', '#064e3b');
    px(ctx, -4, headY + 2, 8, 7, '#64748b');
    px(ctx, -4, headY + 2, 4, 7, '#94a3b8'); // metallic mask half-highlight
    px(ctx, -3, headY + 4, 2, 2, '#4ade80');
    px(ctx, 1, headY + 4, 2, 2, '#4ade80');
    px(ctx, -3, headY + 4, 1, 1, '#ffffff');
    px(ctx, 2, headY + 4, 1, 1, '#ffffff');
    px(ctx, -2, headY + 7, 5, 1, '#0c0b16');
    // Subtle metal rivets
    px(ctx, -4, headY + 6, 1, 1, '#0c0b16');
    px(ctx, 3, headY + 6, 1, 1, '#0c0b16');
  } else if (heroId === 'batman') {
    drawShadedBox(ctx, -5, headY, 10, 10, '#0f172a', '#334155', '#020617');
    drawOutlinedPx(ctx, -5, headY - 6, 2, 6, '#0f172a');
    drawOutlinedPx(ctx, 3, headY - 6, 2, 6, '#0f172a');
    px(ctx, -4, headY - 5, 1, 3, '#475569'); // ear highlight
    px(ctx, -2, headY + 6, 6, 4, p.skin);
    px(ctx, -1, headY + 8, 4, 1, 'rgba(12,11,22,0.35)'); // stern mouth
    px(ctx, 0, headY + 3, 3, 2, '#ffffff'); // sharp eye lens
    px(ctx, -3, headY + 3, 2, 1, '#cbd5e1');
  } else if (heroId === 'spiderman') {
    drawShadedBox(ctx, -5, headY, 10, 10, p.primary, '#f87171', '#7f1d1d');
    // Mask web cross lines
    px(ctx, 0, headY, 1, 10, 'rgba(12,11,22,0.3)');
    px(ctx, -5, headY + 2, 10, 1, 'rgba(12,11,22,0.28)');
    // Expressive big comic lenses
    px(ctx, -2, headY + 3, 3, 3, '#0c0b16');
    px(ctx, -1, headY + 3, 2, 2, '#ffffff');
    px(ctx, 2, headY + 2, 3, 4, '#0c0b16');
    px(ctx, 2, headY + 3, 2, 2, '#e0f2fe');
    px(ctx, 3, headY + 3, 1, 1, '#ffffff');
  } else {
    drawShadedBox(ctx, -5, headY, 10, 10, p.skin, '#ffedd5', 'rgba(124,45,18,0.24)');
    const isSSJ = (pose === 'ult' || opts.ultGlow) && (heroId === 'goku' || heroId === 'vegeta');
    const eyeCol = isSSJ
      ? '#22d3ee'
      : heroId === 'superman' && pose === 'shoot'
        ? '#ef4444'
        : '#0c0b16';
    px(ctx, 1, headY + 4, 2, 2, eyeCol);
    px(ctx, -2, headY + 4, 2, 2, eyeCol);
    if (isSSJ || (heroId === 'superman' && pose === 'shoot')) {
      px(ctx, 2, headY + 4, 1, 1, '#ffffff');
    }

    if (heroId === 'superman') {
      drawOutlinedPx(ctx, -6, headY - 3, 11, 5, p.hair);
      px(ctx, -5, headY - 3, 8, 1, '#3b82f688'); // blue-black comic hair glint
      px(ctx, 2, headY + 1, 2, 2, p.hair); // signature S-curl
    } else if (heroId === 'thor') {
      drawShadedBox(ctx, -6, headY - 2, 11, 5, '#cbd5e1', '#ffffff', '#64748b');
      px(ctx, -7, headY + 1, 3, 8, p.hair);
      px(ctx, -7, headY + 1, 1, 6, '#fef08a');
      drawOutlinedPx(ctx, -8, headY - 6, 3, 5, '#f8fafc'); // winged helm
      px(ctx, -6, headY - 4, 1, 3, '#cbd5e1');
    } else if (heroId === 'goku') {
      const hc = pose === 'ult' ? '#facc15' : p.hair;
      const hHi = pose === 'ult' ? '#fef9c3' : '#334155';
      drawOutlinedPx(ctx, -7, headY - 4, 13, 5, hc);
      drawOutlinedPx(ctx, -10, headY - 2, 4, 3, hc);
      drawOutlinedPx(ctx, -8, headY - 8, 4, 5, hc);
      drawOutlinedPx(ctx, 2, headY - 7, 4, 4, hc);
      drawOutlinedPx(ctx, 4, headY - 2, 3, 3, hc);
      px(ctx, -7, headY - 7, 2, 2, hHi);
      px(ctx, 2, headY - 6, 2, 2, hHi);
    } else if (heroId === 'vegeta') {
      const hc = pose === 'ult' ? '#facc15' : p.hair;
      const hHi = pose === 'ult' ? '#fef9c3' : '#334155';
      drawOutlinedPx(ctx, -5, headY - 10, 9, 11, hc);
      drawOutlinedPx(ctx, -3, headY - 13, 5, 4, hc);
      px(ctx, -4, headY - 9, 2, 6, hHi);
      px(ctx, -1, headY + 1, 2, 2, p.skin);
    } else if (heroId === 'naruto') {
      drawOutlinedPx(ctx, -6, headY - 5, 12, 6, p.hair);
      drawOutlinedPx(ctx, -8, headY - 3, 3, 3, p.hair);
      drawOutlinedPx(ctx, 3, headY - 8, 3, 4, p.hair);
      px(ctx, -5, headY - 4, 7, 1, '#fef9c3');
      // Flowing navy Leaf headband tails
      const hb = Math.sin(t * 14) * 1.4;
      px(ctx, -8, headY + 1 + hb * 0.4, 3, 2, '#1e3a8a');
      px(ctx, -10, headY + 2 + hb, 3, 2, '#1e3a8a');
      px(ctx, -5, headY + 1, 10, 2, '#1e3a8a');
      px(ctx, -2, headY + 1, 5, 2, '#cbd5e1');
      px(ctx, -1, headY + 1, 2, 1, '#ffffff');
      px(ctx, -6, headY + 4, 2, 1, '#0c0b1655');
      px(ctx, -6, headY + 6, 2, 1, '#0c0b1655');
    }
  }

  // --- FRONT ARM & HERO WEAPON ---
  const armY = pose === 'shoot' || pose === 'ult' ? -5 : -3;
  const armW = pose === 'shoot' || pose === 'ult' ? 10 : 5;
  const armCol =
    heroId === 'goku' || heroId === 'naruto' ? p.skin : heroId === 'drdoom' ? '#64748b' : p.primary;
  drawShadedBox(ctx, 3, armY, armW, 4, armCol, 'rgba(255,255,255,0.28)', 'rgba(12,11,22,0.28)');

  if (heroId === 'ironman') {
    px(ctx, 3 + armW - 3, armY, 3, 4, p.secondary);
    if (pose === 'shoot' || pose === 'ult') {
      px(ctx, 3 + armW, armY - 2, 5, 8, '#38bdf8');
      px(ctx, 3 + armW + 1, armY - 1, 3, 6, '#e0f2fe');
      px(ctx, 3 + armW + 2, armY, 2, 4, '#ffffff');
    }
  } else if (heroId === 'thor') {
    const hx = 3 + armW - 1;
    px(ctx, hx, armY - 3, 2, 9, '#78350f');
    px(ctx, hx - 1, armY + 5, 3, 1, '#92400e'); // leather wrist strap
    drawShadedBox(ctx, hx - 2, armY - 7, 7, 5, '#94a3b8', '#ffffff', '#475569');
    if (pose === 'shoot' || pose === 'ult') {
      px(ctx, hx + 4, armY - 6, 2, 3, '#38bdf8');
    }
  } else if (heroId === 'drdoom') {
    px(ctx, 3 + armW - 2, armY, 2, 4, '#cbd5e1');
    if (pose === 'shoot' || pose === 'ult') {
      px(ctx, 3 + armW, armY - 1, 4, 6, '#4ade80');
      px(ctx, 3 + armW + 1, armY, 2, 4, '#dcfce7');
    }
  } else if (heroId === 'batman') {
    px(ctx, 3 + armW, armY - 1, 4, 2, '#facc15');
    px(ctx, 3 + armW + 1, armY + 1, 2, 1, '#ca8a04');
  } else if (heroId === 'naruto') {
    px(ctx, 3 + armW, armY + 1, 5, 2, '#e2e8f0');
    px(ctx, 3 + armW - 1, armY, 2, 2, '#ef4444'); // red ribbon handle
  } else if (heroId === 'spiderman' && (pose === 'shoot' || pose === 'ult')) {
    px(ctx, 3 + armW, armY, 4, 2, '#f8fafc');
  } else if ((heroId === 'goku' || heroId === 'vegeta') && (pose === 'shoot' || pose === 'ult')) {
    px(ctx, 3 + armW, armY - 2, 4, 6, p.aura);
    px(ctx, 3 + armW + 1, armY - 1, 2, 4, '#ffffff');
  }

  // Fast crisp white hit flash
  if (opts.hitFlash) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fillRect(-7, -17, 14, 31);
  }

  ctx.restore();

  // --- WORLD-SPACE STATUS OVERLAYS (unflipped) ---
  ctx.save();
  ctx.translate(Math.round(opts.x), Math.round(opts.y));

  // Boss emerald crown emblem above head
  if (opts.isBoss) {
    px(ctx, -10, -56, 20, 4, '#22c55e');
    px(ctx, -8, -62, 4, 6, '#4ade80');
    px(ctx, -2, -65, 4, 9, '#fef08a');
    px(ctx, 4, -62, 4, 6, '#4ade80');
  }

  if (opts.shieldActive || opts.reflectActive) {
    const r = 28 * (opts.scale ? opts.scale / 1.75 : 1) * (opts.isBoss ? 1.45 : 1);
    const scol = opts.reflectActive ? '#4ade80' : '#38bdf8';
    ctx.strokeStyle = scol;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.72 + Math.sin(t * 14) * 0.16;
    ctx.beginPath();
    // Crisp hexagonal pixel-feel shield contour
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * Math.PI * 2 + t * 0.8;
      const sx = Math.cos(a) * r;
      const sy = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
    ctx.fillStyle = opts.reflectActive ? 'rgba(74, 222, 128, 0.14)' : 'rgba(56, 189, 248, 0.14)';
    ctx.fill();
  }

  if (opts.empStunned) {
    ctx.fillStyle = '#facc15';
    for (let i = 0; i < 4; i++) {
      const a = t * 11 + i * 1.57;
      ctx.fillRect(Math.cos(a) * 20 - 2, Math.sin(a) * 14 - 22, 4, 4);
    }
  }

  if (opts.slowed) {
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-16, 4);
    ctx.lineTo(16, 10);
    ctx.moveTo(-16, 12);
    ctx.lineTo(16, 4);
    ctx.stroke();
  }

  ctx.restore();
}
