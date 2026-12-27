import { useEffect, useRef, useState } from 'react';
import {
  Flame,
  Gamepad2,
  HeadphoneOff,
  Headphones,
  Mic,
  MicOff,
  Pause,
  Sparkles,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { getMapTheme, getPlatformBottomY, getPlatformSurfaceY } from '../game/arena';
import { getHero } from '../game/heroes';
import type { HudFighterSnap, HudSnapshot, Platform } from '../game/types';
import { FullscreenButton } from './MobileOrientationGate';

interface HudOverlayProps {
  hud: HudSnapshot;
  muted: boolean;
  showTouch: boolean;
  onlineRoomCode?: string;
  onlineConnLabel?: string;
  micOn?: boolean;
  speakerOn?: boolean;
  onToggleMic?: () => void;
  onToggleSpeaker?: () => void;
  onToggleTouch: () => void;
  onToggleMute: () => void;
  onPause: () => void;
}

interface ToastItem {
  id: number;
  label: string;
  sub?: string;
  color: string;
}

function buildMinimapPolygonPoints(
  pl: HudSnapshot['minimap']['platforms'][number],
  sx: number,
  sy: number
): string {
  const synth: Platform = {
    id: 'mini',
    x: pl.x,
    y: pl.y,
    w: pl.w,
    h: pl.h,
    kind: pl.kind ?? 'solid',
    slope: pl.slope,
    peakHeight: pl.peakHeight,
    jaggedBottom: pl.jaggedBottom,
  };
  const steps = pl.peakHeight || pl.jaggedBottom ? 8 : 2;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const wx = pl.x + (pl.w * i) / steps;
    const wy = getPlatformSurfaceY(synth, wx, 0);
    pts.push(`${(wx * sx).toFixed(1)},${(wy * sy).toFixed(1)}`);
  }
  for (let i = steps; i >= 0; i--) {
    const wx = pl.x + (pl.w * i) / steps;
    const wy = Math.max(
      getPlatformSurfaceY(synth, wx, 0) + 1.8 / sy,
      getPlatformBottomY(synth, wx, 0)
    );
    pts.push(`${(wx * sx).toFixed(1)},${(wy * sy).toFixed(1)}`);
  }
  return pts.join(' ');
}

