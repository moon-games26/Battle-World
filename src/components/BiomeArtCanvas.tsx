import { useEffect, useRef } from 'react';
import { drawCosmicBackdrop } from '../game/cosmicArt';
import { drawArenaScenePreview } from '../game/worldArt';
import type { MapThemeId } from '../game/types';

interface BiomeArtCanvasProps {
  themeId: MapThemeId;
  mini?: boolean;
  animated?: boolean;
  /** When true, renders the actual playable arena layout (platforms, bridges, rifts, wind, lanterns, props) 1:1 over the Bayer 4x4 backdrop. */
  showLayout?: boolean;
  className?: string;
}

export function BiomeArtCanvas({
  themeId,
  mini = false,
  animated = false,
  showLayout = false,
  className = '',
}: BiomeArtCanvasProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const shouldAnimate = animated && !prefersReduced;

    const draw = (t: number) => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(80, Math.floor(rect.width));
      const h = Math.max(48, Math.floor(rect.height));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      if (showLayout) {
        drawArenaScenePreview(ctx, w, h, themeId, t, { mini });
      } else {
        drawCosmicBackdrop(ctx, w, h, themeId, t, { mini });
      }
    };

    let rafId = 0;
    const start = performance.now();
    let lastDraw = 0;
    const loop = (now: number) => {
      // Subtle low-fi ~10fps twinkle cadence so stars feel authentic & CPU stays light
      if (now - lastDraw >= 100 || lastDraw === 0) {
        lastDraw = now;
        draw((now - start) / 1000);
      }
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
  }, [themeId, mini, animated, showLayout]);

  return (
    <canvas
      ref={ref}
      className={`block pointer-events-none select-none pixel-crisp ${className}`}
      aria-hidden="true"
    />
  );
}
