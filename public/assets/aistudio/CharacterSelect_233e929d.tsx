import { ArrowLeft, Dices, Play } from 'lucide-react';
import { MAP_THEME_IDS, MAP_THEMES } from '../game/arena';
import { getHero, UNIVERSE_GROUPS } from '../game/heroes';
import type { GameModeId, HeroId, MapThemeId, PlayableHeroId } from '../game/types';
import { HeroPortrait } from './HeroPortrait';

interface CharacterSelectProps {
  selectedHero: PlayableHeroId;
  selectedMode: GameModeId;
  selectedMap: MapThemeId | 'random';
  onSelectHero: (id: PlayableHeroId) => void;
  onSelectMode: (mode: GameModeId) => void;
  onSelectMap: (map: MapThemeId | 'random') => void;
  onDropIn: () => void;
  onBack: () => void;
}

const MODE_OPTIONS: { id: GameModeId; label: string; short: string }[] = [
  { id: 'battle_royale', label: 'Battle Royale', short: '10 · Last Standing' },
  { id: 'deathmatch', label: 'Deathmatch', short: 'First to 10 K.O.s' },
  { id: 'king_of_hill', label: 'King of the Hill', short: 'First to 100 Pts' },
];

function StatBar({ label, value, color }: { label: string; value: number; color: string }) {
  const pct = Math.max(10, Math.min(100, value * 10));
  return (
    <div className="flex items-center gap-3">
      <span className="w-12 text-[11px] font-bold uppercase tracking-wider text-slate-300 shrink-0">
        {label}
      </span>
      <div className="flex-1 h-2.5 bg-[#0b0f19] rounded-sm overflow-hidden border border-slate-700">
        <div
          className="h-full transition-all duration-150"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
      <span className="w-6 text-right text-xs font-mono-num font-bold text-white">
        {value}
      </span>
    </div>
  );
}