function FighterVitals({
  fighter,
  slotLabel,
  compact = false,
  hurtFlash = 0,
  username,
  rankLabel,
}: {
  fighter: HudFighterSnap;
  slotLabel?: string;
  compact?: boolean;
  hurtFlash?: number;
  username?: string;
  rankLabel?: string;
}) {
  const hero = getHero(fighter.heroId);
  const sigReady = fighter.signatureCd <= 0 && fighter.empTimer <= 0;
  const ultReady = fighter.ultCharge >= 100 && fighter.empTimer <= 0;
  const dashReady = fighter.dashCd <= 0 && fighter.empTimer <= 0;
  const lowHp = fighter.hp < fighter.maxHp * 0.32;
  const isHurt = hurtFlash > 0.15;

  return (
    <div className={`flex ${compact ? 'flex-col gap-1.5' : 'flex-col sm:flex-row sm:items-end gap-2.5'}`}>
      {/* HP / Fuel / Ult Plate */}
      <div
        className={`relative ${compact ? 'w-52 p-2' : 'w-60 sm:w-68 p-2.5 sm:p-3'} bg-[#0b1120]/94 border-[3px] comic-shadow-sm rounded-lg overflow-hidden transition-colors duration-100`}
        style={{
          borderColor: isHurt ? '#ef4444' : lowHp ? '#dc2626' : '#0c0b16',
        }}
      >
        <div
          className="absolute top-0 left-0 right-0 h-1.5"
          style={{ backgroundColor: hero.palette.primary }}
          aria-hidden="true"
        />
        <div className="space-y-1.5 pt-0.5">
          <div className="flex items-baseline justify-between leading-none gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className={`font-display font-bold uppercase text-white truncate ${compact ? 'text-sm' : 'text-lg'}`}>
                {slotLabel ? `${slotLabel} · ` : ''}
                {hero.name}
              </span>
              {lowHp && !compact && (
                <span className="text-[9px] font-bold uppercase text-rose-400 animate-pulse shrink-0">
                  LOW
                </span>
              )}
            </div>
            <span className="font-mono-num text-[11px] sm:text-xs font-bold text-white shrink-0">
              {fighter.hp}
              {fighter.shieldHp > 0 && <span className="text-sky-300">+{fighter.shieldHp}</span>}
              <span className="text-slate-400">/{fighter.maxHp}</span>
            </span>
          </div>
          {!compact && (username || rankLabel) && (
            <div className="flex items-center justify-between gap-2 text-[9px] font-bold leading-none -mt-0.5">
              <span className="text-slate-300 truncate">{username || ''}</span>
              {rankLabel && (
                <span className="text-[#facc15] uppercase tracking-wider shrink-0">
                  {rankLabel}
                </span>
              )}
            </div>
          )}

          {/* HP bar with trailing ghost damage bar & crisp segment ticks */}
          <div className="relative h-3.5 bg-[#020617] border-2 border-[#0c0b16] overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-amber-200 transition-all duration-150"
              style={{ width: `${Math.min(100, (fighter.displayHp / fighter.maxHp) * 100)}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 transition-all duration-75"
              style={{
                width: `${Math.min(100, (fighter.hp / fighter.maxHp) * 100)}%`,
                backgroundColor: lowHp ? '#ef4444' : '#22c55e',
              }}
            />
            {fighter.shieldHp > 0 && (
              <div
                className="absolute inset-y-0 right-0 bg-sky-400/80"
                style={{ width: `${Math.min(40, (fighter.shieldHp / fighter.maxHp) * 100)}%` }}
              />
            )}
            {/* Subtle quarter segment tick lines */}
            <div className="absolute inset-0 flex justify-evenly pointer-events-none" aria-hidden="true">
              <span className="w-[1px] h-full bg-[#0c0b16]/45" />
              <span className="w-[1px] h-full bg-[#0c0b16]/45" />
              <span className="w-[1px] h-full bg-[#0c0b16]/45" />
            </div>
            <div className="absolute top-0 left-0 right-0 h-1 bg-white/25 pointer-events-none" aria-hidden="true" />
          </div>

          {/* Flight / Boost Meter */}
          <div className="flex items-center gap-2">
            <span className="text-[9px] font-bold uppercase tracking-wider text-sky-300 w-8 shrink-0">
              Fly
            </span>
            <div className="relative flex-1 h-2 bg-[#020617] border border-slate-700 overflow-hidden">
              <div
                className="h-full bg-sky-400 transition-all duration-75"
                style={{ width: `${Math.min(100, (fighter.stamina / fighter.maxStamina) * 100)}%` }}
              />
              <div className="absolute top-0 left-0 right-0 h-0.5 bg-white/30 pointer-events-none" />
            </div>
          </div>

          {/* Ult Gauge */}
          <div className="flex items-center gap-2">
            <span className="text-[9px] font-bold uppercase tracking-wider text-amber-300 w-8 shrink-0">
              Ult
            </span>
            <div className="relative flex-1 h-2.5 bg-[#020617] border border-slate-700 overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ${ultReady ? 'bg-amber-300 animate-pulse' : 'bg-amber-500'}`}
                style={{ width: `${Math.min(100, fighter.ultCharge)}%` }}
              />
              <div className="absolute top-0 left-0 right-0 h-0.5 bg-white/30 pointer-events-none" />
            </div>
            <span
              className={`font-mono-num text-[10px] font-bold w-9 text-right ${
                ultReady ? 'text-[#facc15]' : 'text-amber-300'
              }`}
            >
              {ultReady ? 'MAX' : `${fighter.ultCharge}%`}
            </span>
          </div>
        </div>
      </div>

      {/* Crisp Icon Ability Slots */}
      {!compact && (
        <div className="hidden sm:flex items-center gap-2">
          {/* Signature */}
          <div
            className={`relative w-16 h-16 border-[3px] comic-shadow-sm rounded-lg flex flex-col items-center justify-center overflow-hidden transition-transform duration-150 ${
              sigReady
                ? 'bg-[#1e293b] border-[#38bdf8] scale-100'
                : 'bg-[#0b1120] border-[#0c0b16] opacity-85 scale-95'
            }`}
          >
            {fighter.signatureCd > 0 && (
              <div
                className="absolute bottom-0 left-0 right-0 bg-black/74"
                style={{
                  height: `${Math.min(100, (fighter.signatureCd / Math.max(0.1, fighter.signatureMaxCd)) * 100)}%`,
                }}
              />
            )}
            <span className="relative z-10 font-mono-num text-[8px] text-sky-300 leading-none mb-0.5">
              E/RMB
            </span>
            <Sparkles
              className={`relative z-10 w-5 h-5 ${sigReady ? 'text-sky-300' : 'text-slate-500'}`}
            />
            <span className="relative z-10 font-mono-num text-[9px] font-bold text-white mt-0.5">
              {fighter.empTimer > 0
                ? 'EMP'
                : fighter.signatureCd > 0
                  ? `${fighter.signatureCd.toFixed(1)}s`
                  : 'READY'}
            </span>
          </div>

          {/* Ultimate */}
          <div
            className={`relative w-16 h-16 border-[3px] rounded-lg flex flex-col items-center justify-center overflow-hidden transition-transform duration-150 ${
              ultReady
                ? 'bg-[#facc15] border-[#0c0b16] text-[#0c0b16] hud-ult-ready'
                : 'bg-[#0b1120] border-[#0c0b16] text-white comic-shadow-sm'
            }`}
          >
            {!ultReady && (
              <div
                className="absolute bottom-0 left-0 right-0 bg-amber-500/28"
                style={{ height: `${Math.min(100, fighter.ultCharge)}%` }}
              />
            )}
            <span
              className={`relative z-10 font-mono-num text-[8px] leading-none mb-0.5 ${
                ultReady ? 'text-[#0c0b16]' : 'text-amber-300'
              }`}
            >
              Q
            </span>
            <Flame className={`relative z-10 w-5 h-5 ${ultReady ? 'text-[#0c0b16]' : 'text-amber-400/75'}`} />
            <span className="relative z-10 font-mono-num text-[9px] font-extrabold mt-0.5">
              {fighter.empTimer > 0 ? 'EMP' : ultReady ? 'ULT!' : `${fighter.ultCharge}%`}
            </span>
          </div>

          {/* Dash */}
          <div
            className={`relative w-14 h-16 border-[3px] comic-shadow-sm rounded-lg flex flex-col items-center justify-center overflow-hidden transition-transform duration-150 ${
              dashReady ? 'bg-[#1e293b] border-slate-300' : 'bg-[#0b1120] border-[#0c0b16] opacity-85 scale-95'
            }`}
          >
            {fighter.dashCd > 0 && (
              <div
                className="absolute bottom-0 left-0 right-0 bg-black/74"
                style={{ height: `${Math.min(100, (fighter.dashCd / 1.65) * 100)}%` }}
              />
            )}
            <span className="relative z-10 font-mono-num text-[8px] text-slate-300 leading-none mb-0.5">
              SHFT
            </span>
            <Wind className={`relative z-10 w-4 h-4 ${dashReady ? 'text-white' : 'text-slate-500'}`} />
            <span className="relative z-10 font-mono-num text-[9px] font-bold text-white mt-0.5">
              {fighter.dashCd > 0 ? `${fighter.dashCd.toFixed(1)}s` : 'DASH'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export function HudOverlay({
  hud,
  muted,
  showTouch,
  onlineRoomCode,
  onlineConnLabel,
  micOn = false,
  speakerOn = true,
  onToggleMic,
  onToggleSpeaker,
  onToggleTouch,
  onToggleMute,
  onPause,
}: HudOverlayProps) {
  const theme = getMapTheme(hud.mapTheme);
  const mins = Math.floor(hud.timeRemaining / 60);
  const secs = String(Math.floor(hud.timeRemaining % 60)).padStart(2, '0');
  const mapW = 160;
  const mapH = 82;
  const sx = mapW / hud.minimap.w;
  const sy = mapH / hud.minimap.h;

  // Lightweight event-driven combat feedback toast (zero 60Hz loop cost)
  const [toast, setToast] = useState<ToastItem | null>(null);
  const prevKillsRef = useRef(hud.player?.kills ?? 0);
  const prevUltReadyRef = useRef(false);
  const toastSeqRef = useRef(0);

  useEffect(() => {
    const kills = hud.player?.kills ?? 0;
    const ultReady = (hud.player?.ultCharge ?? 0) >= 100;
    let nextToast: Omit<ToastItem, 'id'> | null = null;

    if (kills > prevKillsRef.current) {
      if (kills === 1) {
        nextToast = { label: 'FIRST K.O.!', sub: 'Momentum boosted', color: '#facc15' };
      } else if (kills % 3 === 0) {
        nextToast = { label: `${kills} K.O. STREAK!`, sub: 'Unstoppable', color: '#fb923c' };
      } else {
        nextToast = { label: 'ELIMINATED!', sub: `${kills} total KOs`, color: '#4ade80' };
      }
    } else if (ultReady && !prevUltReadyRef.current) {
      nextToast = { label: 'ULTIMATE READY', sub: 'Press Q to unleash', color: '#facc15' };
    }

    prevKillsRef.current = kills;
    prevUltReadyRef.current = ultReady;

    if (nextToast) {
      const id = ++toastSeqRef.current;
      setToast({ id, ...nextToast });
      const timer = window.setTimeout(() => {
        setToast((curr) => (curr && curr.id === id ? null : curr));
      }, 1950);
      return () => window.clearTimeout(timer);
    }
  }, [hud.player?.kills, hud.player?.ultCharge]);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between safe-area-hud">
      {/* TOP ROW */}
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        {/* Top-left Match Telemetry */}
        <div className="flex flex-col gap-1 min-w-0">
          <div className="relative px-2.5 sm:px-3.5 py-1.5 sm:py-2 bg-[#0b1120]/94 border-[3px] border-[#0c0b16] comic-shadow-sm rounded-lg overflow-hidden">
            <div
              className="absolute top-0 left-0 right-0 h-1.5"
              style={{ backgroundColor: theme.accent }}
              aria-hidden="true"
            />
            <div className="flex items-center gap-3 pt-0.5">
              {hud.mode === 'ffa' && hud.teamSize === 'solo' && (
                <>
                  <div className="flex flex-col leading-none">
                    <span className="text-[9px] font-bold uppercase text-slate-400">KOs</span>
                    <span className="font-mono-num text-xl text-[#facc15]">
                      {hud.player?.kills ?? 0}
                      <span className="text-slate-400 text-xs">/{hud.targetScore}</span>
                    </span>
                  </div>
                  <div className="w-0.5 h-6 bg-slate-700" />
                  <div className="flex flex-col leading-none">
                    <span className="text-[9px] font-bold uppercase text-slate-400">Lead</span>
                    <span className="font-mono-num text-lg text-white">{hud.leaderKills}</span>
                  </div>
                  <div className="w-0.5 h-6 bg-slate-700" />
                  <div className="flex flex-col leading-none">
                    <span className="text-[9px] font-bold uppercase text-sky-300">SOLO</span>
                    <span className="font-mono-num text-lg text-white">
                      {mins}:{secs}
                    </span>
                  </div>
                </>
              )}

              {(hud.mode === 'tdm' || (hud.mode === 'ffa' && hud.teamSize !== 'solo')) && (
                <>
                  <div className="flex flex-col leading-none">
                    <span className="text-[9px] font-bold uppercase text-sky-400">Blue</span>
                    <span className="font-mono-num text-xl text-sky-300">
                      {hud.teamScores[1]}
                      <span className="text-slate-500 text-xs">/{hud.targetScore}</span>
                    </span>
                  </div>
                  <span className="font-mono-num text-xs text-slate-400">VS</span>
                  <div className="flex flex-col leading-none">
                    <span className="text-[9px] font-bold uppercase text-rose-400">Red</span>
                    <span className="font-mono-num text-xl text-rose-300">{hud.teamScores[2]}</span>
                  </div>
                  <div className="w-0.5 h-6 bg-slate-700" />
                  <div className="flex flex-col leading-none">
                    <span className="text-[9px] font-bold uppercase text-amber-300">
                      {hud.teamSize.toUpperCase()}
                    </span>
                    <span className="font-mono-num text-base text-white">
                      {mins}:{secs}
                    </span>
                  </div>
                </>
              )}

              {hud.mode === 'core' && (
                <>
                  {hud.teamSize !== 'solo' ? (
                    <>
                      <div className="flex flex-col leading-none">
                        <span className="text-[9px] font-bold uppercase text-sky-400">Blue</span>
                        <span className="font-mono-num text-xl text-sky-300">{hud.teamScores[1]}</span>
                      </div>
                      <span className="font-mono-num text-xs text-slate-400">VS</span>
                      <div className="flex flex-col leading-none">
                        <span className="text-[9px] font-bold uppercase text-rose-400">Red</span>
                        <span className="font-mono-num text-xl text-rose-300">{hud.teamScores[2]}</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-col leading-none">
                      <span className="text-[9px] font-bold uppercase text-emerald-400">Core Pts</span>
                      <span className="font-mono-num text-xl text-[#facc15]">
                        {hud.player?.coreScore ?? 0}
                        <span className="text-slate-400 text-xs">/{hud.targetScore}</span>
                      </span>
                    </div>
                  )}
                  <div className="w-0.5 h-6 bg-slate-700" />
                  <div className="flex flex-col leading-none">
                    <span
                      className={`text-[9px] font-bold uppercase ${
                        hud.coreContested ? 'text-rose-400 animate-pulse' : 'text-amber-300'
                      }`}
                    >
                      {hud.coreOwnerLabel}
                    </span>
                    <span className="font-mono-num text-base text-white">
                      {Math.ceil(hud.coreMoveTimer)}s
                    </span>
                  </div>
                </>
              )}

              {hud.mode === 'boss' && (
                <>
                  <div className="flex flex-col leading-none">
                    <span className="text-[9px] font-bold uppercase text-emerald-400">Wave</span>
                    <span className="font-mono-num text-xl text-[#facc15]">
                      {hud.bossWave}
                      <span className="text-slate-400 text-xs">/{hud.bossMaxWaves}</span>
                    </span>
                  </div>
                  <div className="w-0.5 h-6 bg-slate-700" />
                  <div className="flex flex-col leading-none">
                    <span className="text-[9px] font-bold uppercase text-rose-400">Hostiles</span>
                    <span className="font-mono-num text-lg text-white">
                      {hud.bossEnemiesRemaining}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 px-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-white/90 comic-text-stroke-sm">
              {hud.mapName}
            </span>
            {hud.lobbyRankLabel && (
              <span className="px-1.5 py-0.5 bg-[#0b1120]/90 border border-[#facc15]/80 rounded text-[9px] font-bold uppercase tracking-wider text-[#facc15]">
                {hud.lobbyRankLabel}
              </span>
            )}
            {onlineRoomCode && (
              <span className="px-1.5 py-0.5 bg-sky-950/90 border border-sky-400 rounded text-[9px] font-mono-num font-bold uppercase tracking-wider text-sky-300">
                {onlineRoomCode} · {onlineConnLabel || 'SYNC'}
              </span>
            )}
          </div>

          {/* Portrait Touch Compact Vitals Card */}
          {showTouch && hud.player && (
            <div
              className="sm:hidden flex flex-col gap-1 w-44 px-2.5 py-1.5 bg-[#0b1120]/92 border-[2px] comic-shadow-sm rounded-lg transition-colors"
              style={{ borderColor: hud.playerHurtFlash > 0.15 ? '#ef4444' : '#0c0b16' }}
            >
              <div className="flex items-center justify-between text-[9px] font-bold leading-none">
                <span className="text-emerald-400">HP</span>
                <span className="font-mono-num text-white">
                  {hud.player.hp}/{hud.player.maxHp}
                </span>
              </div>
              <div className="h-2 bg-[#020617] border border-[#0c0b16] overflow-hidden">
                <div
                  className="h-full"
                  style={{
                    width: `${Math.min(100, (hud.player.hp / hud.player.maxHp) * 100)}%`,
                    backgroundColor: hud.player.hp < hud.player.maxHp * 0.32 ? '#ef4444' : '#22c55e',
                  }}
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div className="flex items-center gap-1">
                  <span className="text-[8px] font-bold text-sky-300">FLY</span>
                  <div className="flex-1 h-1.5 bg-[#020617] overflow-hidden">
                    <div
                      className="h-full bg-sky-400"
                      style={{
                        width: `${Math.min(100, (hud.player.stamina / hud.player.maxStamina) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-[8px] font-bold text-amber-300">ULT</span>
                  <div className="flex-1 h-1.5 bg-[#020617] overflow-hidden">
                    <div
                      className="h-full bg-amber-400"
                      style={{ width: `${Math.min(100, hud.player.ultCharge)}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Compact Teammate Vitals Strip */}
          {hud.allies.length > 0 && (
            <div className="flex flex-col gap-1 mt-0.5">
              {hud.allies.map((ally) => (
                <div
                  key={ally.id}
                  className="flex items-center gap-2 px-2 py-1 bg-[#0b1120]/90 border-2 border-[#38bdf8]/80 rounded w-44"
                >
                  <span className="text-[9px] font-bold uppercase text-sky-300 shrink-0">
                    ALLY
                  </span>
                  <span className="text-[10px] font-bold text-white truncate flex-1">
                    {ally.name}
                  </span>
                  <div className="w-12 h-2 bg-[#020617] border border-[#0c0b16] overflow-hidden shrink-0">
                    <div
                      className="h-full"
                      style={{
                        width: `${ally.alive ? Math.max(4, Math.min(100, (ally.hp / ally.maxHp) * 100)) : 0}%`,
                        backgroundColor: ally.alive ? '#38bdf8' : '#64748b',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top-center: Boss Bar, Touch Vitals, OR Combat Toast */}
        <div className="flex flex-col items-center gap-1.5">
          {hud.bossActive && hud.bossMaxHp !== undefined && hud.bossHp !== undefined && hud.bossHp > 0 && (
            <div className="hidden md:flex flex-col items-center w-80 bg-[#0b1120]/94 border-[3px] border-[#0c0b16] comic-shadow-sm rounded-lg px-3 py-2">
              <div className="w-full flex items-center justify-between text-[10px] font-bold uppercase tracking-wider mb-1">
                <span className="text-emerald-400">
                  {hud.bossName} · P{hud.bossPhase}
                </span>
                <span className="font-mono-num text-white">
                  {hud.bossHp}/{hud.bossMaxHp}
                </span>
              </div>
              <div className="w-full h-3 bg-[#020617] border-2 border-[#0c0b16] overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-100"
                  style={{ width: `${Math.min(100, (hud.bossHp / hud.bossMaxHp) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {showTouch && hud.player && (
            <div
              className="hidden sm:flex flex-col gap-1 w-36 px-2.5 py-1.5 bg-[#0b1120]/92 border-[3px] comic-shadow-sm rounded-lg transition-colors"
              style={{ borderColor: hud.playerHurtFlash > 0.15 ? '#ef4444' : '#0c0b16' }}
            >
              <div className="flex items-center justify-between text-[9px] font-bold leading-none">
                <span className="text-emerald-400">HP</span>
                <span className="font-mono-num text-white">{hud.player.hp}/{hud.player.maxHp}</span>
              </div>
              <div className="h-2 bg-[#020617] border border-[#0c0b16] overflow-hidden">
                <div
                  className="h-full"
                  style={{
                    width: `${Math.min(100, (hud.player.hp / hud.player.maxHp) * 100)}%`,
                    backgroundColor: hud.player.hp < hud.player.maxHp * 0.32 ? '#ef4444' : '#22c55e',
                  }}
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div className="h-1.5 bg-[#020617] overflow-hidden">
                  <div
                    className="h-full bg-sky-400"
                    style={{ width: `${Math.min(100, (hud.player.stamina / hud.player.maxStamina) * 100)}%` }}
                  />
                </div>
                <div className="h-1.5 bg-[#020617] overflow-hidden">
                  <div
                    className="h-full bg-amber-400"
                    style={{ width: `${Math.min(100, hud.player.ultCharge)}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {toast && (
            <div
              key={toast.id}
              className="hud-toast px-4 py-1.5 bg-[#0b1120]/94 border-[3px] comic-shadow-sm rounded-lg text-center"
              style={{ borderColor: toast.color }}
            >
              <div
                className="font-display font-bold uppercase text-sm sm:text-base leading-none tracking-wide"
                style={{ color: toast.color }}
              >
                {toast.label}
              </div>
              {toast.sub && (
                <div className="text-[9px] font-bold uppercase text-slate-300 mt-0.5 leading-none">
                  {toast.sub}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Top-right Controls & Kill Feed */}
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            {onlineRoomCode && onToggleMic && (
              <button
                type="button"
                tabIndex={-1}
                aria-label={micOn ? 'Mute microphone' : 'Unmute microphone'}
                aria-pressed={micOn}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMic();
                }}
                className={`${showTouch ? 'w-10 h-10' : 'w-9 h-9'} flex items-center justify-center border-[3px] border-[#0c0b16] comic-shadow-sm rounded-lg cursor-pointer transition-transform active:scale-95 ${
                  micOn
                    ? 'bg-emerald-400 text-[#0c0b16]'
                    : 'bg-[#0b1120]/94 hover:bg-[#1e293b] text-rose-400'
                }`}
              >
                {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              </button>
            )}
            {onlineRoomCode && onToggleSpeaker && (
              <button
                type="button"
                tabIndex={-1}
                aria-label={speakerOn ? 'Mute teammate voice' : 'Unmute teammate voice'}
                aria-pressed={speakerOn}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleSpeaker();
                }}
                className={`${showTouch ? 'w-10 h-10' : 'w-9 h-9'} flex items-center justify-center border-[3px] border-[#0c0b16] comic-shadow-sm rounded-lg cursor-pointer transition-transform active:scale-95 ${
                  speakerOn
                    ? 'bg-sky-400 text-[#0c0b16]'
                    : 'bg-[#0b1120]/94 hover:bg-[#1e293b] text-rose-400'
                }`}
              >
                {speakerOn ? <Headphones className="w-4 h-4" /> : <HeadphoneOff className="w-4 h-4" />}
              </button>
            )}
            <FullscreenButton
              className={`${showTouch ? 'w-10 h-10' : 'w-9 h-9'} bg-[#0b1120]/94 hover:bg-[#1e293b] border-[3px] border-[#0c0b16] comic-shadow-sm`}
            />
            <button
              type="button"
              tabIndex={-1}
              aria-label={showTouch ? 'Hide touch controls' : 'Show touch controls'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleTouch();
              }}
              className={`${showTouch ? 'w-10 h-10' : 'w-9 h-9'} flex items-center justify-center border-[3px] border-[#0c0b16] comic-shadow-sm rounded-lg cursor-pointer transition-transform active:scale-95 ${
                showTouch ? 'bg-[#facc15] text-[#0c0b16]' : 'bg-[#0b1120]/94 hover:bg-[#1e293b] text-white'
              }`}
            >
              <Gamepad2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className={`${showTouch ? 'w-10 h-10' : 'w-9 h-9'} flex items-center justify-center bg-[#0b1120]/94 hover:bg-[#1e293b] text-white border-[3px] border-[#0c0b16] comic-shadow-sm rounded-lg cursor-pointer transition-transform active:scale-95`}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause game"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className={`${showTouch ? 'w-10 h-10' : 'w-9 h-9'} flex items-center justify-center bg-[#0b1120]/94 hover:bg-[#1e293b] text-white border-[3px] border-[#0c0b16] comic-shadow-sm rounded-lg cursor-pointer transition-transform active:scale-95`}
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {hud.killFeed.length > 0 && (
            <div className="flex flex-col items-end gap-1 mt-0.5">
              {hud.killFeed.slice(0, 3).map((kf) => (
                <div
                  key={kf.id}
                  className="flex items-center gap-1.5 px-2.5 py-0.5 bg-[#0b1120]/92 border-2 border-[#0c0b16] rounded text-[10px] font-bold text-white whitespace-nowrap"
                >
                  <span style={{ color: kf.color }}>{kf.killerName}</span>
                  <span className="px-1 bg-[#facc15]/20 text-[#facc15] font-mono-num text-[8px] rounded">
                    KO
                  </span>
                  <span className="text-rose-300">{kf.victimName}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Wave Banner (Boss Raid) */}
      {hud.bossActive && hud.waveBannerTimer > 0 && (
        <div className="self-center px-6 py-2 bg-[#0b1120]/94 border-[3px] border-[#22c55e] comic-shadow rounded-xl text-center hud-toast">
          <div className="font-display font-bold text-2xl sm:text-3xl text-[#facc15]">
            {hud.bossWave === hud.bossMaxWaves ? 'BOSS WAVE: DR. DOOM' : `WAVE ${hud.bossWave}`}
          </div>
        </div>
      )}

      {/* Respawn Banner */}
      {hud.player && !hud.player.alive && hud.player.respawnTimer > 0 && !hud.splitScreen && (
        <div className="self-center px-6 py-2 bg-[#0b1120]/94 border-[3px] border-[#facc15] comic-shadow rounded-xl text-center">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-300">
            Respawning In
          </div>
          <div className="font-mono-num text-3xl text-[#facc15]">
            {hud.player.respawnTimer.toFixed(1)}s
          </div>
        </div>
      )}

      {/* BOTTOM ROW */}
      {!showTouch ? (
        <div className="flex items-end justify-between gap-3">
          {hud.player && (
            <FighterVitals
              fighter={hud.player}
              slotLabel={hud.splitScreen ? 'P1' : undefined}
              compact={hud.splitScreen}
              hurtFlash={hud.playerHurtFlash}
              username={hud.splitScreen ? undefined : hud.playerUsername}
              rankLabel={hud.splitScreen ? undefined : hud.playerRankLabel}
            />
          )}

          {hud.splitScreen && hud.player2 ? (
            <FighterVitals fighter={hud.player2} slotLabel="P2" compact />
          ) : (
            <div className="hidden sm:flex flex-col items-end">
              <div className="rounded-lg border-[3px] border-[#0c0b16] comic-shadow-sm overflow-hidden bg-[#0b1120]">
                <svg
                  width={mapW}
                  height={mapH}
                  viewBox={`0 0 ${mapW} ${mapH}`}
                  className="block"
                  aria-label="Arena minimap"
                >
                  <rect x="0" y="0" width={mapW} height={mapH} fill="#090e1c" />
                  {/* Real sloped/peaked SVG terrain polygons matching world 1:1 */}
                  {hud.minimap.platforms.map((pl, idx) =>
                    pl.gone ? null : (
                      <polygon
                        key={idx}
                        points={buildMinimapPolygonPoints(pl, sx, sy)}
                        fill={pl.kind === 'glass_bridge' ? '#38bdf8' : theme.accent}
                        opacity={pl.kind === 'glass_bridge' ? '0.68' : '0.82'}
                      />
                    )
                  )}
                  {hud.minimap.coreActive && (
                    <circle
                      cx={hud.minimap.coreX * sx}
                      cy={hud.minimap.coreY * sy}
                      r={Math.max(5, hud.minimap.coreR * sx)}
                      fill="rgba(250,204,21,0.22)"
                      stroke={hud.coreContested ? '#ef4444' : '#22c55e'}
                      strokeWidth="1.5"
                    />
                  )}
                  {hud.minimap.pickups.map((pk, idx) => (
                    <rect
                      key={`pk_${idx}`}
                      x={pk.x * sx - 1.5}
                      y={pk.y * sy - 1.5}
                      width={3}
                      height={3}
                      fill={pk.kind === 'medkit' ? '#4ade80' : pk.kind === 'energy_orb' ? '#facc15' : '#38bdf8'}
                    />
                  ))}
                  {hud.minimap.fighters.map((mf, idx) =>
                    mf.alive && !mf.isClone ? (
                      mf.isPlayer ? (
                        <g key={`f_${idx}`}>
                          <circle
                            cx={mf.x * sx}
                            cy={mf.y * sy}
                            r={6}
                            fill="rgba(250,204,21,0.28)"
                            stroke="#facc15"
                            strokeWidth="1"
                          />
                          <circle
                            cx={mf.x * sx}
                            cy={mf.y * sy}
                            r={3.8}
                            fill="#facc15"
                            stroke="#ffffff"
                            strokeWidth="1.2"
                          />
                        </g>
                      ) : mf.isAlly || mf.isPlayer2 ? (
                        <rect
                          key={`f_${idx}`}
                          x={mf.x * sx - 3}
                          y={mf.y * sy - 3}
                          width={6}
                          height={6}
                          fill="#38bdf8"
                          stroke="#ffffff"
                          strokeWidth="0.9"
                        />
                      ) : (
                        <circle
                          key={`f_${idx}`}
                          cx={mf.x * sx}
                          cy={mf.y * sy}
                          r={mf.isBoss ? 4.4 : 2.6}
                          fill={mf.isBoss ? '#22c55e' : '#ef4444'}
                          stroke="#0c0b16"
                          strokeWidth="1"
                        />
                      )
                    ) : null
                  )}
                </svg>
                <div className="flex items-center justify-between px-2 py-0.5 bg-[#020617] border-t border-slate-800 text-[9px] font-bold uppercase tracking-wider">
                  <span className="flex items-center gap-1 text-[#facc15]">
                    <span className="inline-block w-2 h-2 rounded-full bg-[#facc15] border border-white" />
                    YOU
                  </span>
                  {hud.allies.length > 0 && (
                    <span className="flex items-center gap-1 text-sky-300">
                      <span className="inline-block w-2 h-2 bg-sky-400 border border-white" />
                      ALLY
                    </span>
                  )}
                  <span className="flex items-center gap-1 text-rose-400">
                    <span className="inline-block w-2 h-2 rounded-full bg-rose-500" />
                    FOE
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
