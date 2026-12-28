import { useCallback, useEffect, useState } from 'react';
import { Maximize2, Minimize2, RotateCw } from 'lucide-react';

interface FullscreenDoc extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void>;
}

interface FullscreenEl extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void>;
}

interface OrientationLockable {
  lock?: (orientation: string) => Promise<void>;
  unlock?: () => void;
}

export function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  return (coarse || hasTouch) && Math.min(window.innerWidth, window.innerHeight) <= 900;
}

export async function requestFullscreenLandscape(): Promise<void> {
  if (typeof document === 'undefined') return;
  const doc = document as FullscreenDoc;
  const root = document.documentElement as FullscreenEl;

  try {
    if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
      if (root.requestFullscreen) {
        await root.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
      } else if (root.webkitRequestFullscreen) {
        await root.webkitRequestFullscreen();
      }
    }
  } catch {
    // Fullscreen can be blocked outside a direct user gesture or on iOS Safari
  }

  try {
    const orientation = (window.screen?.orientation as unknown as OrientationLockable | undefined);
    if (orientation?.lock) {
      await orientation.lock('landscape');
    }
  } catch {
    // Orientation lock is unsupported in iOS Safari / desktop browsers
  }
}

export async function exitFullscreenMode(): Promise<void> {
  if (typeof document === 'undefined') return;
  const doc = document as FullscreenDoc;
  try {
    if (doc.fullscreenElement && document.exitFullscreen) {
      await document.exitFullscreen();
    } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // Ignore exit errors
  }
}

export function useFullscreenLandscape() {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);

  useEffect(() => {
    const check = () => {
      const doc = document as FullscreenDoc;
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
      const mobile = isMobileViewport();
      const portrait = window.innerHeight > window.innerWidth;
      setIsPortraitMobile(mobile && portrait);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    document.addEventListener('fullscreenchange', check);
    document.addEventListener('webkitfullscreenchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
      document.removeEventListener('fullscreenchange', check);
      document.removeEventListener('webkitfullscreenchange', check);
    };
  }, []);

  const enter = useCallback(async () => {
    await requestFullscreenLandscape();
  }, []);

  const toggle = useCallback(async () => {
    const doc = document as FullscreenDoc;
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      await exitFullscreenMode();
    } else {
      await requestFullscreenLandscape();
    }
  }, []);

  return { isFullscreen, isPortraitMobile, enter, toggle };
}

export function FullscreenButton({
  className = 'w-8 h-8 bg-[#0e0817] hover:bg-[#1b334f] border border-[#3c3a54] hover:border-[#2de2e6]',
}: {
  className?: string;
}) {
  const { isFullscreen, toggle } = useFullscreenLandscape();
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen landscape'}
      title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen Landscape'}
      onClick={(e) => {
        e.currentTarget.blur();
        void toggle();
      }}
      className={`${className} flex items-center justify-center text-[#eef2f6] rounded-none cursor-pointer shrink-0 active:translate-y-px`}
    >
      {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
    </button>
  );
}

/**
 * Prompts mobile players holding their phone vertically to rotate to landscape
 * and offers a one-tap Fullscreen + Landscape Lock trigger.
 */
export function MobileOrientationGate() {
  const { isPortraitMobile, enter } = useFullscreenLandscape();
  const [dismissed, setDismissed] = useState(false);

  if (!isPortraitMobile || dismissed) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#0e0817] flex flex-col items-center justify-center p-6 text-center gap-5">
      <div className="w-20 h-20 bg-[#140c21] border border-[#f4c842] flex items-center justify-center">
        <RotateCw className="w-9 h-9 text-[#f4c842]" />
      </div>
      <div className="space-y-2 max-w-xs">
        <h2 className="font-display font-bold uppercase text-2xl text-[#f4c842] pixel-hud-stroke leading-tight">
          Rotate to Landscape
        </h2>
        <p className="font-pixel-body text-sm text-[#eef2f6] leading-relaxed">
          <strong>Battle-World</strong> plays best fullscreen in landscape mode with dual touch joysticks.
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          void enter();
        }}
        className="w-full max-w-xs py-3 arcade-cta font-display font-bold uppercase text-base flex items-center justify-center gap-2 cursor-pointer"
      >
        <Maximize2 className="w-4 h-4" />
        Fullscreen Landscape
      </button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="text-xs font-bold uppercase tracking-wider text-[#8b88a8] hover:text-[#eef2f6] cursor-pointer"
      >
        Continue in Portrait
      </button>
    </div>
  );
}
