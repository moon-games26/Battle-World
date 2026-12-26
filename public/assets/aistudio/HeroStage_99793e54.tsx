import { useEffect, useRef } from 'react';
import { drawHeroCharacter } from '../game/characterArt';
import { getHero } from '../game/heroes';
import type { HeroId } from '../game/types';

interface HeroStageProps {
  heroId: HeroId;
  height?: number;
  scale?: number;
  className?: string;
}

interface StageMote {
  angle: number;
  radius: number;
  yOffset: number;
  speed: number;
  size: number;
  phase: number;
}

const MOTE_COUNT = 14;

function createMotes(): StageMote[] {
  const out: StageMote[] = [];
  for (let i = 0; i < MOTE_COUNT; i++) {
    out.push({
      angle: (i / MOTE_COUNT) * Math.PI * 2,
      radius: 56 + ((i * 37) % 52),
      yOffset: ((i * 23) % 90) - 48,
      speed: 0.7 + ((i * 19) % 10) * 0.1,
      size: 4 + (i % 2) * 2,
      phase: i * 1.13,
    });
  }
  return out;
}

/**
 * Live pixel-art hero pedestal centerpiece for the Lobby Hub.
 */
export function HeroStage({ heroId, height = 300, scale = 2.6, className = '' }: HeroStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ nx: 0, ny: 0 });
  const motesRef = useRef<StageMote[]>(createMotes());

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
      const bob = prefersReduced ? 0 : Math.round(Math.sin(t * 2.6) * 4);
      const heroY = Math.round(baseFootY - 30 * scale + bob);
      const heroX = Math.round(cx + ptr.nx * 8);

      // Stepped pixel circular energy glow (no harsh box edges!)
      const haloR = Math.round(Math.min(w, h) * 0.36);
      const step = 6;
      ctx.fillStyle = `${hero.palette.aura}16`;
      for (let dy = -haloR; dy <= haloR; dy += step) {
        const span = Math.round(Math.sqrt(Math.max(0, haloR * haloR - dy * dy)) / step) * step;
        ctx.fillRect(heroX - span, heroY + dy, span * 2, step);
      }
      const innerR = Math.round(haloR * 0.58);
      ctx.fillStyle = `${hero.palette.primary}18`;
      for (let dy = -innerR; dy <= innerR; dy += step) {
        const span = Math.round(Math.sqrt(Math.max(0, innerR * innerR - dy * dy)) / step) * step;
        ctx.fillRect(heroX - span, heroY + dy, span * 2, step);
      }

      // Stepped pixel arcade pedestal block
      const pw = Math.min(240, Math.round(w * 0.62));
      ctx.fillStyle = '#0c0b16';
      ctx.fillRect(cx - pw / 2 - 4, baseFootY - 6, pw + 8, 30);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cx - pw / 2, baseFootY + 4, pw, 16);
      ctx.fillStyle = '#334155';
      ctx.fillRect(cx - pw / 2, baseFootY - 2, pw, 8);
      ctx.fillStyle = hero.palette.aura;
      ctx.fillRect(cx - pw / 2 + 12, baseFootY + 12, pw - 24, 4);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(cx - pw / 2 + 8, baseFootY - 2, pw - 16, 4);

      // Pixel contact shadow
      ctx.fillStyle = 'rgba(12, 11, 22, 0.55)';
      ctx.fillRect(heroX - 36, baseFootY - 4, 72, 6);

      // Back pixel aura motes
      const motes = motesRef.current;
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        const ang = m.angle + (prefersReduced ? 0 : t * m.speed);
        if (Math.sin(ang) >= 0) continue;
        const mx = Math.round(heroX + Math.cos(ang) * m.radius);
        const my = Math.round(heroY + m.yOffset + (prefersReduced ? 0 : Math.sin(t * 2 + m.phase) * 14));
        ctx.fillStyle = i % 2 === 0 ? hero.palette.aura : hero.palette.secondary;
        ctx.fillRect(mx - m.size / 2, my - m.size / 2, m.size, m.size);
      }

      // Render crisp pixel-art hero showcase
      drawHeroCharacter(ctx, heroId, {
        x: heroX,
        y: heroY,
        facing: 1,
        aimAngle: ptr.ny * 0.25 - 0.06,
        scale,
        walkPhase: 0,
        isFlying: hero.mobility === 'free_flight',
        time: t,
        boosted: false,
      });

      // Front pixel aura motes
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        const ang = m.angle + (prefersReduced ? 0 : t * m.speed);
        if (Math.sin(ang) < 0) continue;
        const mx = Math.round(heroX + Math.cos(ang) * (m.radius * 1.06));
        const my = Math.round(heroY + m.yOffset + (prefersReduced ? 0 : Math.sin(t * 2.2 + m.phase) * 14));
        ctx.fillStyle = i % 2 === 0 ? '#ffffff' : hero.palette.aura;
        ctx.fillRect(mx - m.size / 2, my - m.size / 2, m.size, m.size);
      }
    };

    let rafId = 0;
    const start = performance.now();

    const syncAndDraw = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(160, Math.floor(rect.width));
      const h = Math.max(160, Math.floor(rect.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderFrame(w, h, (now - start) / 1000);
      if (!prefersReduced) {
        rafId = requestAnimationFrame(syncAndDraw);
      }
    };

    syncAndDraw(start);
    return () => cancelAnimationFrame(rafId);
  }, [heroId, scale]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    pointerRef.current = {
      nx: Math.max(-1, Math.min(1, nx)),
      ny: Math.max(-1, Math.min(1, ny)),
    };
  };

  const handlePointerLeave = () => {
    pointerRef.current = { nx: 0, ny: 0 };
  };

  return (
    <div
      className={`relative w-full select-none ${className}`}
      style={{ height }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <canvas ref={canvasRef} className="block w-full h-full pointer-events-none" />
    </div>
  );
}
