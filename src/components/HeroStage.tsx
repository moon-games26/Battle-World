import { useEffect, useRef } from 'react';
import { drawHeroCharacter } from '../game/characterArt';
import { COSMIC_PALETTE } from '../game/cosmicArt';
import { getHero } from '../game/heroes';
import type { HeroId } from '../game/types';

interface HeroStageProps {
  heroId: HeroId;
  height?: number;
  scale?: number;
  className?: string;
}

function drawPixelDashedRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  segments: number,
  duty: number,
  angleOffset: number,
  dotSize = 1
) {
  ctx.fillStyle = color;
  const steps = segments * 10;
  for (let i = 0; i < steps; i++) {
    const segPhase = (i % 10) / 10;
    if (segPhase > duty) continue;
    const a = (i / steps) * Math.PI * 2 + angleOffset;
    const x = Math.round(cx + Math.cos(a) * rx);
    const y = Math.round(cy + Math.sin(a) * ry);
    ctx.fillRect(x, y, dotSize, dotSize);
  }
}

function drawPixelChevron(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: 1 | -1,
  color: string
) {
  const cx = Math.round(x);
  const cy = Math.round(y);
  ctx.fillStyle = color;
  ctx.fillRect(cx, cy, 2, 2);
  ctx.fillRect(cx - dir * 2, cy - 2, 2, 2);
  ctx.fillRect(cx - dir * 2, cy + 2, 2, 2);
}

function drawSparkleCross(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  arm: number,
  rayColor: string,
  coreColor: string
) {
  const sx = Math.round(x);
  const sy = Math.round(y);
  ctx.fillStyle = rayColor;
  ctx.fillRect(sx - arm * 2, sy, arm * 4 + 2, 2);
  ctx.fillRect(sx, sy - arm * 2, 2, arm * 4 + 2);
  ctx.fillStyle = coreColor;
  ctx.fillRect(sx, sy, 2, 2);
}

