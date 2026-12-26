import { useEffect, useRef } from 'react';
import { drawHeroCharacter } from '../game/characterArt';
import type { HeroId } from '../game/types';

interface HeroPortraitProps {
  heroId: HeroId;
  size?: number;
  locked?: boolean;
}

export function HeroPortrait({ heroId, size = 64, locked = false }: HeroPortraitProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, size, size);

    if (locked) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.filter = 'grayscale(1) brightness(0.65)';
    }

    drawHeroCharacter(ctx, heroId, {
      x: size / 2,
      y: size * 0.56,
      facing: 1,
      scale: size / 56,
      portrait: true,
      time: 0,
    });

    if (locked) {
      ctx.restore();
    }
  }, [heroId, size, locked]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size }}
      className="block shrink-0 pointer-events-none"
      aria-hidden="true"
    />
  );
}
