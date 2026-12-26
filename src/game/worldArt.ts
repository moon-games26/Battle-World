import type { MapTheme } from './types';

const skyCache = new Map<string, HTMLCanvasElement>();

/**
 * Offscreen-cached multi-band stepped sky, celestial bodies, god-rays, and starfields.
 * Keeps live gameplay silky smooth at 60fps while delivering AAA indie pixel-art atmosphere.
 */
function getSkyCanvas(
  w: number,
  h: number,
  theme: MapTheme,
  mini: boolean
): HTMLCanvasElement {
  const key = `${theme.id}:${w}:${h}:${mini ? 1 : 0}`;
  const cached = skyCache.get(key);
  if (cached) return cached;

  if (skyCache.size > 16) {
    const first = skyCache.keys().next().value;
    if (first) skyCache.delete(first);
  }

  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.floor(w));
  c.height = Math.max(1, Math.floor(h));
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.imageSmoothingEnabled = false;

  // Stepped sky gradient bands with Bayer-style 2px dither transitions
  const bands = mini ? 8 : 16;
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    const col = lerpColor(
      t < 0.5 ? theme.skyStops[0] : theme.skyStops[1],
      t < 0.5 ? theme.skyStops[1] : theme.skyStops[2],
      t < 0.5 ? t * 2 : (t - 0.5) * 2
    );
    const y0 = Math.floor((i / bands) * h);
    const y1 = Math.ceil(((i + 1) / bands) * h);
    ctx.fillStyle = col;
    ctx.fillRect(0, y0, w, y1 - y0);

    if (!mini && i < bands - 1) {
      const nextT = (i + 1) / (bands - 1);
      const nextCol = lerpColor(
        nextT < 0.5 ? theme.skyStops[0] : theme.skyStops[1],
        nextT < 0.5 ? theme.skyStops[1] : theme.skyStops[2],
        nextT < 0.5 ? nextT * 2 : (nextT - 0.5) * 2
      );
      ctx.fillStyle = nextCol;
      for (let dx = 0; dx < w; dx += 8) {
        ctx.fillRect(dx, y1 - 6, 4, 2);
        ctx.fillRect(dx + 4, y1 - 4, 4, 2);
        ctx.fillRect(dx, y1 - 2, 4, 2);
      }
    }
  }

  if (theme.id === 'stark_tower') {
    const sx = w * 0.52;
    const sy = h * 0.45;
    const sr = mini ? 20 : Math.min(w, h) * 0.16;

    // Angled golden sunset god-rays
    if (!mini) {
      ctx.save();
      ctx.fillStyle = 'rgba(254, 215, 170, 0.055)';
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(sx + i * 24, sy);
        ctx.lineTo(sx + i * 165 - 120, h);
        ctx.lineTo(sx + i * 165 + 40, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Concentric atmospheric sun halos
    ctx.fillStyle = 'rgba(251, 146, 60, 0.14)';
    drawPixelCircle(ctx, sx, sy, sr * 1.9, mini ? 3 : 6);
    ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
    drawPixelCircle(ctx, sx, sy, sr * 1.38, mini ? 3 : 6);
    ctx.fillStyle = '#fbbf24';
    drawPixelCircle(ctx, sx, sy, sr, mini ? 3 : 5);
    ctx.fillStyle = '#fef08a';
    drawPixelCircle(ctx, sx, sy - sr * 0.1, sr * 0.78, mini ? 3 : 5);
    ctx.fillStyle = '#fefce8';
    drawPixelCircle(ctx, sx, sy - sr * 0.22, sr * 0.48, mini ? 3 : 5);

    // Subtle twilight cloud bands framing the horizon
    if (!mini) {
      for (let i = 0; i < 6; i++) {
        const cy = h * (0.14 + i * 0.07);
        const cx = ((i * 293 + 60) % w) - 100;
        const cw = 150 + (i % 3) * 70;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(124, 45, 18, 0.34)' : 'rgba(49, 46, 129, 0.32)';
        ctx.fillRect(cx, cy, cw, 12);
        ctx.fillRect(cx + 24, cy - 8, cw - 48, 8);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
        ctx.fillRect(cx + 8, cy + 10, cw - 16, 3);
      }
      // Faint early sunset stars at zenith
      for (let i = 0; i < 24; i++) {
        const stx = (i * 179 + 33) % w;
        const sty = (i * 53 + 11) % Math.floor(h * 0.24);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.5)' : 'rgba(254,240,138,0.4)';
        ctx.fillRect(stx, sty, 2, 2);
      }
    }
  } else if (theme.id === 'hyperbolic_wasteland') {
    const sx = w * 0.74;
    const sy = h * 0.24;
    const sr = mini ? 14 : Math.min(w, h) * 0.095;

    // Subtle bright high-noon sunbeams
    if (!mini) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + i * 240 - 380, h);
        ctx.lineTo(sx + i * 240 - 250, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    drawPixelCircle(ctx, sx, sy, sr * 2.1, mini ? 3 : 6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    drawPixelCircle(ctx, sx, sy, sr * 1.42, mini ? 3 : 6);
    ctx.fillStyle = '#fef9c3';
    drawPixelCircle(ctx, sx, sy, sr * 1.06, mini ? 3 : 5);
    ctx.fillStyle = '#ffffff';
    drawPixelCircle(ctx, sx, sy, sr * 0.85, mini ? 3 : 5);

    // Distant horizon warm shimmer haze
    if (!mini) {
      ctx.fillStyle = 'rgba(254, 243, 199, 0.28)';
      ctx.fillRect(0, Math.floor(h * 0.62), w, Math.ceil(h * 0.38));
    }
  } else {
    // Hidden Leaf Rooftops (Night / Neon)
    const mx = w * 0.76;
    const my = h * 0.21;
    const mr = mini ? 14 : Math.min(w, h) * 0.095;

    if (!mini) {
      // Soft indigo-emerald aurora nebula wisps across upper night sky
      ctx.fillStyle = 'rgba(16, 185, 129, 0.06)';
      for (let i = 0; i < 4; i++) {
        const ny = h * (0.08 + i * 0.09);
        ctx.fillRect((i * 210) % w, ny, 380, 18);
        ctx.fillRect(((i * 210) + 90) % w, ny - 10, 220, 10);
      }

      // Rich layered starfield
      for (let i = 0; i < 88; i++) {
        const stx = (i * 197 + 41) % w;
        const sty = (i * 89 + 19) % Math.floor(h * 0.6);
        const s = i % 9 === 0 ? 3 : 2;
        ctx.fillStyle =
          i % 4 === 0 ? '#a7f3d0' : i % 7 === 0 ? '#fde68a' : i % 5 === 0 ? '#bae6fd' : '#f8fafc';
        ctx.globalAlpha = 0.45 + ((i * 13) % 6) * 0.09;
        ctx.fillRect(stx, sty, s, s);
      }
      ctx.globalAlpha = 1;
    }

    // Moon halo & subtle craters
    ctx.fillStyle = 'rgba(186, 230, 253, 0.08)';
    drawPixelCircle(ctx, mx, my, mr * 2.1, mini ? 3 : 6);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.16)';
    drawPixelCircle(ctx, mx, my, mr * 1.48, mini ? 3 : 6);
    ctx.fillStyle = '#fef9c3';
    drawPixelCircle(ctx, mx, my, mr, mini ? 3 : 4);
    ctx.fillStyle = 'rgba(203, 213, 225, 0.42)';
    drawPixelCircle(ctx, mx - mr * 0.28, my - mr * 0.16, mr * 0.24, mini ? 2 : 4);
    drawPixelCircle(ctx, mx + mr * 0.34, my + mr * 0.22, mr * 0.16, mini ? 2 : 4);
    drawPixelCircle(ctx, mx + mr * 0.08, my + mr * 0.38, mr * 0.14, mini ? 2 : 4);
  }

  skyCache.set(key, c);
  return c;
}

