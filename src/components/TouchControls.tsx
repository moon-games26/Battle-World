import { useRef } from 'react';
import { Crosshair, Flame, Move, Sparkles, Wind } from 'lucide-react';
import type { TouchControlState } from '../game/input';

interface TouchControlsProps {
  ultReady: boolean;
  ultCharge: number;
  sigReady: boolean;
  sigCd: number;
  dashReady: boolean;
  dashCd: number;
  onUpdate: (partial: Partial<TouchControlState>) => void;
  onAction: (action: 'sig' | 'ult' | 'dash') => void;
}

function pulseHaptic(ms = 10): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported vibrate errors
    }
  }
}

/**
 * Dynamic floating movement/flight joystick:
 * - Touch anywhere on the left half of the screen and the joystick base snaps right under your thumb!
 * - Smooth pointer-capture multi-touch isolation lets you move + aim + cast abilities simultaneously.
 * - Rests subtly in the bottom-left corner when idle so players immediately see where to place their thumb.
 */
function DynamicMoveJoystick({
  accent,
  onChange,
}: {
  accent: string;
  onChange: (nx: number, ny: number, active: boolean) => void;
}) {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const floatRef = useRef<HTMLDivElement | null>(null);
  const baseRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const maxDistRef = useRef(40);

  const setKnob = (kx: number, ky: number, active: boolean) => {
    const knob = knobRef.current;
    if (knob) {
      knob.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;
    }
    const base = baseRef.current;
    if (base) {
      base.style.borderColor = active ? accent : 'rgba(255,255,255,0.22)';
      base.style.backgroundColor = active ? 'rgba(11,17,32,0.82)' : 'rgba(11,17,32,0.42)';
      base.style.opacity = active ? '1' : '0.68';
    }
  };

  const snapBaseTo = (localX: number, localY: number) => {
    const floatEl = floatRef.current;
    if (!floatEl) return;
    floatEl.style.left = `${localX.toFixed(1)}px`;
    floatEl.style.top = `${localY.toFixed(1)}px`;
    floatEl.style.bottom = 'auto';
    floatEl.style.transform = 'translate(-50%, -50%)';
  };

  const resetToIdle = () => {
    pointerIdRef.current = null;
    const floatEl = floatRef.current;
    if (floatEl) {
      floatEl.style.left = '';
      floatEl.style.top = '';
      floatEl.style.bottom = '';
      floatEl.style.transform = '';
    }
    setKnob(0, 0, false);
    onChange(0, 0, false);
  };

  const updateVector = (clientX: number, clientY: number) => {
    const dx = clientX - originRef.current.x;
    const dy = clientY - originRef.current.y;
    const maxDist = maxDistRef.current;
    const d = Math.hypot(dx, dy);
    const clamped = Math.min(maxDist, d);
    const ang = Math.atan2(dy, dx);
    const kx = d > 1 ? Math.cos(ang) * clamped : 0;
    const ky = d > 1 ? Math.sin(ang) * clamped : 0;
    setKnob(kx, ky, true);
    onChange(kx / maxDist, ky / maxDist, true);
  };

  return (
    <div
      ref={zoneRef}
      role="application"
      aria-label="Dynamic Move / Fly Joystick"
      data-testid="dynamic-move-zone"
      className="fixed left-0 top-14 bottom-0 w-[48%] z-20 touch-none select-none pointer-events-auto"
      onPointerDown={(e) => {
        if (pointerIdRef.current !== null) return;
        e.preventDefault();
        const zone = zoneRef.current;
        if (!zone) return;
        const rect = zone.getBoundingClientRect();
        const baseSize = baseRef.current?.offsetWidth || 104;
        const half = baseSize / 2;
        maxDistRef.current = Math.max(28, baseSize * 0.36);

        const clampedLocalX = Math.max(half + 10, Math.min(rect.width - half - 8, e.clientX - rect.left));
        const clampedLocalY = Math.max(half + 10, Math.min(rect.height - half - 10, e.clientY - rect.top));

        originRef.current = {
          x: rect.left + clampedLocalX,
          y: rect.top + clampedLocalY,
        };

        try {
          zone.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic pointer events
        }
        pointerIdRef.current = e.pointerId;
        snapBaseTo(clampedLocalX, clampedLocalY);
        setKnob(0, 0, true);
        updateVector(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        updateVector(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current === e.pointerId) resetToIdle();
      }}
      onPointerCancel={(e) => {
        if (pointerIdRef.current === e.pointerId) resetToIdle();
      }}
      onLostPointerCapture={resetToIdle}
    >
      <div
        ref={floatRef}
        className="absolute left-5 bottom-5 sm:left-7 sm:bottom-7 flex flex-col items-center gap-1 pointer-events-none"
      >
        <div
          ref={baseRef}
          className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-[#0b1120]/42 border-[3px] border-white/22 flex items-center justify-center opacity-68 transition-opacity"
        >
          <div
            className="absolute inset-3 rounded-full border border-white/15 pointer-events-none"
            aria-hidden="true"
          />
          <div
            ref={knobRef}
            className="w-10 h-10 sm:w-12 sm:h-12 rounded-full border-[3px] border-[#0c0b16] flex items-center justify-center will-change-transform pointer-events-none"
            style={{ backgroundColor: accent }}
          >
            <Move className="w-4 h-4 text-[#0c0b16]" />
          </div>
        </div>
        <span className="text-[9px] font-bold uppercase tracking-wider text-white/75 comic-text-stroke-sm">
          Move / Fly
        </span>
      </div>
    </div>
  );
}

function VirtualJoystick({
  label,
  accent,
  icon,
  onChange,
}: {
  label: string;
  accent: string;
  icon: 'move' | 'aim';
  onChange: (nx: number, ny: number, active: boolean) => void;
}) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);

  const setVisual = (x: number, y: number, active: boolean) => {
    const knob = knobRef.current;
    if (knob) {
      knob.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      knob.style.opacity = active ? '1' : '0.9';
    }
    const base = baseRef.current;
    if (base) {
      base.style.borderColor = active ? accent : '#0c0b16';
      base.style.backgroundColor = active ? 'rgba(11,17,32,0.82)' : 'rgba(11,17,32,0.58)';
    }
  };

  const updateFromEvent = (clientX: number, clientY: number) => {
    const rect = baseRef.current?.getBoundingClientRect();
    if (!rect) return;
    const maxDist = Math.max(26, rect.width * 0.34);
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const d = Math.hypot(dx, dy);
    const clamped = Math.min(maxDist, d);
    const ang = Math.atan2(dy, dx);
    const kx = d > 1 ? Math.cos(ang) * clamped : 0;
    const ky = d > 1 ? Math.sin(ang) * clamped : 0;
    setVisual(kx, ky, true);
    onChange(kx / maxDist, ky / maxDist, true);
  };

  const reset = () => {
    pointerIdRef.current = null;
    setVisual(0, 0, false);
    onChange(0, 0, false);
  };

  return (
    <div className="flex flex-col items-center gap-1 select-none pointer-events-none">
      <div
        ref={baseRef}
        role="application"
        aria-label={label}
        className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-[#0b1120]/58 border-[3px] border-[#0c0b16] flex items-center justify-center touch-none select-none pointer-events-auto transition-colors"
        onPointerDown={(e) => {
          e.preventDefault();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore synthetic pointer events
          }
          pointerIdRef.current = e.pointerId;
          updateFromEvent(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.preventDefault();
          updateFromEvent(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current === e.pointerId) reset();
        }}
        onPointerCancel={reset}
        onLostPointerCapture={reset}
      >
        <div
          className="absolute inset-3 rounded-full border border-white/15 pointer-events-none"
          aria-hidden="true"
        />
        <div
          ref={knobRef}
          className="w-10 h-10 sm:w-12 sm:h-12 rounded-full border-[3px] border-[#0c0b16] flex items-center justify-center will-change-transform opacity-90 pointer-events-none"
          style={{ backgroundColor: accent }}
        >
          {icon === 'move' ? (
            <Move className="w-4 h-4 text-[#0c0b16]" />
          ) : (
            <Crosshair className="w-4 h-4 text-[#0c0b16]" />
          )}
        </div>
      </div>
      <span className="text-[9px] font-bold uppercase tracking-wider text-white/85 comic-text-stroke-sm">
        {label}
      </span>
    </div>
  );
}

export function TouchControls({
  ultReady,
  ultCharge,
  sigReady,
  sigCd,
  dashReady,
  dashCd,
  onUpdate,
  onAction,
}: TouchControlsProps) {
  return (
    <>
      {/* Left Half: Dynamic Floating Move & Fly Joystick */}
      <DynamicMoveJoystick
        accent="#facc15"
        onChange={(nx, ny) => onUpdate({ moveX: nx, moveY: ny })}
      />

      {/* Right Thumb: Compact Arc Ability Cluster + Aim & Fire Joystick */}
      <div className="fixed right-0 bottom-0 z-30 safe-area-touch flex items-end justify-end pointer-events-none">
        <div className="flex flex-col sm:flex-row items-end gap-2 sm:gap-3 pb-2">
          <div className="flex items-end gap-1.5 sm:gap-2 pointer-events-auto">
            <button
              type="button"
              aria-label="Dash"
              onPointerDown={(e) => {
                e.preventDefault();
                if (dashReady) pulseHaptic(8);
                onAction('dash');
              }}
              className={`w-12 h-12 sm:w-13 sm:h-13 rounded-xl border-[3px] border-[#0c0b16] comic-shadow-sm flex flex-col items-center justify-center active:scale-95 transition-transform ${
                dashReady ? 'bg-slate-200 text-[#0c0b16]' : 'bg-[#0b1120]/82 text-slate-400'
              }`}
            >
              <Wind className="w-4 h-4" />
              <span className="text-[8px] font-extrabold leading-none mt-0.5">
                {dashReady ? 'DASH' : `${dashCd.toFixed(1)}`}
              </span>
            </button>

            <button
              type="button"
              aria-label="Signature ability"
              onPointerDown={(e) => {
                e.preventDefault();
                if (sigReady) pulseHaptic(12);
                onUpdate({ sigHeld: true });
                onAction('sig');
              }}
              onPointerUp={() => onUpdate({ sigHeld: false })}
              onPointerCancel={() => onUpdate({ sigHeld: false })}
              onLostPointerCapture={() => onUpdate({ sigHeld: false })}
              className={`w-13 h-13 sm:w-14 sm:h-14 rounded-xl border-[3px] border-[#0c0b16] comic-shadow-sm flex flex-col items-center justify-center active:scale-95 transition-transform ${
                sigReady ? 'bg-sky-400 text-[#0c0b16]' : 'bg-[#0b1120]/82 text-slate-400'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span className="text-[8px] font-extrabold leading-none mt-0.5">
                {sigReady ? 'SKILL' : `${sigCd.toFixed(1)}`}
              </span>
            </button>

            <button
              type="button"
              aria-label="Ultimate ability"
              onPointerDown={(e) => {
                e.preventDefault();
                if (ultReady) pulseHaptic(24);
                onAction('ult');
              }}
              className={`w-14 h-14 sm:w-15 sm:h-15 rounded-xl border-[3px] border-[#0c0b16] comic-shadow-sm flex flex-col items-center justify-center active:scale-95 transition-transform ${
                ultReady
                  ? 'bg-[#facc15] text-[#0c0b16] animate-pulse'
                  : 'bg-[#0b1120]/82 text-amber-300'
              }`}
            >
              <Flame className="w-5 h-5" />
              <span className="text-[9px] font-extrabold leading-none mt-0.5">
                {ultReady ? 'ULT!' : `${ultCharge}%`}
              </span>
            </button>
          </div>

          <VirtualJoystick
            label="Aim & Fire"
            accent="#ef4444"
            icon="aim"
            onChange={(nx, ny, active) => {
              onUpdate({
                aimX: nx,
                aimY: ny,
                aimActive: active && Math.hypot(nx, ny) > 0.14,
                fireHeld: active && Math.hypot(nx, ny) > 0.22,
              });
            }}
          />
        </div>
      </div>
    </>
  );
}
