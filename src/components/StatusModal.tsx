import { ArrowDownRight, ArrowUpRight, Play, RotateCcw, Trophy, Users } from 'lucide-react';
import { getMapTheme } from '../game/arena';
import { getHero } from '../game/heroes';
import type { RpBreakdown } from '../game/ranks';
import type { MatchSnapshot } from '../game/types';
import { HeroPortrait } from './HeroPortrait';
import { RankBadge } from './RankBadge';

function PixelCorners({ color = '#f4c842' }: { color?: string }) {
  return (
    <>
      <span className="pointer-events-none absolute -top-px -left-px w-2 h-2 border-t-2 border-l-2" style={{ borderColor: color }} aria-hidden="true" />
      <span className="pointer-events-none absolute -top-px -right-px w-2 h-2 border-t-2 border-r-2" style={{ borderColor: color }} aria-hidden="true" />
      <span className="pointer-events-none absolute -bottom-px -left-px w-2 h-2 border-b-2 border-l-2" style={{ borderColor: color }} aria-hidden="true" />
      <span className="pointer-events-none absolute -bottom-px -right-px w-2 h-2 border-b-2 border-r-2" style={{ borderColor: color }} aria-hidden="true" />
    </>
  );
}

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onSelectFighter: () => void;
  onTitle: () => void;
}

