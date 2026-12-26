import { useEffect, useRef } from 'react';
import { getMapTheme } from '../game/arena';
import type { MapThemeId } from '../game/types';
import { drawHandInkedBiomeBackdrop } from '../game/worldArt';

interface BiomeArtCanvasProps {
  themeId: MapThemeId;
  mini?: boolean;
  animated?: boolean;
  className?: string;
}

/**
 * Renders the exact hand-inked comic/anime biome backdrop used in-game so the
 * Lobby screen, Arena gallery cards, and live matches share one unified art style
 * with zero mismatched external illustrations.
 */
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

    const draw = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(120, Math.floor(rect.width));
      const h = Math.max(60, Math.floor(rect.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const t = now / 1000;
      const panX = shouldAnimate ? 1700 + Math.sin(t * 0.14) * 260 : 1700;
      const panY = shouldAnimate ? 920 + Math.cos(t * 0.11) * 50 : 920;
      drawHandInkedBiomeBackdrop(ctx, w, h, theme, shouldAnimate ? t : 1.8, panX, panY, {
        mini,
        cover: true,
      });
    };

    let rafId = 0;
    const start = performance.now();
    const loop = (now: number) => {
      draw(now - start);
      if (shouldAnimate) {
        rafId = requestAnimationFrame(loop);
      }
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
