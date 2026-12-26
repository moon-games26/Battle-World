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
  className = 'w-9 h-9 bg-[#0b1120]/94 hover:bg-[#1e293b] border-[3px] border-[#0c0b16] comic-shadow-sm',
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
      className={`${className} flex items-center justify-center text-white rounded-lg cursor-pointer shrink-0 transition-transform active:scale-95`}
    >
      {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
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
    <div className="fixed inset-0 z-50 bg-[#0b0f19] flex flex-col items-center justify-center p-6 text-center gap-5">
      <div className="w-20 h-20 rounded-2xl bg-[#1e293b] border-[4px] border-[#facc15] comic-shadow flex items-center justify-center animate-pulse">
        <RotateCw className="w-10 h-10 text-[#facc15]" />
      </div>
      <div className="space-y-2 max-w-xs">
        <h2 className="font-display font-bold uppercase text-3xl text-[#facc15] comic-text-stroke-sm leading-none">
          Rotate to Landscape
        </h2>
        <p className="text-sm text-slate-200 leading-relaxed">
          <strong>Battle-World</strong> plays best fullscreen in landscape mode with dual touch joysticks.
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          void enter();
        }}
        className="w-full max-w-xs py-3.5 bg-[#facc15] hover:bg-[#fde047] text-[#0c0b16] font-display font-bold uppercase text-lg border-[4px] border-[#0c0b16] comic-shadow rounded-xl flex items-center justify-center gap-2 cursor-pointer"
      >
        <Maximize2 className="w-5 h-5" />
        Fullscreen Landscape
      </button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="text-xs font-bold uppercase tracking-wider text-slate-400 hover:text-white cursor-pointer"
      >
        Continue in Portrait
      </button>
    </div>
  );
}
