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

function PixelCorners({ color = '#2de2e6' }: { color?: string }) {
  return (
    <>
      <span className="pointer-events-none absolute -top-px -left-px w-1.5 h-1.5 border-t-2 border-l-2" style={{ borderColor: color }} aria-hidden="true" />
      <span className="pointer-events-none absolute -top-px -right-px w-1.5 h-1.5 border-t-2 border-r-2" style={{ borderColor: color }} aria-hidden="true" />
      <span className="pointer-events-none absolute -bottom-px -left-px w-1.5 h-1.5 border-b-2 border-l-2" style={{ borderColor: color }} aria-hidden="true" />
      <span className="pointer-events-none absolute -bottom-px -right-px w-1.5 h-1.5 border-b-2 border-r-2" style={{ borderColor: color }} aria-hidden="true" />
    </>
  );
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
    <div className={`flex ${compact ? 'flex-col gap-1.5' : 'flex-col sm:flex-row sm:items-end gap-2'}`}>
      {/* Sharp Void HP / Fly / Ult Telemetry Plate */}
      <div
        className={`relative ${compact ? 'w-52 p-2' : 'w-60 sm:w-68 p-2.5'} bg-[#0e0817]/94 border transition-colors duration-100`}
        style={{
          borderColor: isHurt ? '#ff8c6b' : lowHp ? '#ff8c6b' : '#2de2e6',
        }}
      >
        <PixelCorners color={isHurt || lowHp ? '#ff8c6b' : '#f4c842'} />
        <div
          className="absolute top-0 left-0 right-0 h-[2px]"
          style={{ backgroundColor: hero.palette.primary }}
          aria-hidden="true"
        />
        <div className="space-y-1.5 pt-0.5">
          <div className="flex items-baseline justify-between leading-none gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className={`font-display font-bold uppercase text-[#eef2f6] truncate ${compact ? 'text-xs' : 'text-base'}`}>
                {slotLabel ? `${slotLabel} · ` : ''}
                {hero.name}
              </span>
              {lowHp && !compact && (
                <span className="text-[9px] font-bold uppercase text-[#ff8c6b] animate-pulse shrink-0">
                  LOW
                </span>
              )}
            </div>
            <span className="font-mono-num text-[11px] font-bold text-[#eef2f6] shrink-0">
              {fighter.hp}
              {fighter.shieldHp > 0 && <span className="text-[#2de2e6]">+{fighter.shieldHp}</span>}
              <span className="text-[#8b88a8]">/{fighter.maxHp}</span>
            </span>
          </div>
          {!compact && (username || rankLabel) && (
            <div className="flex items-center justify-between gap-2 text-[9px] font-bold leading-none -mt-0.5">
              <span className="text-[#8b88a8] truncate">{username || ''}</span>
              {rankLabel && (
                <span className="text-[#f4c842] uppercase tracking-wider shrink-0">
                  {rankLabel}
                </span>
              )}
            </div>
          )}

          {/* HP bar with crisp quarter ticks & trailing ghost damage bar */}
          <div className="relative h-3 bg-[#140c21] border border-[#3c3a54] overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-[#eef2f6] transition-all duration-150"
              style={{ width: `${Math.min(100, (fighter.displayHp / fighter.maxHp) * 100)}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 transition-all duration-75"
              style={{
                width: `${Math.min(100, (fighter.hp / fighter.maxHp) * 100)}%`,
                backgroundColor: lowHp ? '#ff8c6b' : '#4de6c5',
              }}
            />
            {fighter.shieldHp > 0 && (
              <div
                className="absolute inset-y-0 right-0 bg-[#2de2e6]/85"
                style={{ width: `${Math.min(40, (fighter.shieldHp / fighter.maxHp) * 100)}%` }}
              />
            )}
            <div className="absolute inset-0 flex justify-evenly pointer-events-none" aria-hidden="true">
              <span className="w-px h-full bg-[#0e0817]/65" />
              <span className="w-px h-full bg-[#0e0817]/65" />
              <span className="w-px h-full bg-[#0e0817]/65" />
            </div>
          </div>

          {/* Flight / Boost Meter */}
          <div className="flex items-center gap-2">
            <span className="font-mono-num text-[9px] font-bold uppercase tracking-wider text-[#2de2e6] w-8 shrink-0">
              FLY
            </span>
            <div className="relative flex-1 h-2 bg-[#140c21] border border-[#3c3a54] overflow-hidden">
              <div
                className="h-full bg-[#2de2e6] transition-all duration-75"
                style={{ width: `${Math.min(100, (fighter.stamina / fighter.maxStamina) * 100)}%` }}
              />
            </div>
          </div>

          {/* Ult Gauge */}
          <div className="flex items-center gap-2">
            <span className="font-mono-num text-[9px] font-bold uppercase tracking-wider text-[#f4c842] w-8 shrink-0">
              ULT
            </span>
            <div className="relative flex-1 h-2 bg-[#140c21] border border-[#3c3a54] overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ${ultReady ? 'bg-[#f4c842] animate-pulse' : 'bg-[#f4c842]/80'}`}
                style={{ width: `${Math.min(100, fighter.ultCharge)}%` }}
              />
            </div>
            <span
              className={`font-mono-num text-[10px] font-bold w-9 text-right ${
                ultReady ? 'text-[#f4c842]' : 'text-[#8b88a8]'
              }`}
            >
              {ultReady ? 'MAX' : `${fighter.ultCharge}%`}
            </span>
          </div>
        </div>
      </div>

      {/* Sharp Arcade Ability Tiles matching Lobby Bottom-Left Strip */}
      {!compact && (
        <div className="hidden sm:flex items-center gap-1.5">
          {/* Signature */}
          <div
            className={`relative w-16 h-16 border flex flex-col items-center justify-center overflow-hidden ${
              sigReady
                ? 'bg-[#1b334f] border-[#2de2e6]'
                : 'bg-[#0e0817] border-[#3c3a54] opacity-85'
            }`}
          >
            {fighter.signatureCd > 0 && (
              <div
                className="absolute bottom-0 left-0 right-0 bg-[#0e0817]/80"
                style={{
                  height: `${Math.min(100, (fighter.signatureCd / Math.max(0.1, fighter.signatureMaxCd)) * 100)}%`,
                }}
              />
            )}
            <span className="relative z-10 font-mono-num text-[8px] text-[#2de2e6] leading-none mb-1">
              E/RMB
            </span>
            <Sparkles
              className={`relative z-10 w-4 h-4 ${sigReady ? 'text-[#2de2e6]' : 'text-[#3c3a54]'}`}
            />
            <span className="relative z-10 font-mono-num text-[9px] font-bold text-[#eef2f6] mt-1">
              {fighter.empTimer > 0
                ? 'EMP'
                : fighter.signatureCd > 0
                  ? `${fighter.signatureCd.toFixed(1)}s`
                  : 'READY'}
            </span>
          </div>

          {/* Ultimate */}
          <div
            className={`relative w-16 h-16 border flex flex-col items-center justify-center overflow-hidden ${
              ultReady
                ? 'bg-[#f4c842] border-[#f4c842] text-[#0e0817] hud-ult-ready'
                : 'bg-[#0e0817] border-[#3c3a54] text-[#eef2f6]'
            }`}
          >
            {!ultReady && (
              <div
                className="absolute bottom-0 left-0 right-0 bg-[#f4c842]/22"
                style={{ height: `${Math.min(100, fighter.ultCharge)}%` }}
              />
            )}
            <span
              className={`relative z-10 font-mono-num text-[8px] leading-none mb-1 ${
                ultReady ? 'text-[#0e0817]' : 'text-[#f4c842]'
              }`}
            >
              Q
            </span>
            <Flame className={`relative z-10 w-4 h-4 ${ultReady ? 'text-[#0e0817]' : 'text-[#f4c842]/80'}`} />
            <span className="relative z-10 font-mono-num text-[9px] font-extrabold mt-1">
              {fighter.empTimer > 0 ? 'EMP' : ultReady ? 'ULT!' : `${fighter.ultCharge}%`}
            </span>
          </div>

          {/* Dash */}
          <div
            className={`relative w-14 h-16 border flex flex-col items-center justify-center overflow-hidden ${
              dashReady ? 'bg-[#140c21] border-[#4de6c5]' : 'bg-[#0e0817] border-[#3c3a54] opacity-85'
            }`}
          >
            {fighter.dashCd > 0 && (
              <div
                className="absolute bottom-0 left-0 right-0 bg-[#0e0817]/80"
                style={{ height: `${Math.min(100, (fighter.dashCd / 1.65) * 100)}%` }}
              />
            )}
            <span className="relative z-10 font-mono-num text-[8px] text-[#4de6c5] leading-none mb-1">
              SHFT
            </span>
            <Wind className={`relative z-10 w-4 h-4 ${dashReady ? 'text-[#eef2f6]' : 'text-[#3c3a54]'}`} />
            <span className="relative z-10 font-mono-num text-[9px] font-bold text-[#eef2f6] mt-1">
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
  const mapW = 164;
  const mapH = 84;
  const sx = mapW / hud.minimap.w;
  const sy = mapH / hud.minimap.h;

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
        nextToast = { label: 'FIRST K.O.!', sub: 'Momentum boosted', color: '#f4c842' };
      } else if (kills % 3 === 0) {
        nextToast = { label: `${kills} K.O. STREAK!`, sub: 'Unstoppable', color: '#ff8c6b' };
      } else {
        nextToast = { label: 'ELIMINATED!', sub: `${kills} total KOs`, color: '#4de6c5' };
      }
    } else if (ultReady && !prevUltReadyRef.current) {
      nextToast = { label: 'ULTIMATE READY', sub: 'Press Q to unleash', color: '#f4c842' };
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
          <div className="relative px-2.5 sm:px-3.5 py-1.5 sm:py-2 bg-[#0e0817]/94 border border-[#3c3a54]">
            <PixelCorners color={theme.accent} />
            <div
              className="absolute top-0 left-0 right-0 h-[2px]"
              style={{ backgroundColor: theme.accent }}
              aria-hidden="true"
            />
            <div className="flex items-center gap-3 pt-0.5">
              {hud.mode === 'ffa' && hud.teamSize === 'solo' && (
                <>
                  <div className="flex flex-col leading-none">
                    <span className="font-mono-num text-[9px] font-bold uppercase text-[#8b88a8]">KOs</span>
                    <span className="font-mono-num text-xl text-[#f4c842]">
                      {hud.player?.kills ?? 0}
                      <span className="text-[#8b88a8] text-xs">/{hud.targetScore}</span>
                    </span>
                  </div>
                  <div className="w-px h-6 bg-[#3c3a54]" />
                  <div className="flex flex-col leading-none">
                    <span className="font-mono-num text-[9px] font-bold uppercase text-[#8b88a8]">Lead</span>
                    <span className="font-mono-num text-lg text-[#eef2f6]">{hud.leaderKills}</span>
                  </div>
                  <div className="w-px h-6 bg-[#3c3a54]" />
                  <div className="flex flex-col leading-none">
                    <span className="font-mono-num text-[9px] font-bold uppercase text-[#2de2e6]">SOLO</span>
                    <span className="font-mono-num text-lg text-[#eef2f6]">
                      {mins}:{secs}
                    </span>
                  </div>
                </>
              )}

              {(hud.mode === 'tdm' || (hud.mode === 'ffa' && hud.teamSize !== 'solo')) && (
                <>
                  <div className="flex flex-col leading-none">
                    <span className="font-mono-num text-[9px] font-bold uppercase text-[#2de2e6]">Blue</span>
                    <span className="font-mono-num text-xl text-[#2de2e6]">
                      {hud.teamScores[1]}
                      <span className="text-[#8b88a8] text-xs">/{hud.targetScore}</span>
                    </span>
                  </div>
                  <span className="font-mono-num text-xs text-[#8b88a8]">VS</span>
                  <div className="flex flex-col leading-none">
                    <span className="font-mono-num text-[9px] font-bold uppercase text-[#ff8c6b]">Red</span>
                    <span className="font-mono-num text-xl text-[#ff8c6b]">{hud.teamScores[2]}</span>
                  </div>
                  <div className="w-px h-6 bg-[#3c3a54]" />
                  <div className="flex flex-col leading-none">
                    <span className="font-mono-num text-[9px] font-bold uppercase text-[#f4c842]">
                      {hud.teamSize.toUpperCase()}
                    </span>
                    <span className="font-mono-num text-base text-[#eef2f6]">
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
                        <span className="font-mono-num text-[9px] font-bold uppercase text-[#2de2e6]">Blue</span>
                        <span className="font-mono-num text-xl text-[#2de2e6]">{hud.teamScores[1]}</span>
                      </div>
                      <span className="font-mono-num text-xs text-[#8b88a8]">VS</span>
                      <div className="flex flex-col leading-none">
                        <span className="font-mono-num text-[9px] font-bold uppercase text-[#ff8c6b]">Red</span>
                        <span className="font-mono-num text-xl text-[#ff8c6b]">{hud.teamScores[2]}</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-col leading-none">
                      <span className="font-mono-num text-[9px] font-bold uppercase text-[#4de6c5]">Core Pts</span>
                      <span className="font-mono-num text-xl text-[#f4c842]">
                        {hud.player?.coreScore ?? 0}
                        <span className="text-[#8b88a8] text-xs">/{hud.targetScore}</span>
                      </span>
                    </div>
                  )}
                  <div className="w-px h-6 bg-[#3c3a54]" />
                  <div className="flex flex-col leading-none">
                    <span
                      className={`font-mono-num text-[9px] font-bold uppercase ${
                        hud.coreContested ? 'text-[#ff8c6b] animate-pulse' : 'text-[#f4c842]'
                      }`}
                    >
                      {hud.coreOwnerLabel}
                    </span>
                    <span className="font-mono-num text-base text-[#eef2f6]">
                      {Math.ceil(hud.coreMoveTimer)}s
                    </span>
                  </div>
                </>
              )}

              {hud.mode === 'boss' && (
                <>
                  <div className="flex flex-col leading-none">
                    <span className="font-mono-num text-[9px] font-bold uppercase text-[#4de6c5]">Wave</span>
                    <span className="font-mono-num text-xl text-[#f4c842]">
                      {hud.bossWave}
                      <span className="text-[#8b88a8] text-xs">/{hud.bossMaxWaves}</span>
                    </span>
                  </div>
                  <div className="w-px h-6 bg-[#3c3a54]" />
                  <div className="flex flex-col leading-none">
                    <span className="font-mono-num text-[9px] font-bold uppercase text-[#ff8c6b]">Hostiles</span>
                    <span className="font-mono-num text-lg text-[#eef2f6]">
                      {hud.bossEnemiesRemaining}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 px-0.5">
            <span className="px-1.5 py-0.5 bg-[#0e0817]/92 border border-[#3c3a54] font-display text-[9px] font-bold uppercase tracking-wider text-[#eef2f6]">
              {hud.mapName}
            </span>
            {hud.lobbyRankLabel && (
              <span className="px-1.5 py-0.5 bg-[#0e0817]/92 border border-[#f4c842] font-mono-num text-[9px] font-bold uppercase tracking-wider text-[#f4c842]">
                {hud.lobbyRankLabel}
              </span>
            )}
            {onlineRoomCode && (
              <span className="px-1.5 py-0.5 bg-[#1b334f] border border-[#2de2e6] font-mono-num text-[9px] font-bold uppercase tracking-wider text-[#2de2e6]">
                {onlineRoomCode} · {onlineConnLabel || 'SYNC'}
              </span>
            )}
          </div>

          {/* Portrait Touch Compact Vitals Card */}
          {showTouch && hud.player && (
            <div
              className="sm:hidden flex flex-col gap-1 w-44 px-2.5 py-1.5 bg-[#0e0817]/94 border transition-colors"
              style={{ borderColor: hud.playerHurtFlash > 0.15 ? '#ff8c6b' : '#2de2e6' }}
            >
              <div className="flex items-center justify-between text-[9px] font-bold leading-none">
                <span className="text-[#4de6c5]">HP</span>
                <span className="font-mono-num text-[#eef2f6]">
                  {hud.player.hp}/{hud.player.maxHp}
                </span>
              </div>
              <div className="h-2 bg-[#140c21] border border-[#3c3a54] overflow-hidden">
                <div
                  className="h-full"
                  style={{
                    width: `${Math.min(100, (hud.player.hp / hud.player.maxHp) * 100)}%`,
                    backgroundColor: hud.player.hp < hud.player.maxHp * 0.32 ? '#ff8c6b' : '#4de6c5',
                  }}
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div className="flex items-center gap-1">
                  <span className="text-[8px] font-bold text-[#2de2e6]">FLY</span>
                  <div className="flex-1 h-1.5 bg-[#140c21] overflow-hidden">
                    <div
                      className="h-full bg-[#2de2e6]"
                      style={{
                        width: `${Math.min(100, (hud.player.stamina / hud.player.maxStamina) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-[8px] font-bold text-[#f4c842]">ULT</span>
                  <div className="flex-1 h-1.5 bg-[#140c21] overflow-hidden">
                    <div
                      className="h-full bg-[#f4c842]"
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
                  className="flex items-center gap-2 px-2 py-1 bg-[#0e0817]/92 border border-[#2de2e6] w-44"
                >
                  <span className="font-mono-num text-[9px] font-bold uppercase text-[#2de2e6] shrink-0">
                    ALLY
                  </span>
                  <span className="font-display text-[10px] font-bold uppercase text-[#eef2f6] truncate flex-1">
                    {ally.name}
                  </span>
                  <div className="w-12 h-2 bg-[#140c21] border border-[#3c3a54] overflow-hidden shrink-0">
                    <div
                      className="h-full"
                      style={{
                        width: `${ally.alive ? Math.max(4, Math.min(100, (ally.hp / ally.maxHp) * 100)) : 0}%`,
                        backgroundColor: ally.alive ? '#2de2e6' : '#3c3a54',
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
            <div className="relative hidden md:flex flex-col items-center w-80 bg-[#0e0817]/94 border border-[#4de6c5] px-3 py-2">
              <PixelCorners color="#f4c842" />
              <div className="w-full flex items-center justify-between font-mono-num text-[10px] font-bold uppercase tracking-wider mb-1">
                <span className="text-[#4de6c5]">
                  {hud.bossName} · P{hud.bossPhase}
                </span>
                <span className="text-[#eef2f6]">
                  {hud.bossHp}/{hud.bossMaxHp}
                </span>
              </div>
              <div className="w-full h-3 bg-[#140c21] border border-[#3c3a54] overflow-hidden">
                <div
                  className="h-full bg-[#4de6c5] transition-all duration-100"
                  style={{ width: `${Math.min(100, (hud.bossHp / hud.bossMaxHp) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {showTouch && hud.player && (
            <div
              className="hidden sm:flex flex-col gap-1 w-36 px-2.5 py-1.5 bg-[#0e0817]/94 border transition-colors"
              style={{ borderColor: hud.playerHurtFlash > 0.15 ? '#ff8c6b' : '#2de2e6' }}
            >
              <div className="flex items-center justify-between text-[9px] font-bold leading-none">
                <span className="text-[#4de6c5]">HP</span>
                <span className="font-mono-num text-[#eef2f6]">{hud.player.hp}/{hud.player.maxHp}</span>
              </div>
              <div className="h-2 bg-[#140c21] border border-[#3c3a54] overflow-hidden">
                <div
                  className="h-full"
                  style={{
                    width: `${Math.min(100, (hud.player.hp / hud.player.maxHp) * 100)}%`,
                    backgroundColor: hud.player.hp < hud.player.maxHp * 0.32 ? '#ff8c6b' : '#4de6c5',
                  }}
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div className="h-1.5 bg-[#140c21] overflow-hidden">
                  <div
                    className="h-full bg-[#2de2e6]"
                    style={{ width: `${Math.min(100, (hud.player.stamina / hud.player.maxStamina) * 100)}%` }}
                  />
                </div>
                <div className="h-1.5 bg-[#140c21] overflow-hidden">
                  <div
                    className="h-full bg-[#f4c842]"
                    style={{ width: `${Math.min(100, hud.player.ultCharge)}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {toast && (
            <div
              key={toast.id}
              className="relative hud-toast px-4 py-1.5 bg-[#0e0817]/95 border text-center"
              style={{ borderColor: toast.color }}
            >
              <PixelCorners color={toast.color} />
              <div
                className="font-display font-bold uppercase text-sm sm:text-base leading-none tracking-wide"
                style={{ color: toast.color }}
              >
                {toast.label}
              </div>
              {toast.sub && (
                <div className="font-mono-num text-[9px] font-bold uppercase text-[#8b88a8] mt-0.5 leading-none">
                  {toast.sub}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Top-right Sharp Arcade Control Buttons & Kill Feed */}
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <div className="flex items-center gap-1 pointer-events-auto">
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
                className={`${showTouch ? 'w-10 h-10' : 'w-8 h-8'} flex items-center justify-center border cursor-pointer ${
                  micOn
                    ? 'bg-[#4de6c5] border-[#4de6c5] text-[#0e0817]'
                    : 'bg-[#0e0817] hover:bg-[#1b334f] border-[#3c3a54] hover:border-[#2de2e6] text-[#ff8c6b]'
                }`}
              >
                {micOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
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
                className={`${showTouch ? 'w-10 h-10' : 'w-8 h-8'} flex items-center justify-center border cursor-pointer ${
                  speakerOn
                    ? 'bg-[#2de2e6] border-[#2de2e6] text-[#0e0817]'
                    : 'bg-[#0e0817] hover:bg-[#1b334f] border-[#3c3a54] hover:border-[#2de2e6] text-[#ff8c6b]'
                }`}
              >
                {speakerOn ? <Headphones className="w-3.5 h-3.5" /> : <HeadphoneOff className="w-3.5 h-3.5" />}
              </button>
            )}
            <FullscreenButton
              className={`${showTouch ? 'w-10 h-10' : 'w-8 h-8'} bg-[#0e0817] hover:bg-[#1b334f] border border-[#3c3a54] hover:border-[#2de2e6]`}
            />
            <button
              type="button"
              tabIndex={-1}
              aria-label={showTouch ? 'Hide touch controls' : 'Show touch controls'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleTouch();
              }}
              className={`${showTouch ? 'w-10 h-10' : 'w-8 h-8'} flex items-center justify-center border cursor-pointer ${
                showTouch
                  ? 'bg-[#f4c842] border-[#f4c842] text-[#0e0817]'
                  : 'bg-[#0e0817] hover:bg-[#1b334f] border-[#3c3a54] hover:border-[#2de2e6] text-[#eef2f6]'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className={`${showTouch ? 'w-10 h-10' : 'w-8 h-8'} flex items-center justify-center bg-[#0e0817] hover:bg-[#1b334f] text-[#eef2f6] border border-[#3c3a54] hover:border-[#2de2e6] cursor-pointer`}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-[#ff8c6b]" /> : <Volume2 className="w-3.5 h-3.5 text-[#4de6c5]" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause game"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className={`${showTouch ? 'w-10 h-10' : 'w-8 h-8'} flex items-center justify-center bg-[#0e0817] hover:bg-[#1b334f] text-[#eef2f6] border border-[#3c3a54] hover:border-[#f4c842] cursor-pointer`}
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
          </div>

          {hud.killFeed.length > 0 && (
            <div className="flex flex-col items-end gap-1 mt-0.5">
              {hud.killFeed.slice(0, 3).map((kf) => (
                <div
                  key={kf.id}
                  className="flex items-center gap-1.5 px-2 py-0.5 bg-[#0e0817]/94 border border-[#3c3a54] font-display text-[10px] font-bold uppercase text-[#eef2f6] whitespace-nowrap"
                >
                  <span style={{ color: kf.color }}>{kf.killerName}</span>
                  <span className="px-1 bg-[#f4c842] text-[#0e0817] font-mono-num text-[8px]">
                    KO
                  </span>
                  <span className="text-[#ff8c6b]">{kf.victimName}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Wave Banner (Boss Raid) */}
      {hud.bossActive && hud.waveBannerTimer > 0 && (
        <div className="relative self-center px-6 py-2 bg-[#0e0817]/95 border border-[#4de6c5] text-center hud-toast">
          <PixelCorners color="#f4c842" />
          <div className="font-display font-bold uppercase text-2xl sm:text-3xl text-[#f4c842]">
            {hud.bossWave === hud.bossMaxWaves ? 'BOSS WAVE: DR. DOOM' : `WAVE ${hud.bossWave}`}
          </div>
        </div>
      )}

      {/* Respawn Banner */}
      {hud.player && !hud.player.alive && hud.player.respawnTimer > 0 && !hud.splitScreen && (
        <div className="relative self-center px-6 py-2 bg-[#0e0817]/95 border border-[#f4c842] text-center">
          <PixelCorners color="#2de2e6" />
          <div className="font-mono-num text-[10px] font-bold uppercase tracking-widest text-[#8b88a8]">
            Respawning In
          </div>
          <div className="font-mono-num text-3xl text-[#f4c842]">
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
              <div className="relative border border-[#2de2e6]/80 bg-[#0e0817]">
                <PixelCorners color="#f4c842" />
                <svg
                  width={mapW}
                  height={mapH}
                  viewBox={`0 0 ${mapW} ${mapH}`}
                  className="block"
                  aria-label="Arena minimap"
                >
                  <rect x="0" y="0" width={mapW} height={mapH} fill="#0e0817" />
                  {/* Subtle tactical grid ticks */}
                  <line x1={mapW / 2} y1="0" x2={mapW / 2} y2={mapH} stroke="#1b334f" strokeWidth="1" strokeDasharray="3 3" />
                  <line x1="0" y1={mapH / 2} x2={mapW} y2={mapH / 2} stroke="#1b334f" strokeWidth="1" strokeDasharray="3 3" />
                  {hud.minimap.platforms.map((pl, idx) =>
                    pl.gone ? null : (
                      <polygon
                        key={idx}
                        points={buildMinimapPolygonPoints(pl, sx, sy)}
                        fill={pl.kind === 'glass_bridge' ? '#2de2e6' : theme.accent}
                        opacity={pl.kind === 'glass_bridge' ? '0.68' : '0.84'}
                      />
                    )
                  )}
                  {hud.minimap.coreActive && (
                    <rect
                      x={hud.minimap.coreX * sx - 5}
                      y={hud.minimap.coreY * sy - 5}
                      width={10}
                      height={10}
                      fill="rgba(244,200,66,0.2)"
                      stroke={hud.coreContested ? '#ff8c6b' : '#4de6c5'}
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
                      fill={pk.kind === 'medkit' ? '#4de6c5' : pk.kind === 'energy_orb' ? '#f4c842' : '#2de2e6'}
                    />
                  ))}
                  {hud.minimap.fighters.map((mf, idx) =>
                    mf.alive && !mf.isClone ? (
                      mf.isPlayer ? (
                        <g key={`f_${idx}`}>
                          <rect
                            x={mf.x * sx - 5}
                            y={mf.y * sy - 5}
                            width={10}
                            height={10}
                            fill="rgba(244,200,66,0.25)"
                            stroke="#f4c842"
                            strokeWidth="1"
                          />
                          <rect
                            x={mf.x * sx - 2.5}
                            y={mf.y * sy - 2.5}
                            width={5}
                            height={5}
                            fill="#f4c842"
                          />
                        </g>
                      ) : mf.isAlly || mf.isPlayer2 ? (
                        <rect
                          key={`f_${idx}`}
                          x={mf.x * sx - 3}
                          y={mf.y * sy - 3}
                          width={6}
                          height={6}
                          fill="#2de2e6"
                          stroke="#eef2f6"
                          strokeWidth="0.8"
                        />
                      ) : (
                        <rect
                          key={`f_${idx}`}
                          x={mf.x * sx - (mf.isBoss ? 3.5 : 2.2)}
                          y={mf.y * sy - (mf.isBoss ? 3.5 : 2.2)}
                          width={mf.isBoss ? 7 : 4.4}
                          height={mf.isBoss ? 7 : 4.4}
                          fill={mf.isBoss ? '#4de6c5' : '#ff8c6b'}
                        />
                      )
                    ) : null
                  )}
                </svg>
                <div className="flex items-center justify-between px-2 py-0.5 bg-[#140c21] border-t border-[#3c3a54] font-mono-num text-[9px] font-bold uppercase tracking-wider">
                  <span className="flex items-center gap-1 text-[#f4c842]">
                    <span className="inline-block w-2 h-2 bg-[#f4c842]" />
                    YOU
                  </span>
                  {hud.allies.length > 0 && (
                    <span className="flex items-center gap-1 text-[#2de2e6]">
                      <span className="inline-block w-2 h-2 bg-[#2de2e6]" />
                      ALLY
                    </span>
                  )}
                  <span className="flex items-center gap-1 text-[#ff8c6b]">
                    <span className="inline-block w-2 h-2 bg-[#ff8c6b]" />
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