/**
 * Multi-layer hand-inked pixel-art parallax backdrops unique to each of the 3 maps:
 * - Stark Tower Ruins (Sunset skyline, antennas, broken arc tower, god-rays, atmospheric haze)
 * - Hyperbolic Wasteland (Painted stepped mesas, Time Chamber dome, sculpted clouds)
 * - Hidden Leaf Rooftops (Moonlit Hokage ridge, curved multi-tier pagodas, glowing lanterns & mist)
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
  if (typeof document !== 'undefined') {
    ctx.drawImage(getSkyCanvas(iw, ih, theme, mini), 0, 0);
  } else {
    ctx.fillStyle = theme.skyStops[0];
    ctx.fillRect(0, 0, iw, ih);
  }

  const pFar = camX * 0.09;
  const pMid = camX * 0.22;

  if (theme.id === 'stark_tower') {
    // Drifting amber-lit sunset clouds
    if (!mini) {
      const cStep = 340;
      for (let x = -cStep; x < w + cStep; x += cStep) {
        const cx = x - ((pFar * 0.45 + time * 10) % cStep);
        const idx = Math.floor((x + pFar * 0.45) / cStep);
        const cy = h * 0.18 + (Math.abs(idx * 19) % 3) * 46;
        ctx.fillStyle = 'rgba(88, 28, 135, 0.28)';
        ctx.fillRect(Math.floor(cx), Math.floor(cy), 156, 18);
        ctx.fillRect(Math.floor(cx + 28), Math.floor(cy - 12), 96, 12);
        ctx.fillStyle = 'rgba(251, 146, 60, 0.28)';
        ctx.fillRect(Math.floor(cx + 6), Math.floor(cy + 14), 144, 4);
      }
    }

    // Far skyline silhouettes with angled glass setbacks & antennas
    ctx.fillStyle = theme.farSilhouette;
    const bStep = mini ? 24 : 96;
    for (let x = -bStep; x < w + bStep; x += bStep) {
      const idx = Math.floor((x + pFar) / bStep);
      const bh = h * (0.28 + ((Math.abs(idx * 37) % 10) * 0.032));
      const bx = Math.floor(x - ((pFar % bStep) + bStep) % bStep);
      const top = Math.floor(h - bh);
      const bw = bStep - (mini ? 2 : 6);
      ctx.fillStyle = theme.farSilhouette;
      ctx.fillRect(bx, top, bw, Math.ceil(bh));
      // Warm rim edge facing the sunset sun
      if (!mini) {
        ctx.fillStyle = 'rgba(251, 146, 60, 0.18)';
        ctx.fillRect(bx, top, 3, Math.ceil(bh));
        ctx.fillRect(bx, top, bw, 3);
      }
      // Roof crown & spire antenna
      if (Math.abs(idx) % 3 === 0) {
        ctx.fillStyle = theme.farSilhouette;
        ctx.fillRect(bx + Math.floor(bw * 0.25), top - (mini ? 5 : 22), Math.floor(bw * 0.5), mini ? 5 : 22);
        ctx.fillRect(bx + Math.floor(bw * 0.5) - 1, top - (mini ? 10 : 54), 3, mini ? 5 : 32);
        if (!mini && Math.sin(time * 3 + idx) > 0.2) {
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(bx + Math.floor(bw * 0.5) - 2, top - 56, 5, 5);
        }
      }
    }

    // Iconic damaged Stark / Avengers Tower hero landmark in mid-ground
    const tx = Math.floor(w * 0.52 - ((camX - 1100) * 0.14));
    const tw = mini ? 30 : 124;
    const th = Math.floor(h * 0.78);
    const ty = h - th;
    ctx.fillStyle = '#181426';
    ctx.fillRect(tx - Math.floor(tw / 2), ty, tw, th);
    // Tapered left/right glass wing fins
    ctx.beginPath();
    ctx.moveTo(tx - tw * 0.5, ty + (mini ? 8 : 52));
    ctx.lineTo(tx - tw * 0.76, h);
    ctx.lineTo(tx - tw * 0.5, h);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tx + tw * 0.5, ty + (mini ? 4 : 26));
    ctx.lineTo(tx + tw * 0.72, h);
    ctx.lineTo(tx + tw * 0.5, h);
    ctx.closePath();
    ctx.fill();
    // Sunlit orange rim strip & cool glass vertical ribs
    ctx.fillStyle = '#f97316';
    ctx.fillRect(tx + Math.floor(tw / 2) - (mini ? 2 : 5), ty + 4, mini ? 2 : 5, th);
    if (!mini) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.fillRect(tx - 38, ty + 90, 6, th - 90);
      ctx.fillRect(tx - 16, ty + 90, 4, th - 90);
      ctx.fillRect(tx + 12, ty + 90, 4, th - 90);
      ctx.fillRect(tx + 30, ty + 90, 6, th - 90);
      // Exposed broken top rebar notch
      ctx.fillStyle = '#0c0b16';
      ctx.fillRect(tx - tw * 0.5, ty, 24, 18);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(tx - 24, ty - 14, 3, 20);
      ctx.fillRect(tx - 14, ty - 22, 3, 28);
    }
    // Glowing Arc Reactor landing beacon ring near tower top
    const ringY = ty + (mini ? 12 : 48);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    drawPixelCircle(ctx, tx, ringY, mini ? 9 : 26, mini ? 2 : 4);
    ctx.fillStyle = '#38bdf8';
    drawPixelCircle(ctx, tx, ringY, mini ? 6 : 16, mini ? 2 : 3);
    ctx.fillStyle = '#e0f2fe';
    drawPixelCircle(ctx, tx, ringY, mini ? 3 : 8, mini ? 2 : 3);

    // Mid-layer ruined skyscrapers with warm amber windows & rooftop water towers
    const mStep = mini ? 36 : 150;
    for (let x = -mStep; x < w + mStep; x += mStep) {
      const idx = Math.floor((x + pMid) / mStep);
      const bh = h * (0.2 + ((Math.abs(idx * 53) % 8) * 0.032));
      const bx = Math.floor(x - ((pMid % mStep) + mStep) % mStep);
      const top = Math.floor(h - bh);
      const bw = mStep - (mini ? 4 : 18);
      ctx.fillStyle = theme.midSilhouette;
      ctx.fillRect(bx, top, bw, Math.ceil(bh));
      // Warm horizon highlight rim
      ctx.fillStyle = 'rgba(251, 146, 60, 0.28)';
      ctx.fillRect(bx, top, bw, mini ? 1 : 3);
      ctx.fillRect(bx + bw - 3, top, 3, Math.ceil(bh));
      if (!mini) {
        // Lit office window grid clusters
        for (let wy = top + 18; wy < h - 24; wy += 24) {
          for (let wx = bx + 14; wx < bx + bw - 18; wx += 22) {
            const hash = Math.abs(idx * 17 + wy * 3 + Math.floor(wx));
            if (hash % 5 === 0) {
              ctx.fillStyle = hash % 10 === 0 ? 'rgba(254, 240, 138, 0.42)' : 'rgba(251, 146, 60, 0.34)';
              ctx.fillRect(Math.floor(wx), wy, 10, 12);
            } else if (hash % 11 === 0) {
              ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
              ctx.fillRect(Math.floor(wx), wy, 10, 12);
            }
          }
        }
        // Rooftop AC unit silhouette
        ctx.fillStyle = '#25142d';
        ctx.fillRect(bx + 20, top - 12, 32, 12);
      }
    }

    // Foreground sunset haze veil to pop playable platforms forward cleanly
    if (!mini) {
      ctx.fillStyle = 'rgba(251, 146, 60, 0.08)';
      ctx.fillRect(0, Math.floor(h * 0.68), w, Math.ceil(h * 0.32));
      ctx.fillStyle = 'rgba(15, 11, 26, 0.24)';
      ctx.fillRect(0, Math.floor(h * 0.84), w, Math.ceil(h * 0.16));
    }
  } else if (theme.id === 'hyperbolic_wasteland') {
    // Stylized multi-puff pixel clouds with sunlit tops and cool slate undersides
    const cStep = mini ? 54 : 260;
    for (let x = -cStep; x < w + cStep; x += cStep) {
      const idx = Math.floor((x + pFar * 0.6) / cStep);
      const cx = Math.floor(x - ((pFar * 0.6 + time * 9) % cStep));
      const cy = Math.floor(h * 0.18 + (Math.abs(idx * 23) % 3) * (mini ? 8 : 38));
      const cw = mini ? 30 : 126;
      ctx.fillStyle = 'rgba(186, 230, 253, 0.65)';
      ctx.fillRect(cx, cy + (mini ? 2 : 8), cw, mini ? 4 : 12);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.fillRect(cx + 4, cy, cw - 8, mini ? 4 : 12);
      ctx.fillRect(cx + (mini ? 6 : 22), cy - (mini ? 4 : 14), mini ? 14 : 62, mini ? 4 : 14);
      ctx.fillRect(cx + (mini ? 12 : 48), cy - (mini ? 6 : 22), mini ? 8 : 36, mini ? 4 : 10);
    }

    // Iconic Hyperbolic Time Chamber dome & twin spires in far center-left
    const dx = Math.floor(w * 0.28 - ((camX - 1100) * 0.08));
    const domeY = Math.floor(h * 0.66);
    ctx.fillStyle = '#e7e5e4';
    ctx.fillRect(dx - (mini ? 14 : 58), domeY - (mini ? 6 : 24), mini ? 28 : 116, mini ? 22 : 120);
    ctx.fillStyle = '#f8fafc';
    drawPixelCircle(ctx, dx, domeY - (mini ? 6 : 24), mini ? 12 : 48, mini ? 2 : 4);
    // Spire finial
    ctx.fillRect(dx - (mini ? 1 : 3), domeY - (mini ? 24 : 116), mini ? 2 : 6, mini ? 18 : 66);
    if (!mini) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.fillRect(dx - 38, domeY + 8, 76, 6);
      ctx.fillRect(dx - 24, domeY + 24, 48, 4);
    }

    // Distant sculpted desert canyon mesas with angled sunlit/shaded faces
    const mStep = mini ? 48 : 220;
    for (let x = -mStep; x < w + mStep; x += mStep) {
      const idx = Math.floor((x + pFar) / mStep);
      const mh = h * (0.26 + ((Math.abs(idx * 29) % 6) * 0.036));
      const bx = Math.floor(x - ((pFar % mStep) + mStep) % mStep);
      const top = Math.floor(h - mh);
      // Shaded cliff silhouette polygon
      ctx.fillStyle = '#d6d3d1';
      ctx.beginPath();
      ctx.moveTo(bx - 16, h);
      ctx.lineTo(bx + (mini ? 8 : 34), top);
      ctx.lineTo(bx + mStep - (mini ? 12 : 52), top);
      ctx.lineTo(bx + mStep + 18, h);
      ctx.closePath();
      ctx.fill();
      // Sunlit right slope face
      ctx.fillStyle = '#f5f5f4';
      ctx.beginPath();
      ctx.moveTo(bx + mStep * 0.56, top);
      ctx.lineTo(bx + mStep - (mini ? 12 : 52), top);
      ctx.lineTo(bx + mStep + 18, h);
      ctx.lineTo(bx + mStep * 0.68, h);
      ctx.closePath();
      ctx.fill();
      // Horizontal sedimentary strata stripes
      if (!mini) {
        ctx.fillStyle = 'rgba(168, 162, 158, 0.42)';
        ctx.fillRect(bx + 26, top + 28, mStep - 68, 6);
        ctx.fillRect(bx + 12, top + 66, mStep - 38, 8);
      }
    }

    // Mid-layer sloped canyon ridges & sandstone arches
    const fStep = mini ? 40 : 190;
    for (let x = -fStep; x < w + fStep; x += fStep) {
      const idx = Math.floor((x + pMid) / fStep);
      const mh = h * (0.16 + ((Math.abs(idx * 41) % 5) * 0.028));
      const bx = Math.floor(x - ((pMid % fStep) + fStep) % fStep);
      const top = Math.floor(h - mh);
      ctx.fillStyle = '#b4aba4';
      ctx.beginPath();
      ctx.moveTo(bx - 20, h);
      ctx.lineTo(bx + 24, top + (idx % 2 === 0 ? 10 : 0));
      ctx.lineTo(bx + fStep * 0.6, top - (mini ? 4 : 18));
      ctx.lineTo(bx + fStep + 16, top + 12);
      ctx.lineTo(bx + fStep + 22, h);
      ctx.closePath();
      ctx.fill();
      // Warm rim edge
      ctx.fillStyle = '#e7e5e4';
      ctx.fillRect(bx + 26, top + (idx % 2 === 0 ? 10 : 0), fStep * 0.52, mini ? 2 : 4);
    }

    // Soft atmospheric dust haze band behind foreground platforms
    if (!mini) {
      ctx.fillStyle = 'rgba(254, 249, 195, 0.14)';
      ctx.fillRect(0, Math.floor(h * 0.72), w, Math.ceil(h * 0.28));
    }
  } else {
    // Hidden Leaf Rooftops (Night / Neon) — subtle twinkle on stars
    if (!mini) {
      for (let i = 0; i < 16; i++) {
        const stx = (i * 197 + 41) % w;
        const sty = (i * 89 + 19) % Math.floor(h * 0.54);
        if (Math.sin(time * 2.8 + i * 1.9) > 0.35) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(stx - 1, sty, 5, 2);
          ctx.fillRect(stx + 1, sty - 2, 2, 6);
        }
      }
      // Slowly drifting translucent night cloud ribbons near moon
      const cStep = 360;
      for (let x = -cStep; x < w + cStep; x += cStep) {
        const cx = Math.floor(x - ((pFar * 0.35 + time * 7) % cStep));
        const cy = Math.floor(h * 0.22 + (Math.abs(Math.floor(x / cStep)) % 2) * 38);
        ctx.fillStyle = 'rgba(30, 41, 59, 0.42)';
        ctx.fillRect(cx, cy, 180, 12);
        ctx.fillRect(cx + 30, cy - 8, 110, 8);
      }
    }

    // Far majestic Hokage mountain ridge & towering sloped cliff silhouette
    ctx.fillStyle = '#09111f';
    const rStep = mini ? 34 : 150;
    for (let x = -rStep; x < w + rStep; x += rStep) {
      const idx = Math.floor((x + pFar) / rStep);
      const bh = h * (0.31 + ((Math.abs(idx * 47) % 6) * 0.036));
      const bx = Math.floor(x - ((pFar % rStep) + rStep) % rStep);
      const top = Math.floor(h - bh);
      // Angled mountain shoulder slope
      ctx.beginPath();
      ctx.moveTo(bx - 18, h);
      ctx.lineTo(bx + 18, top);
      ctx.lineTo(bx + rStep - 16, top + 8);
      ctx.lineTo(bx + rStep + 18, h);
      ctx.closePath();
      ctx.fill();

      // Multi-tier peaked pagoda landmark silhouettes
      if (Math.abs(idx) % 2 === 0) {
        const px = bx + Math.floor(rStep * 0.5);
        const tiers = mini ? 2 : 3;
        for (let tier = 0; tier < tiers; tier++) {
          const tw = (rStep * 0.72) - tier * (mini ? 6 : 24);
          const ty = top - tier * (mini ? 8 : 26);
          ctx.fillStyle = '#0e172a';
          ctx.fillRect(Math.floor(px - tw * 0.36), ty - (mini ? 4 : 14), Math.floor(tw * 0.72), mini ? 6 : 20);
          // Sweeping pagoda eave triangle
          ctx.fillStyle = '#09111f';
          ctx.beginPath();
          ctx.moveTo(px - tw * 0.62, ty);
          ctx.lineTo(px, ty - (mini ? 8 : 22));
          ctx.lineTo(px + tw * 0.62, ty);
          ctx.closePath();
          ctx.fill();
          if (!mini && tier === tiers - 1) {
            // Tiny golden pagoda spire
            ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
            ctx.fillRect(px - 1, ty - 42, 3, 22);
          }
          // Glowing warm lantern strip on upper tier
          if (!mini && tier < tiers - 1) {
            ctx.fillStyle = 'rgba(251, 146, 60, 0.36)';
            ctx.fillRect(Math.floor(px - tw * 0.2), ty - 9, Math.floor(tw * 0.4), 5);
          }
        }
        ctx.fillStyle = '#09111f';
      }
    }

    // Mid-layer peaked ninja village rooftops with curved crimson eaves & glowing shoji windows
    const mStep = mini ? 34 : 142;
    for (let x = -mStep; x < w + mStep; x += mStep) {
      const idx = Math.floor((x + pMid) / mStep);
      const bh = h * (0.2 + ((Math.abs(idx * 31) % 6) * 0.03));
      const bx = Math.floor(x - ((pMid % mStep) + mStep) % mStep);
      const top = Math.floor(h - bh);
      const bw = mStep - (mini ? 4 : 14);
      ctx.fillStyle = theme.midSilhouette;
      ctx.fillRect(bx, top, bw, Math.ceil(bh));
      // Peaked crimson tiled eave triangle
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.moveTo(bx - (mini ? 3 : 12), top + (mini ? 2 : 6));
      ctx.lineTo(bx + bw * 0.5, top - (mini ? 6 : 20));
      ctx.lineTo(bx + bw + (mini ? 3 : 12), top + (mini ? 2 : 6));
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(bx - (mini ? 3 : 10), top + (mini ? 1 : 2), bw + (mini ? 6 : 20), mini ? 2 : 5);
      if (!mini) {
        // Glowing shoji paper windows & emerald neon sign strips
        for (let wy = top + 22; wy < h - 22; wy += 28) {
          for (let wx = bx + 16; wx < bx + bw - 22; wx += 26) {
            const hash = Math.abs(idx * 13 + wy);
            if (hash % 3 === 0) {
              ctx.fillStyle =
                Math.abs(idx) % 4 === 0
                  ? 'rgba(74, 222, 128, 0.38)'
                  : 'rgba(251, 146, 60, 0.44)';
              ctx.fillRect(Math.floor(wx), wy, 12, 15);
              ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
              ctx.fillRect(Math.floor(wx) + 5, wy, 2, 15);
              ctx.fillRect(Math.floor(wx), wy + 7, 12, 2);
            }
          }
        }
        // Subtle vertical neon banner accent
        if (Math.abs(idx) % 3 === 1) {
          ctx.fillStyle = 'rgba(34, 197, 94, 0.28)';
          ctx.fillRect(bx + 8, top + 18, 5, 36);
        }
      }
    }

    // Lush emerald ground mist band separating night skyline from active roofs
    if (!mini) {
      ctx.fillStyle = 'rgba(20, 184, 166, 0.08)';
      ctx.fillRect(0, Math.floor(h * 0.72), w, Math.ceil(h * 0.28));
      ctx.fillStyle = 'rgba(6, 78, 59, 0.14)';
      ctx.fillRect(0, Math.floor(h * 0.86), w, Math.ceil(h * 0.14));
    }
  }

  // Drifting ambient pixel embers / dust motes / cherry-jade wind specks
  if (!mini) {
    ctx.fillStyle = theme.ambientParticle;
    for (let i = 0; i < 24; i++) {
      const px = ((i * 157 + time * (24 + (i % 5) * 10)) % (w + 40)) - 20;
      const py =
        ((i * 93 + Math.sin(time * 1.4 + i) * 32 - time * (theme.id === 'stark_tower' ? 20 : -8)) % h +
          h) %
        h;
      const s = i % 4 === 0 ? 4 : i % 2 === 0 ? 3 : 2;
      ctx.globalAlpha = 0.28 + ((i * 17) % 10) * 0.045;
      ctx.fillRect(Math.floor(px), Math.floor(py), s, s);
    }
  }

  ctx.restore();
}

function drawPixelCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  step: number
): void {
  const rr = r * r;
  for (let dy = -r; dy <= r; dy += step) {
    const span = Math.round(Math.sqrt(Math.max(0, rr - dy * dy)) / step) * step;
    if (span > 0) {
      ctx.fillRect(Math.round(cx - span), Math.round(cy + dy), span * 2, step);
    }
  }
}

function lerpColor(hexA: string, hexB: string, t: number): string {
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const rr = Math.round(ar + (br - ar) * t);
  const rg = Math.round(ag + (bg - ag) * t);
  const rb = Math.round(ab + (bb - ab) * t);
  return `rgb(${rr},${rg},${rb})`;
}
