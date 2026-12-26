import { useEffect, useRef } from 'react';
import { getMapTheme } from '../game/arena';
import type { MapThemeId } from '../game/types';
import { drawParallaxBackdrop } from '../game/worldArt';

interface BiomeArtCanvasProps {
  themeId: MapThemeId;
  mini?: boolean;
  animated?: boolean;
  className?: string;
}

export function BiomeArtCanvas({
  themeId,
  mini = false,
  animated = false,
  className = '',
}: BiomeArtCanvasProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const theme = getMapTheme(themeId);
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const shouldAnimate = animated && !prefersReduced;

    const draw = (t: number) => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(100, Math.floor(rect.width));
      const h = Math.max(60, Math.floor(rect.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const camX = shouldAnimate ? 1100 + Math.sin(t * 0.2) * 260 : 1100;
      const camY = shouldAnimate ? 560 + Math.cos(t * 0.16) * 40 : 560;
      drawParallaxBackdrop(ctx, w, h, theme, t, camX, camY, { mini });
    };

    let rafId = 0;
    const start = performance.now();
    const loop = (now: number) => {
      draw((now - start) / 1000);
      if (shouldAnimate) rafId = requestAnimationFrame(loop);
    };
    loop(start);

    const onResize = () => {
      if (!shouldAnimate) draw(0);
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, [themeId, mini, animated]);

  return (
    <canvas
      ref={ref}
      className={`block pointer-events-none select-none ${className}`}
      aria-hidden="true"
    />
  );
}
