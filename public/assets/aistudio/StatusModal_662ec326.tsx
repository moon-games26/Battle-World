import { Play, RotateCcw, Users } from 'lucide-react';
import { getMapTheme } from '../game/arena';
import { getHero } from '../game/heroes';
import type { MatchSnapshot } from '../game/types';
import { HeroPortrait } from './HeroPortrait';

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
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#0b1020]/72">
      <div className="w-full max-w-sm p-6 bg-[#111827] border-[4px] border-[#0b0f19] comic-shadow-lg rounded-2xl flex flex-col items-center gap-4">
        <h2 className="font-display font-extrabold italic text-4xl text-white comic-text-stroke-sm">
          Paused
        </h2>

        <div className="w-full flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full flex items-center justify-center gap-2 py-3 bg-[#facc15] hover:bg-[#fde047] text-[#0b0f19] font-display font-extrabold text-xl border-[3px] border-[#0b0f19] comic-shadow-sm rounded-xl cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            Resume
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#1e293b] hover:bg-[#334155] text-white font-display font-bold text-lg border-[3px] border-[#0b0f19] rounded-xl cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Restart Match
          </button>
          <button
            type="button"
            onClick={onSelectFighter}
            className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#1e293b] hover:bg-[#334155] text-white font-display font-bold text-lg border-[3px] border-[#0b0f19] rounded-xl cursor-pointer"
          >
            <Users className="w-4 h-4" />
            Change Fighter
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full py-2 text-sm font-bold text-slate-400 hover:text-white cursor-pointer"
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
}

interface ResultModalProps {
  result: MatchSnapshot;
  onRematch: () => void;
  onSelectFighter: () => void;
}

const MODE_LABELS = {
  battle_royale: 'Battle Royale',
  deathmatch: 'Deathmatch',
  king_of_hill: 'King of the Hill',
} as const;

export function ResultModal({
  result,
  onRematch,
  onSelectFighter,
}: ResultModalProps) {
  const isVictory = result.phase === 'victory';
  const hero = getHero(result.heroId);
  const map = getMapTheme(result.mapTheme);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#0b1020]/78">
      <div className="w-full max-w-md p-6 bg-[#111827] border-[4px] border-[#0b0f19] comic-shadow-lg rounded-2xl flex flex-col items-center text-center gap-4">
        <div className="flex flex-col items-center gap-1">
          <div
            className="px-4 py-1 border-[3px] border-[#0b0f19] rounded-lg font-display font-extrabold italic text-sm tracking-wider"
            style={{ backgroundColor: isVictory ? '#facc15' : '#ef4444', color: isVictory ? '#0b0f19' : '#fff' }}
          >
            #{result.placement} OF {result.totalFighters}
          </div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {MODE_LABELS[result.mode]} · {map.name}
          </span>
        </div>

        <h2 className="font-display font-extrabold italic text-5xl leading-none text-white comic-text-stroke">
          {isVictory ? 'VICTORY!' : result.mode === 'battle_royale' ? 'K.O.!' : 'MATCH OVER'}
        </h2>

        <div className="flex flex-col items-center">
          <HeroPortrait heroId={result.heroId} size={84} />
          <p className="font-display font-bold text-xl text-slate-200 mt-1">{hero.name}</p>
        </div>

        <div className="w-full grid grid-cols-3 gap-2.5 pt-1">
          <div className="p-2.5 bg-[#0f172a] border-2 border-[#0b0f19] rounded-xl">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {result.mode === 'king_of_hill' ? 'Hill Pts' : 'K.O.s'}
            </div>
            <div className="font-display font-extrabold text-2xl text-[#facc15] font-mono-num">
              {result.mode === 'king_of_hill' ? result.hillScore : result.kills}
            </div>
          </div>
          <div className="p-2.5 bg-[#0f172a] border-2 border-[#0b0f19] rounded-xl">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Damage
            </div>
            <div className="font-display font-extrabold text-2xl text-white font-mono-num">
              {result.damageDealt}
            </div>
          </div>
          <div className="p-2.5 bg-[#0f172a] border-2 border-[#0b0f19] rounded-xl">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Time
            </div>
            <div className="font-display font-extrabold text-2xl text-sky-300 font-mono-num">
              {result.survivalTime}s
            </div>
          </div>
        </div>

        <div className="w-full flex flex-col sm:flex-row gap-2.5 pt-2">
          <button
            type="button"
            data-start="true"
            onClick={onRematch}
            className="flex-1 flex items-center justify-center gap-2 py-3 bg-[#facc15] hover:bg-[#fde047] text-[#0b0f19] font-display font-extrabold italic text-2xl border-[3.5px] border-[#0b0f19] comic-shadow-sm rounded-xl cursor-pointer"
          >
            <RotateCcw className="w-5 h-5 stroke-[2.8]" />
            Rematch
          </button>
          <button
            type="button"
            onClick={onSelectFighter}
            className="px-5 py-3 bg-[#1e293b] hover:bg-[#334155] text-white font-display font-bold text-lg border-[3px] border-[#0b0f19] rounded-xl cursor-pointer whitespace-nowrap"
          >
            Fighters
          </button>
        </div>
      </div>
    </div>
  );
}
