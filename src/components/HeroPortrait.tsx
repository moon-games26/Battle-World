import { useEffect, useRef } from 'react';
import { drawHeroCharacter } from '../game/characterArt';
import type { HeroId } from '../game/types';

interface HeroPortraitProps {
  heroId: HeroId;
  size?: number;
  animated?: boolean;
}

export function HeroPortrait({ heroId, size = 64, animated = false }: HeroPortraitProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    let rafId = 0;
    const start = performance.now();

    const draw = (now: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, size, size);
      drawHeroCharacter(ctx, heroId, {
        x: size / 2,
        y: size * 0.62,
        facing: 1,
        scale: size / 38,
        portrait: true,
        time: animated ? (now - start) / 1000 : 0,
      });
      if (animated) rafId = requestAnimationFrame(draw);
    };

    draw(start);
    return () => cancelAnimationFrame(rafId);
  }, [heroId, size, animated]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size }}
      className="block shrink-0 pointer-events-none"
      aria-hidden="true"
    />
  );
}
