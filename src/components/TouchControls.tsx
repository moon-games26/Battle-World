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
          e.currentTarget.setPointerCapture(e.pointerId);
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
        {/* Subtle inner guide ring */}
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
    <div className="fixed inset-x-0 bottom-0 z-20 safe-area-touch flex items-end justify-between pointer-events-none">
      {/* Left Thumb: Move & Fly Joystick */}
      <div className="pb-2">
        <VirtualJoystick
          label="Move / Fly"
          accent="#facc15"
          icon="move"
          onChange={(nx, ny) => onUpdate({ moveX: nx, moveY: ny })}
        />
      </div>

      {/* Right Thumb: Compact Arc Ability Cluster + Aim & Fire Joystick */}
      <div className="flex flex-col sm:flex-row items-end gap-2 sm:gap-3 pb-2">
        {/* On portrait phones buttons stack tightly ABOVE aim stick so thumbs never collide */}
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
  );
}