export function HeroStage({ heroId, height = 270, scale = 3.2, className = '' }: HeroStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ nx: 0, ny: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const hero = getHero(heroId);

    const renderFrame = (w: number, h: number, t: number) => {
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, w, h);

      const cx = Math.round(w * 0.5);
      const baseFootY = Math.round(h * 0.8);
      const ptr = pointerRef.current;
      // Crisp 2px stepped vertical hover bob (zero blurry sub-pixel smear)
      const bob = prefersReduced ? 0 : Math.round(Math.sin(t * 2.6) * 2) * 2;
      const heroY = Math.round(baseFootY - 22 * scale + bob);
      const heroX = Math.round(cx + ptr.nx * 8);
      const ringCenterY = Math.round(baseFootY - 20 * scale);
      const outerR = Math.round(Math.min(w * 0.44, h * 0.46));
      const innerR = Math.round(outerR * 0.7);

      // Diegetic 1px dashed & dotted circular orbital telemetry rings (no blurry halo!)
      drawPixelDashedRing(
        ctx,
        cx,
        ringCenterY,
        outerR,
        outerR,
        'rgba(45, 226, 230, 0.58)',
        24,
        0.52,
        prefersReduced ? 0 : t * 0.16,
        1
      );
      drawPixelDashedRing(
        ctx,
        cx,
        ringCenterY,
        innerR,
        innerR,
        'rgba(244, 200, 66, 0.46)',
        16,
        0.38,
        prefersReduced ? 0 : -t * 0.24,
        1
      );
      // Horizontal dotted telemetry tick axis
      drawPixelDashedRing(
        ctx,
        cx,
        baseFootY + 2,
        Math.min(w * 0.44, outerR * 1.18),
        Math.max(10, Math.round(outerR * 0.16)),
        'rgba(77, 230, 197, 0.38)',
        18,
        0.5,
        prefersReduced ? 0 : t * 0.1,
        1
      );

      // Subtle cardinal crosshair ticks on outer orbital ring
      ctx.fillStyle = COSMIC_PALETTE.gold;
      ctx.fillRect(cx - outerR - 6, ringCenterY, 5, 1);
      ctx.fillRect(cx + outerR + 2, ringCenterY, 5, 1);
      ctx.fillRect(cx, ringCenterY - outerR - 6, 1, 5);
      ctx.fillStyle = COSMIC_PALETTE.cyan;
      ctx.fillRect(cx - outerR - 2, ringCenterY - 2, 1, 5);
      ctx.fillRect(cx + outerR + 2, ringCenterY - 2, 1, 5);

      // Tiny orbiting pixel motes & directional chevron markers (behind hero)
      const moteCount = 6;
      for (let i = 0; i < moteCount; i++) {
        const ang = (i / moteCount) * Math.PI * 2 + (prefersReduced ? 0.4 : t * 0.52);
        if (Math.sin(ang) >= 0) continue;
        const mx = Math.round(cx + Math.cos(ang) * outerR);
        const my = Math.round(ringCenterY + Math.sin(ang) * outerR);
        ctx.fillStyle = i % 2 === 0 ? COSMIC_PALETTE.cyan : COSMIC_PALETTE.gold;
        ctx.fillRect(mx - 2, my - 2, 3, 3);
      }

      // Sharp 2-tone cel-stepped pixel-art hover pad (ZERO blurry bloom)
      const pw = Math.min(248, Math.round(w * 0.64));
      const padLeft = cx - Math.floor(pw / 2);
      const topY = baseFootY - 4;

      // Floating shadow tick bar beneath pad (hard stepped rectangles)
      ctx.fillStyle = COSMIC_PALETTE.voidDeep;
      ctx.fillRect(padLeft + 24, topY + 28, pw - 48, 3);
      ctx.fillStyle = 'rgba(45, 226, 230, 0.25)';
      ctx.fillRect(padLeft + 44, topY + 31, pw - 88, 2);

      // Under-deck chassis bevel
      ctx.fillStyle = COSMIC_PALETTE.voidDeep;
      ctx.fillRect(padLeft + 10, topY + 12, pw - 20, 12);
      ctx.fillStyle = COSMIC_PALETTE.plumDark;
      ctx.fillRect(padLeft + 12, topY + 12, pw - 24, 9);
      ctx.fillStyle = COSMIC_PALETTE.voidHigh;
      ctx.fillRect(padLeft + 20, topY + 19, pw - 40, 3);

      // Sharp hover emitter fins (left & right stepped teeth)
      ctx.fillStyle = COSMIC_PALETTE.cyan;
      ctx.fillRect(padLeft + 18, topY + 15, 16, 2);
      ctx.fillRect(padLeft + pw - 34, topY + 15, 16, 2);
      ctx.fillStyle = COSMIC_PALETTE.mint;
      ctx.fillRect(cx - 26, topY + 15, 52, 2);

      // Main chamfered 2-tone deck slab
      // Outer 1px void silhouette
      ctx.fillStyle = COSMIC_PALETTE.voidDeep;
      ctx.fillRect(padLeft - 2, topY + 2, pw + 4, 12);
      ctx.fillRect(padLeft + 4, topY - 2, pw - 8, 6);
      // Lower hard-shaded bevel tone
      ctx.fillStyle = COSMIC_PALETTE.slateDark;
      ctx.fillRect(padLeft, topY + 5, pw, 7);
      // Upper lit deck tone (strict 2-tone flat cel shading)
      ctx.fillStyle = COSMIC_PALETTE.slateMid;
      ctx.fillRect(padLeft + 6, topY, pw - 12, 6);
      // Crisp 1px top pixel specular edge
      ctx.fillStyle = COSMIC_PALETTE.offWhite;
      ctx.fillRect(padLeft + 16, topY, pw - 32, 1);
      // Hard center gold/cyan accent strip
      ctx.fillStyle = COSMIC_PALETTE.cyan;
      ctx.fillRect(padLeft + 14, topY + 8, pw - 28, 2);
      ctx.fillStyle = COSMIC_PALETTE.gold;
      ctx.fillRect(cx - 18, topY + 8, 36, 2);

      // Hard pixel contact shadow on hover pad top (flat rectangle, no alpha gradient)
      const shadowW = Math.max(36, 56 - Math.round(bob * 1.2));
      ctx.fillStyle = COSMIC_PALETTE.voidDeep;
      ctx.fillRect(heroX - Math.floor(shadowW / 2), topY + 1, shadowW, 3);

      // Crisp hero pixel sprite (NO blurry ultGlow flame blobs)
      drawHeroCharacter(ctx, heroId, {
        x: heroX,
        y: heroY,
        facing: 1,
        scale,
        isFlying: hero.mobility === 'free_flight',
        pose: hero.mobility === 'free_flight' ? 'fly' : 'idle',
        time: t,
        ultGlow: false,
      });

      // Tiny orbiting chevron telemetry markers & pixel motes (front)
      for (let i = 0; i < moteCount; i++) {
        const ang = (i / moteCount) * Math.PI * 2 + (prefersReduced ? 0.4 : t * 0.52);
        if (Math.sin(ang) < 0) continue;
        const mx = Math.round(cx + Math.cos(ang) * outerR);
        const my = Math.round(ringCenterY + Math.sin(ang) * outerR);
        if (i % 3 === 0) {
          drawPixelChevron(ctx, mx, my, Math.cos(ang) >= 0 ? -1 : 1, COSMIC_PALETTE.gold);
        } else {
          ctx.fillStyle = i % 2 === 0 ? COSMIC_PALETTE.offWhite : COSMIC_PALETTE.mint;
          ctx.fillRect(mx - 1, my - 1, 3, 3);
        }
      }

      // Subtle crisp 1px 4-point cross sparkles floating near hero
      const sparkles = [
        { ox: -outerR * 0.72, oy: -outerR * 0.48, arm: 2, col: COSMIC_PALETTE.mint },
        { ox: outerR * 0.76, oy: -outerR * 0.36, arm: 1, col: COSMIC_PALETTE.gold },
        { ox: -outerR * 0.54, oy: outerR * 0.44, arm: 1, col: COSMIC_PALETTE.coral },
        { ox: outerR * 0.62, oy: outerR * 0.34, arm: 2, col: COSMIC_PALETTE.cyan },
      ];
      sparkles.forEach((sp, i) => {
        const pulse = Math.sin(t * 2.2 + i * 1.6);
        if (!prefersReduced && pulse < -0.35) return;
        drawSparkleCross(
          ctx,
          cx + sp.ox,
          ringCenterY + sp.oy,
          !prefersReduced && pulse > 0.45 ? sp.arm : 1,
          sp.col,
          COSMIC_PALETTE.offWhite
        );
      });
    };

    let rafId = 0;
    const start = performance.now();
    const syncAndDraw = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(160, Math.floor(rect.width));
      const h = Math.max(160, Math.floor(rect.height));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      renderFrame(w, h, (now - start) / 1000);
      if (!prefersReduced) rafId = requestAnimationFrame(syncAndDraw);
    };

    syncAndDraw(start);
    return () => cancelAnimationFrame(rafId);
  }, [heroId, scale]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pointerRef.current = {
      nx: Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1)),
      ny: Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1)),
    };
  };

  return (
    <div
      className={`relative w-full select-none ${className}`}
      style={{ height }}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => {
        pointerRef.current = { nx: 0, ny: 0 };
      }}
    >
      <canvas ref={canvasRef} className="block w-full h-full pointer-events-none pixel-crisp" />
    </div>
  );
}
