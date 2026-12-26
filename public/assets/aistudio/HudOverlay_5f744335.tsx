import { Pause, Volume2, VolumeX } from 'lucide-react';
import { getMapTheme } from '../game/arena';
import { getHero } from '../game/heroes';
import type { InputMode } from '../game/input';
import type { HudSnapshot } from '../game/types';

interface HudOverlayProps {
  hud: HudSnapshot;
  muted: boolean;
  inputMode: InputMode;
  onToggleMute: () => void;
  onPause: () => void;
}

function SkillIcon({ kind, color }: { kind: 'offense' | 'utility' | 'ult'; color: string }) {
  if (kind === 'offense') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M13 2L4 14H11L10 22L20 10H13L13 2Z"
          fill={color}
          stroke="#0b0f19"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === 'utility') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 2L20 5.5V12C20 16.8 16.5 20.5 12 22C7.5 20.5 4 16.8 4 12V5.5L12 2Z"
          fill={color}
          stroke="#0b0f19"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M12 7V15M8 11H16"
          stroke="#0b0f19"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 1.8L14.8 8.3L22 9L16.5 13.7L18.2 20.8L12 17L5.8 20.8L7.5 13.7L2 9L9.2 8.3L12 1.8Z"
        fill={color}
        stroke="#0b0f19"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function AbilitySlot({
  keyLabel,
  name,
  cd,
  maxCd,
  accent,
  iconKind,
  disabled,
}: {
  keyLabel: string;
  name: string;
  cd: number;
  maxCd: number;
  accent: string;
  iconKind: 'offense' | 'utility';
  disabled?: boolean;
}) {
  const ready = cd <= 0 && !disabled;
  const pct = maxCd > 0 ? Math.min(100, (cd / maxCd) * 100) : 0;

  return (
    <div
      className={`relative w-[70px] h-[68px] comic-skew rounded-lg border-[3px] border-[#0b0f19] comic-shadow-sm flex flex-col items-center justify-center overflow-hidden ${
        ready ? 'bg-[#1e293b]' : 'bg-[#0b1120]'
      }`}
    >
      {/* Top glossy specular bar */}
      <div
        className="absolute top-0 left-0 right-0 h-2 bg-white/10 pointer-events-none"
        aria-hidden="true"
      />
      {/* Cooldown curtain */}
      {cd > 0 && (
        <div
          className="absolute bottom-0 left-0 right-0 bg-black/72"
          style={{ height: `${pct}%` }}
        />
      )}
      <div className="relative z-10 comic-unskew flex flex-col items-center justify-center w-full px-1">
        <div className="flex items-center justify-between w-full px-0.5 mb-0.5">
          <span
            className="text-[9px] font-mono-num font-bold leading-none"
            style={{ color: ready ? accent : '#64748b' }}
          >
            {keyLabel}
          </span>
        </div>
        <div className={ready ? 'opacity-100' : 'opacity-45'}>
          <SkillIcon kind={iconKind} color={ready ? accent : '#64748b'} />
        </div>
        <span className="mt-0.5 text-[10px] font-extrabold uppercase tracking-tight text-white leading-none text-center truncate w-full">
          {disabled ? 'EMP' : cd > 0 ? `${cd.toFixed(1)}s` : name}
        </span>
      </div>
      <div
        className="absolute bottom-0 left-0 right-0 h-1"
        style={{ backgroundColor: ready ? accent : 'transparent' }}
      />
    </div>
  );
}

function UltSlot({
  keyLabel,
  charge,
  disabled,
}: {
  keyLabel: string;
  charge: number;
  disabled?: boolean;
}) {
  const ready = charge >= 100 && !disabled;

  return (
    <div
      className={`relative w-[74px] h-[68px] comic-skew rounded-lg border-[3px] comic-shadow-sm flex flex-col items-center justify-center overflow-hidden ${
        ready ? 'bg-[#422006] border-[#facc15]' : 'bg-[#0b1120] border-[#0b0f19]'
      }`}
    >
      {/* Rising charge fill */}
      <div
        className="absolute bottom-0 left-0 right-0 transition-all duration-100"
        style={{
          height: `${Math.min(100, charge)}%`,
          backgroundColor: ready ? '#facc15' : 'rgba(250, 204, 21, 0.28)',
        }}
      />
      <div
        className="absolute top-0 left-0 right-0 h-2 bg-white/15 pointer-events-none"
        aria-hidden="true"
      />
      <div className="relative z-10 comic-unskew flex flex-col items-center justify-center w-full px-1">
        <span
          className={`self-start ml-0.5 text-[9px] font-mono-num font-bold leading-none ${
            ready ? 'text-[#0b0f19]' : 'text-amber-300'
          }`}
        >
          {keyLabel}
        </span>
        <SkillIcon kind="ult" color={ready ? '#ffffff' : '#facc15'} />
        <span
          className={`mt-0.5 text-[10px] font-display font-extrabold not-italic tracking-wide leading-none ${
            ready ? 'text-[#0b0f19]' : 'text-white'
          }`}
        >
          {disabled ? 'EMP' : ready ? 'READY' : `${charge}%`}
        </span>
      </div>
    </div>
  );
}