export function PauseModal({
  onResume,
  onRestart,
  onSelectFighter,
  onTitle,
}: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4 bg-[#0e0817]/82">
      <div className="relative w-full max-w-sm max-h-[92dvh] overflow-y-auto roster-scroll p-5 bg-[#0e0817] border border-[#2de2e6] flex flex-col items-center gap-4">
        <PixelCorners color="#f4c842" />
        <h2 className="font-display font-bold uppercase text-3xl sm:text-4xl text-[#eef2f6] pixel-hud-stroke">
          Paused
        </h2>

        <div className="w-full flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="w-full flex items-center justify-center gap-2 py-3 arcade-cta font-display font-bold uppercase text-lg tracking-wider cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Resume
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#140c21] hover:bg-[#1b334f] text-[#eef2f6] font-display font-bold uppercase text-sm border border-[#3c3a54] hover:border-[#2de2e6] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Restart Match
          </button>
          <button
            type="button"
            onClick={onSelectFighter}
            className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#140c21] hover:bg-[#1b334f] text-[#eef2f6] font-display font-bold uppercase text-sm border border-[#3c3a54] hover:border-[#2de2e6] cursor-pointer"
          >
            <Users className="w-4 h-4" />
            Change Fighter
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full py-2 font-mono-num text-xs font-bold uppercase tracking-wider text-[#8b88a8] hover:text-[#f4c842] cursor-pointer"
          >
            Return to Lobby
          </button>
        </div>
      </div>
    </div>
  );
}

interface ResultModalProps {
  result: MatchSnapshot;
  rpBreakdown?: RpBreakdown | null;
  lobbyRankLabel?: string;
  onRematch: () => void;
  onSelectFighter: () => void;
  onViewRank?: () => void;
}

const MODE_LABELS = {
  ffa: 'Free-For-All',
  tdm: 'Team Deathmatch 3v3',
  core: 'Energy Core',
  boss: 'Boss Raid',
} as const;

export function ResultModal({
  result,
  rpBreakdown,
  lobbyRankLabel,
  onRematch,
  onSelectFighter,
  onViewRank,
}: ResultModalProps) {
  const isVictory = result.phase === 'victory';
  const hero = getHero(result.heroId);
  const map = getMapTheme(result.mapTheme);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4 bg-[#0e0817]/86">
      <div className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto roster-scroll p-4 sm:p-5 bg-[#0e0817] border border-[#2de2e6] flex flex-col items-center text-center gap-3">
        <PixelCorners color={isVictory ? '#f4c842' : '#ff8c6b'} />
        <div className="font-mono-num text-[10px] font-bold uppercase tracking-wider text-[#8b88a8] flex items-center gap-1.5 flex-wrap justify-center">
          <span>{MODE_LABELS[result.mode]}</span>
          <span>·</span>
          <span>{map.name}</span>
          {lobbyRankLabel && (
            <>
              <span>·</span>
              <span className="text-[#f4c842]">{lobbyRankLabel} Lobby</span>
            </>
          )}
        </div>

        <h2
          className={`font-display font-bold uppercase text-4xl sm:text-5xl leading-none pixel-hud-stroke ${
            isVictory ? 'text-[#f4c842]' : 'text-[#ff8c6b]'
          }`}
        >
          {isVictory ? 'VICTORY!' : 'DEFEAT'}
        </h2>

        <p className="font-pixel-body text-sm text-[#eef2f6]">{result.winnerLabel}</p>

        <div className="flex flex-col items-center">
          <HeroPortrait heroId={result.heroId} size={72} animated />
          <p className="font-display font-bold uppercase text-lg sm:text-xl text-[#eef2f6] mt-1">
            {hero.name}
          </p>
        </div>

        <div className="w-full grid grid-cols-3 gap-2 pt-1">
          <div className="p-2.5 bg-[#140c21] border border-[#3c3a54]">
            <div className="font-mono-num text-[9px] font-bold uppercase tracking-wider text-[#8b88a8]">
              {result.mode === 'core' ? 'Core Pts' : result.mode === 'boss' ? 'Wave' : 'KOs'}
            </div>
            <div className="font-mono-num text-2xl text-[#f4c842]">
              {result.mode === 'core'
                ? result.coreScore
                : result.mode === 'boss'
                  ? result.waveReached
                  : result.kills}
            </div>
          </div>
          <div className="p-2.5 bg-[#140c21] border border-[#3c3a54]">
            <div className="font-mono-num text-[9px] font-bold uppercase tracking-wider text-[#8b88a8]">
              Damage
            </div>
            <div className="font-mono-num text-2xl text-[#eef2f6]">{result.damageDealt}</div>
          </div>
          <div className="p-2.5 bg-[#140c21] border border-[#3c3a54]">
            <div className="font-mono-num text-[9px] font-bold uppercase tracking-wider text-[#8b88a8]">
              Time
            </div>
            <div className="font-mono-num text-2xl text-[#2de2e6]">{result.survivalTime}s</div>
          </div>
        </div>

        {rpBreakdown && (
          <div
            className="w-full p-3 bg-[#140c21] border text-left space-y-2"
            style={{
              borderColor: rpBreakdown.promoted
                ? '#f4c842'
                : rpBreakdown.demoted
                  ? '#ff8c6b'
                  : rpBreakdown.newRank.tierDef.primary,
            }}
          >
            {rpBreakdown.promoted && (
              <div className="px-2 py-1 bg-[#f4c842] text-[#0e0817] font-display font-bold uppercase text-xs text-center flex items-center justify-center gap-1 tracking-wider">
                <Trophy className="w-3.5 h-3.5" />
                PROMOTED TO {rpBreakdown.newRank.label}!
              </div>
            )}
            {rpBreakdown.demoted && (
              <div className="px-2 py-1 bg-[#ff8c6b] text-[#0e0817] font-display font-bold uppercase text-xs text-center tracking-wider">
                Demoted to {rpBreakdown.newRank.label}
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <RankBadge
                  tier={rpBreakdown.newRank.tier}
                  divisionRoman={rpBreakdown.newRank.divisionRoman}
                  size={44}
                />
                <div className="min-w-0">
                  <div
                    className="font-display font-bold uppercase text-lg leading-none truncate"
                    style={{ color: rpBreakdown.newRank.tierDef.primary }}
                  >
                    {rpBreakdown.newRank.label}
                  </div>
                  <div className="font-mono-num text-[11px] text-[#eef2f6] mt-0.5">
                    {rpBreakdown.newRp.toLocaleString()} RP
                  </div>
                </div>
              </div>
              <div
                className={`flex items-center gap-0.5 font-mono-num text-xl font-extrabold shrink-0 ${
                  rpBreakdown.delta >= 0 ? 'text-[#4de6c5]' : 'text-[#ff8c6b]'
                }`}
              >
                {rpBreakdown.delta >= 0 ? (
                  <ArrowUpRight className="w-5 h-5" />
                ) : (
                  <ArrowDownRight className="w-5 h-5" />
                )}
                {rpBreakdown.delta >= 0 ? `+${rpBreakdown.delta}` : rpBreakdown.delta} RP
              </div>
            </div>

            {/* Division Progress Bar */}
            <div className="space-y-1">
              <div className="h-2 bg-[#0e0817] border border-[#3c3a54] overflow-hidden">
                <div
                  className="h-full transition-all duration-700 ease-out"
                  style={{
                    width: `${Math.max(4, rpBreakdown.newRank.progressPct)}%`,
                    backgroundColor: rpBreakdown.newRank.tierDef.primary,
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[9px] font-mono-num text-[#8b88a8]">
                <span>
                  {rpBreakdown.newRank.isMaxTier
                    ? 'MAX TIER'
                    : `${rpBreakdown.newRank.rpToNext} RP to next`}
                </span>
                <span>{rpBreakdown.newRank.progressPct}%</span>
              </div>
            </div>

            {/* RP Breakdown Grid */}
            <div className="grid grid-cols-3 gap-1.5 pt-1 text-[10px]">
              {[
                { label: 'Placement', val: rpBreakdown.placementRp, sign: '+' },
                { label: 'KOs', val: rpBreakdown.koRp, sign: '+' },
                { label: 'Damage', val: rpBreakdown.damageRp, sign: '+' },
                ...(rpBreakdown.objectiveRp > 0
                  ? [{ label: 'Objective', val: rpBreakdown.objectiveRp, sign: '+' }]
                  : []),
                ...(rpBreakdown.streakRp > 0
                  ? [{ label: 'Streak', val: rpBreakdown.streakRp, sign: '+' }]
                  : []),
                {
                  label: 'Entry Fee',
                  val: rpBreakdown.entryFee,
                  sign: rpBreakdown.entryFee > 0 ? '-' : '',
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="px-2 py-1 bg-[#0e0817] border border-[#3c3a54] flex items-center justify-between gap-1"
                >
                  <span className="text-[#8b88a8] truncate">{item.label}</span>
                  <span
                    className={`font-mono-num font-bold shrink-0 ${
                      item.sign === '-' ? 'text-[#ff8c6b]' : 'text-[#4de6c5]'
                    }`}
                  >
                    {item.sign}
                    {item.val}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="w-full flex flex-col sm:flex-row gap-2 pt-1">
          <button
            type="button"
            data-start="true"
            onClick={onRematch}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 arcade-cta font-display font-bold uppercase text-lg tracking-wider cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 stroke-[2.5]" />
            Rematch
          </button>
          <button
            type="button"
            onClick={onSelectFighter}
            className="px-4 py-2.5 bg-[#140c21] hover:bg-[#1b334f] text-[#eef2f6] font-display font-bold uppercase text-sm border border-[#3c3a54] hover:border-[#2de2e6] cursor-pointer whitespace-nowrap"
          >
            Fighters
          </button>
          {onViewRank && (
            <button
              type="button"
              onClick={onViewRank}
              className="px-3.5 py-2.5 bg-[#140c21] hover:bg-[#1b334f] text-[#f4c842] font-display font-bold uppercase text-sm border border-[#3c3a54] hover:border-[#f4c842] cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <Trophy className="w-4 h-4" />
              Rank
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