export function CharacterSelect({
  selectedHero,
  selectedMode,
  selectedMap,
  onSelectHero,
  onSelectMode,
  onSelectMap,
  onDropIn,
  onBack,
}: CharacterSelectProps) {
  const active = getHero(selectedHero);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 bg-[#0b1020]/82">
      <div className="w-full max-w-6xl max-h-[94vh] flex flex-col bg-[#111827] border-[4px] border-[#0b0f19] comic-shadow-lg rounded-2xl overflow-hidden">
        {/* Top bar inside select shell */}
        <div className="flex items-center justify-between gap-4 px-5 py-3 bg-[#0f172a] border-b-[3px] border-[#0b0f19]">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-bold text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 border-2 border-[#0b0f19] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>

          <h1 className="font-display font-extrabold italic text-2xl sm:text-3xl tracking-wide text-white comic-text-stroke-sm">
            Choose Your Fighter
          </h1>

          <div className="text-xs font-semibold text-amber-300 whitespace-nowrap shrink-0 hidden sm:block">
            17 Fighters Ready · 5 Maps
          </div>
        </div>

        {/* Mode & Map Configuration Strip */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-5 py-2.5 bg-[#0b1220] border-b-[3px] border-[#0b0f19]">
          {/* Game Mode selector */}
          <div className="flex items-center gap-2 overflow-x-auto">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 shrink-0 mr-1">
              Mode
            </span>
            {MODE_OPTIONS.map((m) => {
              const activeMode = selectedMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={activeMode}
                  onClick={() => onSelectMode(m.id)}
                  className={`px-3 py-1.5 rounded-lg border-2 text-left transition-colors cursor-pointer shrink-0 ${
                    activeMode
                      ? 'bg-[#facc15] text-[#0b0f19] border-[#0b0f19] comic-shadow-sm'
                      : 'bg-[#162032] text-slate-200 border-[#0b0f19] hover:bg-[#1e293b]'
                  }`}
                >
                  <div className="font-display font-extrabold text-sm leading-none">{m.label}</div>
                  <div
                    className={`text-[10px] font-medium leading-tight mt-0.5 ${
                      activeMode ? 'text-[#0b0f19]/80' : 'text-slate-400'
                    }`}
                  >
                    {m.short}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Procedural Map Theme selector */}
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 shrink-0 mr-1">
              Map
            </span>
            <button
              type="button"
              aria-pressed={selectedMap === 'random'}
              onClick={() => onSelectMap('random')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 text-xs font-bold cursor-pointer shrink-0 ${
                selectedMap === 'random'
                  ? 'bg-white text-[#0b0f19] border-[#0b0f19]'
                  : 'bg-[#162032] text-slate-200 border-[#0b0f19] hover:bg-[#1e293b]'
              }`}
            >
              <Dices className="w-3.5 h-3.5" />
              Random
            </button>
            {MAP_THEME_IDS.map((mid) => {
              const t = MAP_THEMES[mid];
              const isSelected = selectedMap === mid;
              return (
                <button
                  key={mid}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectMap(mid)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border-2 text-xs font-bold cursor-pointer shrink-0 whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#1e293b] text-white border-[#facc15]'
                      : 'bg-[#162032] text-slate-300 border-[#0b0f19] hover:bg-[#1e293b]'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-[#0b0f19] shrink-0"
                    style={{ backgroundColor: t.accent }}
                    aria-hidden="true"
                  />
                  {t.name.split(' ')[0]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main 2-column content */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_330px]">
          {/* Left: Universe-grouped roster grid */}
          <div className="overflow-y-auto roster-scroll p-4 sm:p-5 space-y-5">
            {UNIVERSE_GROUPS.map((group) => (
              <section key={group.id}>
                <div className="flex items-center gap-2.5 mb-2.5">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-xs border border-[#0b0f19]"
                    style={{ backgroundColor: group.accent }}
                    aria-hidden="true"
                  />
                  <h2 className="font-display font-extrabold text-lg uppercase tracking-wider text-white">
                    {group.label}
                  </h2>
                  <span className="text-xs font-medium text-slate-400">
                    {group.heroIds.length} fighters
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-5 gap-2.5">
                  {group.heroIds.map((id: HeroId) => {
                    const hero = getHero(id);
                    const isSelected = hero.id === selectedHero;

                    return (
                      <button
                        key={id}
                        type="button"
                        aria-label={`Select ${hero.name}`}
                        aria-pressed={isSelected}
                        onClick={() => onSelectHero(id as PlayableHeroId)}
                        className={`relative flex flex-col items-center p-2 rounded-xl border-[3px] transition-transform text-left cursor-pointer ${
                          isSelected
                            ? 'bg-[#1e293b] border-[#facc15] comic-shadow-sm -translate-y-0.5'
                            : 'bg-[#162032] border-[#0b0f19] hover:border-slate-500 hover:-translate-y-0.5'
                        }`}
                      >
                        <div
                          className="w-full h-14 rounded-lg flex items-center justify-center mb-1 border-2 border-[#0b0f19]"
                          style={{
                            background: `linear-gradient(145deg, ${hero.palette.primary}38, ${hero.palette.secondary}38)`,
                          }}
                        >
                          <HeroPortrait heroId={id} size={52} />
                        </div>
                        <span className="w-full text-center font-display font-extrabold text-sm leading-tight text-white truncate">
                          {hero.name}
                        </span>
                        <span className="w-full text-center text-[10px] font-medium text-slate-400 truncate mt-0.5">
                          {hero.archetypeLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>

          {/* Right: Selected hero showcase & stat bars */}
          <aside className="flex flex-col justify-between p-4 sm:p-5 bg-[#0f172a] border-t-[3px] lg:border-t-0 lg:border-l-[3px] border-[#0b0f19]">
            <div className="space-y-3.5">
              <div
                className="relative flex flex-col items-center py-3.5 px-3 rounded-xl border-[3px] border-[#0b0f19]"
                style={{
                  background: `linear-gradient(160deg, ${active.palette.primary}55, #111827 75%)`,
                }}
              >
                <HeroPortrait heroId={active.id} size={102} />
                <h2 className="font-display font-extrabold italic text-3xl text-white comic-text-stroke-sm mt-1">
                  {active.name}
                </h2>
                <p className="text-xs font-semibold text-slate-200 mt-0.5">
                  {active.archetypeLabel} · {active.mobilityLabel}
                </p>
              </div>

              <p className="text-xs leading-relaxed text-slate-300">{active.tagline}</p>

              {/* Stat Bars: HP, Speed, Range, Flight */}
              <div className="space-y-2 pt-0.5">
                <StatBar
                  label="HP"
                  value={Math.min(10, Math.round((active.stats.hp / 150) * 10))}
                  color="#22c55e"
                />
                <StatBar label="Speed" value={active.stats.speed} color="#facc15" />
                <StatBar label="Range" value={active.stats.range} color="#38bdf8" />
                <StatBar label="Flight" value={active.stats.flight} color="#a78bfa" />
              </div>

              {/* Abilities summary */}
              <div className="space-y-1.5 pt-2 border-t border-slate-800 text-xs">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-bold text-slate-300">LMB · {active.primary.name}</span>
                  <span className="text-slate-400 text-[11px] text-right">{active.primary.shortDesc}</span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-bold text-sky-300">RMB · {active.ability1.name}</span>
                  <span className="text-slate-400 text-[11px] text-right">{active.ability1.shortDesc}</span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-bold text-violet-300">E · {active.ability2.name}</span>
                  <span className="text-slate-400 text-[11px] text-right">{active.ability2.shortDesc}</span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-bold text-amber-300">Q · {active.ultimate.name}</span>
                  <span className="text-slate-400 text-[11px] text-right">{active.ultimate.shortDesc}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onDropIn();
              }}
              className="mt-4 w-full flex items-center justify-center gap-2 py-3.5 px-6 bg-[#facc15] hover:bg-[#fde047] active:translate-y-0.5 text-[#0b0f19] font-display font-extrabold italic text-2xl tracking-wide border-[3.5px] border-[#0b0f19] comic-shadow rounded-xl cursor-pointer transition-transform focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white"
            >
              <Play className="w-5 h-5 fill-current" />
              Drop Into Arena
            </button>
          </aside>
        </div>
      </div>
    </div>
  );
}