export function HudOverlay({
  hud,
  muted,
  inputMode,
  onToggleMute,
  onPause,
}: HudOverlayProps) {
  const p = hud.player;
  const hero = p ? getHero(p.heroId) : null;
  const theme = getMapTheme(hud.mapTheme);
  const isPad = inputMode === 'gamepad';

  // Minimap coordinate scaling
  const mapW = 156;
  const mapH = 88;
  const sx = mapW / hud.minimap.w;
  const sy = mapH / hud.minimap.h;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3.5 sm:p-4">
      {/* TOP ROW: Alive/Storm (left) + Utility/KillFeed (right) */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-left angled comic match telemetry */}
        <div className="flex flex-col gap-1.5">
          <div className="relative comic-skew px-4 py-2 bg-[#0b1120]/94 border-[3px] border-[#0b0f19] comic-shadow-sm rounded-lg overflow-hidden">
            <div
              className="absolute top-0 left-0 right-0 h-1.5"
              style={{ backgroundColor: theme.accent }}
              aria-hidden="true"
            />
            <div className="comic-unskew flex items-center gap-3.5">
              {hud.mode === 'battle_royale' ? (
                <>
                  <div className="flex flex-col leading-none">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      Alive
                    </span>
                    <span className="font-display font-extrabold italic text-2xl text-[#facc15] font-mono-num leading-tight">
                      {hud.aliveCount}
                      <span className="text-slate-400 text-base">/{hud.totalFighters}</span>
                    </span>
                  </div>
                  <div className="w-0.5 h-7 bg-slate-700" aria-hidden="true" />
                  <div className="flex flex-col leading-none">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      K.O.s
                    </span>
                    <span className="font-display font-extrabold italic text-2xl text-white font-mono-num leading-tight">
                      {p?.kills ?? 0}
                    </span>
                  </div>
                  <div className="w-0.5 h-7 bg-slate-700" aria-hidden="true" />
                  <div className="flex flex-col leading-none">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-400">
                      {hud.stormShrinking ? 'Closing' : `Ring ${hud.stormPhase}`}
                    </span>
                    <span className="font-display font-extrabold italic text-xl text-white font-mono-num leading-tight">
                      {hud.stormShrinking ? '!' : `${Math.ceil(hud.stormTimer)}s`}
                    </span>
                  </div>
                </>
              ) : hud.mode === 'deathmatch' ? (
                <>
                  <div className="flex flex-col leading-none">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      K.O.s
                    </span>
                    <span className="font-display font-extrabold italic text-2xl text-[#facc15] font-mono-num leading-tight">
                      {p?.kills ?? 0}
                      <span className="text-slate-400 text-base">/{hud.targetScore}</span>
                    </span>
                  </div>
                  <div className="w-0.5 h-7 bg-slate-700" aria-hidden="true" />
                  <div className="flex flex-col leading-none">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                      Deathmatch
                    </span>
                    <span className="font-display font-extrabold italic text-xl text-white font-mono-num leading-tight">
                      {Math.floor(hud.timeRemaining / 60)}:
                      {String(Math.floor(hud.timeRemaining % 60)).padStart(2, '0')}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex flex-col leading-none">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
                      Your Pts
                    </span>
                    <span className="font-display font-extrabold italic text-2xl text-[#facc15] font-mono-num leading-tight">
                      {p?.hillScore ?? 0}
                      <span className="text-slate-400 text-base">/{hud.targetScore}</span>
                    </span>
                  </div>
                  <div className="w-0.5 h-7 bg-slate-700" aria-hidden="true" />
                  <div className="flex flex-col leading-none">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      Lead
                    </span>
                    <span className="font-display font-extrabold italic text-xl text-white font-mono-num leading-tight">
                      {hud.hillScoreLeader}
                    </span>
                  </div>
                  <div className="w-0.5 h-7 bg-slate-700" aria-hidden="true" />
                  <div className="flex flex-col leading-none">
                    <span
                      className={`text-[10px] font-extrabold uppercase tracking-wider ${
                        hud.hillContested ? 'text-rose-400' : 'text-amber-300'
                      }`}
                    >
                      {hud.hillContested ? 'Contested' : 'Zone Shift'}
                    </span>
                    <span className="font-display font-extrabold italic text-xl text-white font-mono-num leading-tight">
                      {Math.ceil(hud.hillTimer)}s
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
          <span className="px-1.5 text-[11px] font-extrabold uppercase tracking-wider text-white/95 comic-text-stroke-sm">
            {hud.mapName}
          </span>
        </div>

        {/* Top-right utility buttons + angled kill feed */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-10 h-10 comic-skew flex items-center justify-center bg-[#0b1120]/94 hover:bg-[#1e293b] text-white border-[3px] border-[#0b0f19] comic-shadow-sm rounded-lg cursor-pointer"
            >
              <span className="comic-unskew">
                {muted ? <VolumeX className="w-4.5 h-4.5" /> : <Volume2 className="w-4.5 h-4.5" />}
              </span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause game"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="w-10 h-10 comic-skew flex items-center justify-center bg-[#0b1120]/94 hover:bg-[#1e293b] text-white border-[3px] border-[#0b0f19] comic-shadow-sm rounded-lg cursor-pointer"
            >
              <span className="comic-unskew">
                <Pause className="w-4.5 h-4.5" />
              </span>
            </button>
          </div>

          {hud.killFeed.length > 0 && (
            <div className="flex flex-col items-end gap-1 mt-1">
              {hud.killFeed.map((kf) => (
                <div
                  key={kf.id}
                  className="comic-skew px-3 py-1 bg-[#0b1120]/90 border-2 border-[#0b0f19] comic-shadow-sm rounded-md text-[11px] font-bold text-white whitespace-nowrap"
                >
                  <div className="comic-unskew">
                    <span className="text-[#fde047]">{kf.killerName}</span>
                    <span className="text-slate-400 mx-1.5 font-extrabold">K.O.</span>
                    <span className="text-rose-300">{kf.victimName}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Storm warning alert banner (only when actually outside ring) */}
      {hud.stormActive && hud.inStorm && (
        <div className="self-center comic-skew px-5 py-1.5 bg-red-600 border-[3px] border-[#0b0f19] comic-shadow-sm rounded-lg">
          <span className="block comic-unskew text-sm font-display font-extrabold italic tracking-wider text-white">
            OUTSIDE SAFE ZONE — MOVE INWARD
          </span>
        </div>
      )}

      {/* Respawn countdown banner (Deathmatch / King of the Hill) */}
      {p && !p.alive && p.respawnTimer > 0 && (
        <div className="self-center comic-skew px-7 py-2.5 bg-[#0b1120]/94 border-[3px] border-[#facc15] comic-shadow rounded-xl text-center">
          <div className="comic-unskew">
            <div className="text-[11px] font-extrabold uppercase tracking-widest text-slate-300">
              K.O.! Respawning In
            </div>
            <div className="font-display font-extrabold italic text-4xl text-[#facc15] font-mono-num leading-none mt-0.5">
              {p.respawnTimer.toFixed(1)}s
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM ROW: Fighter Vitals + Abilities (left) & Minimap (right) */}
      <div className="flex items-end justify-between gap-4">
        {p && hero && (
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            {/* Angled HP / Fuel / Ult Plate */}
            <div className="relative w-64 p-3 comic-skew bg-[#0b1120]/94 border-[3px] border-[#0b0f19] comic-shadow-sm rounded-xl overflow-hidden">
              <div
                className="absolute top-0 left-0 right-0 h-1.5"
                style={{ backgroundColor: hero.palette.primary }}
                aria-hidden="true"
              />
              <div className="comic-unskew space-y-2">
                <div className="flex items-baseline justify-between leading-none">
                  <span className="font-display font-extrabold italic uppercase text-xl text-white">
                    {hero.name}
                  </span>
                  <span className="font-mono-num text-sm font-bold text-white">
                    {p.hp}
                    {p.shieldHp > 0 && <span className="text-sky-300"> +{p.shieldHp}</span>}
                    <span className="text-slate-400">/{p.maxHp}</span>
                  </span>
                </div>

                {/* HP Bar with trailing ghost damage bar & glossy top edge */}
                <div className="relative h-4 bg-[#020617] rounded-xs overflow-hidden border-2 border-[#0b0f19]">
                  <div
                    className="absolute inset-y-0 left-0 bg-amber-200 transition-all duration-150"
                    style={{ width: `${(p.displayHp / p.maxHp) * 100}%` }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 transition-all duration-75"
                    style={{
                      width: `${(p.hp / p.maxHp) * 100}%`,
                      backgroundColor: p.hp < p.maxHp * 0.3 ? '#ef4444' : '#22c55e',
                    }}
                  />
                  <div
                    className="absolute top-0 left-0 right-0 h-1 bg-white/30 pointer-events-none"
                    aria-hidden="true"
                  />
                </div>

                {/* Flight / Stamina gauge */}
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300 w-9 shrink-0">
                    Fuel
                  </span>
                  <div className="flex-1 h-2 bg-[#020617] rounded-xs overflow-hidden border border-slate-700">
                    <div
                      className="h-full bg-sky-400"
                      style={{ width: `${(p.stamina / p.maxStamina) * 100}%` }}
                    />
                  </div>
                </div>

                {/* Ultimate Charge Gauge */}
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 w-9 shrink-0">
                    Ult
                  </span>
                  <div className="flex-1 h-2.5 bg-[#020617] rounded-xs overflow-hidden border border-slate-700">
                    <div
                      className={`h-full ${p.ultCharge >= 100 ? 'bg-amber-300' : 'bg-amber-500'}`}
                      style={{ width: `${p.ultCharge}%` }}
                    />
                  </div>
                  <span className="font-mono-num text-[11px] font-bold text-amber-300 w-8 text-right">
                    {p.ultCharge}%
                  </span>
                </div>
              </div>
            </div>

            {/* Ability icon slots with angled comic silhouettes */}
            <div className="flex items-center gap-2">
              <AbilitySlot
                keyLabel={isPad ? 'RB' : 'RMB'}
                name={hero.ability1.name.replace('Micro-', '').split(' ')[0]}
                cd={p.ability1Cd}
                maxCd={p.ability1MaxCd}
                accent="#38bdf8"
                iconKind="offense"
                disabled={p.empTimer > 0}
              />
              <AbilitySlot
                keyLabel={isPad ? 'LB' : 'E'}
                name={hero.ability2.name.replace('Energy ', '').split(' ')[0]}
                cd={p.ability2Cd}
                maxCd={p.ability2MaxCd}
                accent="#a78bfa"
                iconKind="utility"
                disabled={p.empTimer > 0}
              />
              <UltSlot
                keyLabel={isPad ? 'Y' : 'Q'}
                charge={p.ultCharge}
                disabled={p.empTimer > 0}
              />
            </div>
          </div>
        )}

        {/* Bottom-right Theme-Accented Minimap */}
        <div className="hidden sm:flex flex-col items-end gap-1">
          <div
            className="rounded-xl border-[3px] border-[#0b0f19] comic-shadow-sm overflow-hidden bg-[#0b1120]"
            style={{ boxShadow: `2px 2px 0 #0b0f19, 0 0 0 1px ${theme.accent}66` }}
          >
            <svg
              width={mapW}
              height={mapH}
              viewBox={`0 0 ${mapW} ${mapH}`}
              className="block"
              aria-label="Arena minimap"
            >
              {/* Atmospheric backdrop band */}
              <rect x="0" y="0" width={mapW} height={mapH} fill="#0b1120" />
              <rect
                x="0"
                y={mapH * 0.68}
                width={mapW}
                height={mapH * 0.32}
                fill="#1e293b"
              />
              {/* Dynamic procedural arena platforms */}
              {hud.minimap.platforms.map((pl, idx) => (
                <rect
                  key={idx}
                  x={pl.x * sx}
                  y={pl.y * sy}
                  width={Math.max(2, pl.w * sx)}
                  height={Math.max(1.8, pl.h * sy)}
                  fill={theme.accent}
                  opacity="0.72"
                />
              ))}

              {/* King of the Hill zone beacon */}
              {hud.minimap.hillActive && (
                <circle
                  cx={hud.minimap.hillX * sx}
                  cy={hud.minimap.hillY * sy}
                  r={Math.max(4, hud.minimap.hillR * sx)}
                  fill="rgba(250, 204, 21, 0.25)"
                  stroke={hud.hillContested ? '#ef4444' : '#22c55e'}
                  strokeWidth="1.8"
                />
              )}

              {/* Next safe target ring (BR only) */}
              {hud.minimap.stormActive && (
                <>
                  <circle
                    cx={hud.minimap.targetCx * sx}
                    cy={hud.minimap.targetCy * sy}
                    r={hud.minimap.targetR * sx}
                    fill="none"
                    stroke="rgba(255,255,255,0.4)"
                    strokeWidth="1"
                    strokeDasharray="3 2"
                  />
                  <circle
                    cx={hud.minimap.stormCx * sx}
                    cy={hud.minimap.stormCy * sy}
                    r={hud.minimap.stormR * sx}
                    fill="none"
                    stroke="#ef4444"
                    strokeWidth="2"
                  />
                </>
              )}

              {/* Fighter dots */}
              {hud.minimap.fighters.map((mf, i) =>
                mf.alive ? (
                  <circle
                    key={i}
                    cx={mf.x * sx}
                    cy={mf.y * sy}
                    r={mf.isPlayer ? 4 : 2.3}
                    fill={mf.isPlayer ? '#facc15' : '#f87171'}
                    stroke="#0b0f19"
                    strokeWidth="1"
                  />
                ) : null
              )}
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
