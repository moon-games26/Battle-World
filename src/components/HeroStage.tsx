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
      const bob = prefersReduced ? 0 : Math.round(Math.sin(t * 2.8) * 5);
      const heroY = Math.round(baseFootY - 22 * scale + bob);
      const heroX = Math.round(cx + ptr.nx * 10);

      // Angled hero-tinted overhead spotlight cone
      ctx.save();
      ctx.fillStyle = `${hero.palette.aura}14`;
      ctx.beginPath();
      ctx.moveTo(cx - 42, 0);
      ctx.lineTo(cx + 42, 0);
      ctx.lineTo(cx + 128, baseFootY + 8);
      ctx.lineTo(cx - 128, baseFootY + 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Stepped pixel concentric aura halo
      const haloR = Math.round(Math.min(w, h) * 0.37);
      const step = 6;
      ctx.fillStyle = `${hero.palette.aura}16`;
      for (let dy = -haloR; dy <= haloR; dy += step) {
        const span = Math.round(Math.sqrt(Math.max(0, haloR * haloR - dy * dy)) / step) * step;
        ctx.fillRect(heroX - span, heroY + dy, span * 2, step);
      }

      // Rotating crisp showcase ring behind fighter
      ctx.save();
      ctx.translate(heroX, heroY);
      ctx.rotate(prefersReduced ? 0 : t * 0.35);
      ctx.strokeStyle = `${hero.palette.aura}55`;
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(w, h) * 0.31, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Double-tier beveled showcase pedestal
      const pw = Math.min(256, Math.round(w * 0.66));
      // Ground ambient glow under pedestal
      ctx.fillStyle = `${hero.palette.aura}26`;
      ctx.fillRect(cx - pw * 0.56, baseFootY + 12, pw * 1.12, 10);
      // Lower wide base
      ctx.fillStyle = '#0c0b16';
      ctx.fillRect(cx - pw / 2 - 12, baseFootY + 6, pw + 24, 22);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(cx - pw / 2 - 8, baseFootY + 10, pw + 16, 14);
      // Main pedestal slab
      ctx.fillStyle = '#0c0b16';
      ctx.fillRect(cx - pw / 2 - 4, baseFootY - 6, pw + 8, 22);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cx - pw / 2, baseFootY + 2, pw, 12);
      ctx.fillStyle = '#334155';
      ctx.fillRect(cx - pw / 2, baseFootY - 2, pw, 7);
      // Specular top crest line
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(cx - pw / 2 + 10, baseFootY - 2, pw - 20, 3);
      // Hero-colored glowing rim strip
      ctx.fillStyle = hero.palette.aura;
      ctx.fillRect(cx - pw / 2 + 14, baseFootY + 9, pw - 28, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - pw / 4, baseFootY + 9, pw / 2, 2);

      // Contact shadow
      ctx.fillStyle = 'rgba(12, 11, 22, 0.58)';
      ctx.beginPath();
      ctx.ellipse(heroX, baseFootY - 1, 36 + bob * 0.5, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Orbiting aura motes (behind)
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2 + (prefersReduced ? 0 : t * 0.9);
        if (Math.sin(ang) >= 0) continue;
        const mx = Math.round(heroX + Math.cos(ang) * (76 + (i % 3) * 18));
        const my = Math.round(heroY + ((i * 29) % 86) - 44);
        ctx.fillStyle = i % 2 === 0 ? hero.palette.aura : hero.palette.secondary;
        ctx.fillRect(mx - 3, my - 3, 6, 6);
      }

      drawHeroCharacter(ctx, heroId, {
        x: heroX,
        y: heroY,
        facing: 1,
        scale,
        isFlying: hero.mobility === 'free_flight',
        pose: hero.mobility === 'free_flight' ? 'fly' : 'idle',
        time: t,
        ultGlow: true,
      });

      // Orbiting aura motes & rising energy sparks (front)
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2 + (prefersReduced ? 0 : t * 0.9);
        if (Math.sin(ang) < 0) continue;
        const mx = Math.round(heroX + Math.cos(ang) * (82 + (i % 3) * 18));
        const my = Math.round(heroY + ((i * 29) % 86) - 44);
        ctx.fillStyle = i % 2 === 0 ? '#ffffff' : hero.palette.aura;
        ctx.fillRect(mx - 2, my - 2, 5, 5);
      }

      if (!prefersReduced) {
        for (let i = 0; i < 6; i++) {
          const prog = ((t * 0.55 + i * 0.17) % 1);
          const sx = cx + Math.sin(i * 2.1 + t) * (pw * 0.34);
          const sy = baseFootY - 6 - prog * (h * 0.52);
          ctx.globalAlpha = (1 - prog) * 0.85;
          ctx.fillStyle = i % 2 === 0 ? hero.palette.aura : '#ffffff';
          ctx.fillRect(Math.round(sx), Math.round(sy), 3, 6);
        }
        ctx.globalAlpha = 1;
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
      <canvas ref={canvasRef} className="block w-full h-full pointer-events-none" />
    </div>
  );
}
