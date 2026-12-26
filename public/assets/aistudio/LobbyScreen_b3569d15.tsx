import { useMemo, useState } from 'react';
import {
  Crown,
  Dices,
  Flame,
  Map as MapIcon,
  Play,
  Shield,
  Shuffle,
  Skull,
  Sparkles,
  Swords,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  createArena,
  getMapTheme,
  MAP_THEME_IDS,
  MAP_THEMES,
} from '../game/arena';
import { getHero, HERO_REGISTRY, PLAYABLE_HERO_IDS, UNIVERSE_GROUPS } from '../game/heroes';
import type { InputMode } from '../game/input';
import type { GameModeId, MapThemeId, PlayableHeroId, Universe } from '../game/types';
import { BiomeArtCanvas } from './BiomeArtCanvas';
import { HeroPortrait } from './HeroPortrait';
import { HeroStage } from './HeroStage';

export type LobbyTab = 'play' | 'fighters' | 'arenas';

interface LobbyScreenProps {
  tab: LobbyTab;
  selectedHero: PlayableHeroId;
  selectedMode: GameModeId;
  selectedMap: MapThemeId | 'random';
  mapSeed: number;
  bestKills: number;
  muted: boolean;
  inputMode: InputMode;
  onChangeTab: (tab: LobbyTab) => void;
  onSelectHero: (heroId: PlayableHeroId) => void;
  onSelectMode: (mode: GameModeId) => void;
  onSelectMap: (map: MapThemeId | 'random') => void;
  onChangeSeed: (seed: number) => void;
  onRerollSeed: () => void;
  onToggleMute: () => void;
  onPlay: (heroId?: PlayableHeroId) => void;
}

const MODE_OPTIONS: {
  id: GameModeId;
  label: string;
  shortDesc: string;
  players: string;
  icon: typeof Flame;
  accent: string;
}[] = [
  {
    id: 'battle_royale',
    label: 'Battle Royale',
    shortDesc: 'Shrinking energy storm. Last fighter standing.',
    players: '10 Fighters',
    icon: Flame,
    accent: '#ef4444',
  },
  {
    id: 'deathmatch',
    label: 'Deathmatch',
    shortDesc: 'Instant respawns. First to 10 K.O.s wins.',
    players: '8 Fighters',
    icon: Skull,
    accent: '#38bdf8',
  },
  {
    id: 'king_of_hill',
    label: 'King of the Hill',
    shortDesc: 'Hold shifting zones to hit 100 pts first.',
    players: '8 Fighters',
    icon: Crown,
    accent: '#22c55e',
  },
];

const UNIVERSE_FILTERS: { id: 'all' | Universe; label: string; accent: string }[] = [
  { id: 'all', label: `All (${PLAYABLE_HERO_IDS.length})`, accent: '#facc15' },
  ...UNIVERSE_GROUPS.map((g) => ({
    id: g.id,
    label: `${g.label} (${g.heroIds.length})`,
    accent: g.accent,
  })),
];

function StatBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="w-14 text-[11px] font-bold uppercase tracking-wider text-slate-300 shrink-0">
        {label}
      </span>
      <div className="flex-1 h-2.5 bg-[#020617] border-2 border-[#0b0f19] rounded-xs overflow-hidden">
        <div
          className="h-full transition-all duration-200"
          style={{ width: `${Math.min(100, value * 10)}%`, backgroundColor: color }}
        />
      </div>
      <span className="w-6 text-right font-mono-num text-[11px] font-bold text-white">
        {value}
      </span>
    </div>
  );
}

function ProceduralMinimapPreview({ themeId, seed }: { themeId: MapThemeId; seed: number }) {
  const theme = getMapTheme(themeId);
  const arena = useMemo(() => createArena(themeId, seed), [themeId, seed]);
  const w = 236;
  const h = 112;
  const sx = w / ARENA_WIDTH;
  const sy = h / ARENA_HEIGHT;

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="bg-[#020617] border-[3px] border-[#0b0f19] comic-shadow-sm rounded-[2px] overflow-hidden shrink-0"
      aria-label={`Procedural arena layout preview for ${theme.name} seed ${seed}`}
    >
      {/* Ambient sky gradient */}
      <defs>
        <linearGradient id={`preview-grad-${themeId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={theme.skyStops[0]} stopOpacity="0.85" />
          <stop offset="100%" stopColor={theme.skyStops[2]} stopOpacity="0.35" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width={w} height={h} fill={`url(#preview-grad-${themeId})`} />

      {/* Platforms */}
      {arena.platforms.map((pl) => (
        <rect
          key={pl.id}
          x={pl.x * sx}
          y={pl.y * sy}
          width={Math.max(2, pl.w * sx)}
          height={Math.max(2, pl.h * sy)}
          fill={pl.theme === 'cave' ? '#1e293b' : pl.theme === 'temple' ? theme.templeTop : theme.islandTop}
          stroke="#0b0f19"
          strokeWidth="0.8"
        />
      ))}

      {/* Jump pads */}
      {arena.jumpPads.map((jp) => (
        <rect
          key={jp.id}
          x={jp.x * sx}
          y={jp.y * sy - 1.5}
          width={Math.max(3, jp.w * sx)}
          height={2.5}
          fill="#22c55e"
        />
      ))}

      {/* Spawn points */}
      {arena.spawnPoints.slice(0, 10).map((sp, i) => (
        <circle
          key={i}
          cx={sp.x * sx}
          cy={sp.y * sy}
          r={i === 0 ? 3.2 : 1.9}
          fill={i === 0 ? '#facc15' : '#f8fafc'}
          stroke="#0b0f19"
          strokeWidth="0.8"
        />
      ))}
    </svg>
  );
}

function LogoEmblem() {
  return (
    <div className="flex items-center gap-2.5 select-none shrink-0">
      <svg
        width="36"
        height="36"
        viewBox="0 0 36 36"
        fill="none"
        className="shrink-0"
        aria-hidden="true"
      >
        <path
          d="M18 2L32 9L29 27L18 34L7 27L4 9L18 2Z"
          fill="#facc15"
          stroke="#0b0f19"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M20.5 7L11 20H18L15.5 29L25 16H18L20.5 7Z"
          fill="#dc2626"
          stroke="#0b0f19"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      </svg>
      <div className="flex items-baseline gap-1.5 leading-none">
        <span className="font-display font-extrabold not-italic text-2xl sm:text-3xl tracking-tight text-white comic-text-stroke-sm">
          VERSE
        </span>
        <span className="font-display font-extrabold italic text-2xl sm:text-3xl tracking-tight text-[#facc15] comic-text-stroke-sm">
          BRAWL
        </span>
      </div>
    </div>
  );
}

export function LobbyScreen({
  tab,
  selectedHero,
  selectedMode,
  selectedMap,
  mapSeed,
  bestKills,
  muted,
  inputMode,
  onChangeTab,
  onSelectHero,
  onSelectMode,
  onSelectMap,
  onChangeSeed,
  onRerollSeed,
  onToggleMute,
  onPlay,
}: LobbyScreenProps) {
  const [universeFilter, setUniverseFilter] = useState<'all' | Universe>('all');
  const [seedInput, setSeedInput] = useState(String(mapSeed));

  const hero = getHero(selectedHero);
  const previewThemeId: MapThemeId = selectedMap === 'random' ? 'sky_sanctuary' : selectedMap;
  const activeMapTheme = getMapTheme(previewThemeId);
  const isPad = inputMode === 'gamepad';

  const filteredHeroIds = useMemo(() => {
    if (universeFilter === 'all') return PLAYABLE_HERO_IDS;
    return PLAYABLE_HERO_IDS.filter((id) => HERO_REGISTRY[id].universe === universeFilter);
  }, [universeFilter]);

  const handleSeedInputChange = (val: string) => {
    setSeedInput(val);
    const cleaned = val.replace(/\D+/g, '');
    if (cleaned.length > 0) {
      const parsed = Math.min(999999999, Math.max(1, Number(cleaned)));
      onChangeSeed(parsed);
    }
  };

  const handleReroll = () => {
    const next = ((Math.floor(Math.random() * 899999) + 100000) >>> 0);
    setSeedInput(String(next));
    onChangeSeed(next);
    onRerollSeed();
  };

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col overflow-hidden text-white"
      style={{
        background: `linear-gradient(145deg, ${activeMapTheme.skyStops[0]} 0%, #0b0f19 72%, #020617 100%)`,
      }}
    >
      {/* Full-bleed hand-inked comic biome backdrop (100% cohesive with gameplay) */}
      <BiomeArtCanvas
        themeId={previewThemeId}
        animated={false}
        className="absolute inset-0 w-full h-full"
      />

      {/* Atmospheric comic contrast veil so foreground stage & UI stay razor crisp */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(11,15,25,0.78) 0%, rgba(11,15,25,0.42) 38%, rgba(11,15,25,0.72) 76%, rgba(11,15,25,0.92) 100%)',
        }}
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 30% 52%, rgba(255,255,255,0.03) 0%, rgba(11,15,25,0.55) 75%)',
        }}
        aria-hidden="true"
      />

      {/* TOP SLIM LOBBY BAR */}
      <header className="relative z-10 h-15 px-4 sm:px-6 flex items-center justify-between gap-4 border-b-[3px] border-[#0b0f19] bg-[#0b1120]/90 shrink-0">
        <LogoEmblem />

        {/* Single-line segmented Lobby navigation tabs */}
        <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="Lobby sections">
          {(
            [
              { id: 'play', label: 'Play', icon: Swords },
              { id: 'fighters', label: 'Fighters', icon: Users },
              { id: 'arenas', label: 'Arenas', icon: MapIcon },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeTab(id)}
                className={`h-10 px-3.5 sm:px-5 flex items-center gap-1.5 font-display font-extrabold italic uppercase tracking-wider text-sm sm:text-base border-[3px] border-[#0b0f19] rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-transform ${
                  active
                    ? 'bg-[#facc15] text-[#0b0f19] comic-shadow-sm -translate-y-0.5'
                    : 'bg-[#1e293b] hover:bg-[#334155] text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right utility actions */}
        <div className="flex items-center gap-2.5 shrink-0">
          {bestKills > 0 && (
            <div className="hidden md:flex items-center gap-1.5 px-3 h-9 bg-[#1e293b] border-2 border-[#0b0f19] rounded-lg whitespace-nowrap shrink-0">
              <Crown className="w-4 h-4 text-[#facc15]" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                Best
              </span>
              <span className="font-mono-num text-sm font-bold text-[#facc15]">
                {bestKills}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="w-10 h-10 flex items-center justify-center bg-[#1e293b] hover:bg-[#334155] text-white border-[3px] border-[#0b0f19] comic-shadow-sm rounded-lg cursor-pointer shrink-0"
          >
            {muted ? <VolumeX className="w-4.5 h-4.5" /> : <Volume2 className="w-4.5 h-4.5" />}
          </button>
        </div>
      </header>

      {/* MAIN LOBBY CONTENT */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col px-4 sm:px-7 py-3 sm:py-4 overflow-hidden">
        {tab === 'play' && (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 max-w-[1360px] w-full mx-auto items-center">
            {/* LEFT/CENTER: Live Hero Pedestal Stage */}
            <section className="lg:col-span-7 flex flex-col justify-between h-full max-h-[640px] min-h-0 py-1">
              {/* Fighter Title Block */}
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest">
                    <span
                      className="inline-block w-2.5 h-2.5 rotate-45 border border-[#0b0f19]"
                      style={{
                        backgroundColor:
                          UNIVERSE_GROUPS.find((g) => g.id === hero.universe)?.accent ?? '#facc15',
                      }}
                      aria-hidden="true"
                    />
                    <span className="text-[#facc15] comic-text-stroke-sm">
                      {hero.universe}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="text-white/95 comic-text-stroke-sm">
                      {hero.archetypeLabel}
                    </span>
                  </div>
                  <h1 className="font-display font-extrabold italic uppercase text-5xl sm:text-6xl leading-[0.95] tracking-tight text-white comic-text-stroke mt-1">
                    {hero.name}
                  </h1>
                  <p className="mt-1.5 text-sm font-medium text-slate-100 max-w-md drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                    {hero.tagline}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onChangeTab('fighters')}
                  className="px-3.5 h-10 bg-[#0b1120]/90 hover:bg-[#1e293b] text-white border-[3px] border-[#0b0f19] comic-shadow-sm rounded-lg font-display font-extrabold italic uppercase tracking-wide text-sm whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Swap Fighter
                </button>
              </div>

              {/* Animated Canvas2D Hero Showcase */}
              <div className="flex-1 min-h-[200px] flex items-center justify-center">
                <HeroStage heroId={selectedHero} height={290} scale={2.55} />
              </div>

              {/* Compact Ability Loadout Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { key: isPad ? 'RT' : 'LMB', label: hero.primary.name, sub: hero.primary.shortDesc, accent: '#f8fafc' },
                  { key: isPad ? 'RB' : 'RMB', label: hero.ability1.name, sub: `${hero.ability1.cooldown}s CD`, accent: '#38bdf8' },
                  { key: isPad ? 'LB' : 'E', label: hero.ability2.name, sub: `${hero.ability2.cooldown}s CD`, accent: '#a78bfa' },
                  { key: isPad ? 'Y' : 'Q', label: hero.ultimate.name, sub: 'Ultimate', accent: '#facc15' },
                ].map((slot) => (
                  <div
                    key={slot.key}
                    className="px-2.5 py-2 bg-[#0b1120]/92 border-[3px] border-[#0b0f19] comic-shadow-sm rounded-lg"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="font-mono-num text-[10px] font-bold"
                        style={{ color: slot.accent }}
                      >
                        {slot.key}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-400 truncate">
                        {slot.sub}
                      </span>
                    </div>
                    <div className="font-display font-extrabold text-sm text-white truncate leading-tight mt-0.5">
                      {slot.label}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* RIGHT: Ready Queue Panel */}
            <aside className="lg:col-span-5 bg-[#0b1120]/94 border-[4px] border-[#0b0f19] comic-shadow-lg rounded-[2px] p-4 sm:p-5 flex flex-col gap-4">
              {/* Mode Selector */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-extrabold uppercase tracking-widest text-slate-300">
                    Game Mode
                  </span>
                  <span className="text-[11px] font-bold text-slate-400">
                    {MODE_OPTIONS.find((m) => m.id === selectedMode)?.players}
                  </span>
                </div>
                <div className="flex flex-col gap-2">
                  {MODE_OPTIONS.map((m) => {
                    const Icon = m.icon;
                    const active = selectedMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onSelectMode(m.id)}
                        className={`w-full px-3 py-2.5 flex items-center gap-3 text-left border-[3px] border-[#0b0f19] rounded-[2px] cursor-pointer transition-all ${
                          active
                            ? 'bg-[#1e293b] comic-shadow-sm translate-x-0.5'
                            : 'bg-[#0f172a] hover:bg-[#1e293b]/80 opacity-85 hover:opacity-100'
                        }`}
                        style={active ? { borderColor: m.accent } : undefined}
                      >
                        <div
                          className="w-9 h-9 rounded-lg border-2 border-[#0b0f19] flex items-center justify-center shrink-0"
                          style={{ backgroundColor: active ? m.accent : '#1e293b' }}
                        >
                          <Icon
                            className={`w-4.5 h-4.5 ${active ? 'text-[#0b0f19]' : 'text-slate-300'}`}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-display font-extrabold italic uppercase text-lg leading-none text-white">
                            {m.label}
                          </div>
                          <div className="text-[11px] text-slate-300 truncate mt-0.5">
                            {m.shortDesc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Illustrated Arena Quick Picker */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-extrabold uppercase tracking-widest text-slate-300">
                    Arena Map
                  </span>
                  <button
                    type="button"
                    onClick={() => onChangeTab('arenas')}
                    className="text-[11px] font-bold text-[#facc15] hover:underline cursor-pointer"
                  >
                    Open Seed Lab →
                  </button>
                </div>

                {/* Active Map Hand-Inked Thumbnail Banner */}
                <div className="relative h-20 rounded-xl border-[3px] border-[#0b0f19] overflow-hidden mb-2 bg-[#0f172a]">
                  {selectedMap === 'random' ? (
                    <div className="absolute inset-0 grid grid-cols-3">
                      <div className="relative overflow-hidden border-r-2 border-[#0b0f19]">
                        <BiomeArtCanvas themeId="sky_sanctuary" mini={true} className="w-full h-full" />
                      </div>
                      <div className="relative overflow-hidden border-r-2 border-[#0b0f19]">
                        <BiomeArtCanvas themeId="crimson_shrine" mini={true} className="w-full h-full" />
                      </div>
                      <div className="relative overflow-hidden">
                        <BiomeArtCanvas themeId="cyber_metro" mini={true} className="w-full h-full" />
                      </div>
                    </div>
                  ) : (
                    <BiomeArtCanvas
                      themeId={previewThemeId}
                      mini={true}
                      className="w-full h-full"
                    />
                  )}
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(90deg, rgba(11,15,25,0.92) 0%, rgba(11,15,25,0.52) 60%, rgba(11,15,25,0.28) 100%)',
                    }}
                  />
                  <div className="absolute inset-0 px-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-display font-extrabold italic uppercase text-xl leading-none text-white comic-text-stroke-sm truncate">
                        {selectedMap === 'random' ? 'Random Arena' : activeMapTheme.name}
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-200 mt-1">
                        SEED #{mapSeed}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleReroll}
                      title="Reroll procedural layout seed"
                      aria-label="Reroll procedural layout seed"
                      className="w-9 h-9 bg-[#1e293b] hover:bg-[#334155] border-2 border-[#0b0f19] rounded-lg flex items-center justify-center text-[#facc15] cursor-pointer shrink-0"
                    >
                      <Dices className="w-4.5 h-4.5" />
                    </button>
                  </div>
                </div>

                {/* Compact single-row theme selector chips */}
                <div className="grid grid-cols-6 gap-1">
                  <button
                    type="button"
                    onClick={() => onSelectMap('random')}
                    className={`h-7 px-1 text-[10px] font-bold uppercase tracking-tight border-2 border-[#0b0f19] rounded-md flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedMap === 'random'
                        ? 'bg-[#facc15] text-[#0b0f19]'
                        : 'bg-[#1e293b] text-slate-200 hover:bg-[#334155]'
                    }`}
                  >
                    <Shuffle className="w-2.5 h-2.5 shrink-0" />
                    Rng
                  </button>
                  {MAP_THEME_IDS.map((id) => {
                    const t = MAP_THEMES[id];
                    const active = selectedMap === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectMap(id)}
                        className={`h-7 px-1 text-[10px] font-bold border-2 border-[#0b0f19] rounded-md flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-white text-[#0b0f19]'
                            : 'bg-[#1e293b] text-slate-200 hover:bg-[#334155]'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-xs border border-[#0b0f19] shrink-0"
                          style={{ backgroundColor: t.accent }}
                          aria-hidden="true"
                        />
                        {t.name.split(' ')[0]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dominant Primary PLAY CTA */}
              <button
                type="button"
                data-start="true"
                onClick={() => onPlay(selectedHero)}
                className="w-full py-3.5 bg-[#facc15] hover:bg-[#fde047] active:translate-y-0.5 text-[#0b0f19] border-[4px] border-[#0b0f19] comic-shadow rounded-xl font-display font-extrabold italic uppercase text-3xl tracking-wider flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
              >
                <Play className="w-7 h-7 fill-current" />
                Play Match
              </button>
            </aside>
          </div>
        )}

        {tab === 'fighters' && (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5 max-w-[1360px] w-full mx-auto">
            {/* Roster Grid Column */}
            <section className="lg:col-span-7 flex flex-col min-h-0 bg-[#0b1120]/90 border-[4px] border-[#0b0f19] comic-shadow-lg rounded-2xl p-4">
              {/* Universe Filters */}
              <div className="flex items-center justify-between gap-2 pb-3 border-b-2 border-slate-800 shrink-0 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {UNIVERSE_FILTERS.map((uf) => {
                    const active = universeFilter === uf.id;
                    return (
                      <button
                        key={uf.id}
                        type="button"
                        onClick={() => setUniverseFilter(uf.id)}
                        className={`h-8 px-3 border-2 border-[#0b0f19] rounded-lg text-xs font-extrabold uppercase tracking-wider cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? 'text-[#0b0f19] comic-shadow-sm'
                            : 'bg-[#1e293b] text-slate-200 hover:bg-[#334155]'
                        }`}
                        style={active ? { backgroundColor: uf.accent } : undefined}
                      >
                        {uf.label}
                      </button>
                    );
                  })}
                </div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {filteredHeroIds.length} Projectile Heroes
                </span>
              </div>

              {/* Scrollable Portrait Grid */}
              <div className="flex-1 min-h-0 overflow-y-auto roster-scroll pt-3 pr-1">
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {filteredHeroIds.map((id) => {
                    const h = HERO_REGISTRY[id];
                    const active = selectedHero === id;
                    const uniAccent =
                      UNIVERSE_GROUPS.find((g) => g.id === h.universe)?.accent ?? '#facc15';
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectHero(id)}
                        className={`relative p-2.5 rounded-xl border-[3px] flex flex-col items-center text-center cursor-pointer transition-all ${
                          active
                            ? 'bg-[#1e293b] border-[#facc15] comic-shadow-sm -translate-y-0.5'
                            : 'bg-[#0f172a] border-[#0b0f19] hover:bg-[#1e293b]'
                        }`}
                      >
                        <div
                          className="absolute top-0 left-0 right-0 h-1.5"
                          style={{ backgroundColor: uniAccent }}
                          aria-hidden="true"
                        />
                        <HeroPortrait heroId={id} size={62} />
                        <span className="font-display font-extrabold italic uppercase text-base leading-tight text-white mt-1 truncate w-full">
                          {h.name}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400 truncate w-full">
                          {h.archetypeLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Right Selected Fighter Showcase */}
            <aside className="lg:col-span-5 flex flex-col min-h-0 bg-[#0b1120]/94 border-[4px] border-[#0b0f19] comic-shadow-lg rounded-2xl p-3.5 sm:p-4 overflow-hidden">
              <div className="flex items-start justify-between gap-2 shrink-0">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#facc15]">
                    {hero.universe} · {hero.mobilityLabel}
                  </span>
                  <h2 className="font-display font-extrabold italic uppercase text-3xl sm:text-4xl leading-none text-white comic-text-stroke-sm mt-0.5">
                    {hero.name}
                  </h2>
                </div>
                <span className="font-mono-num text-xs font-bold px-2.5 py-1 bg-[#1e293b] border-2 border-[#0b0f19] rounded-md text-emerald-300 shrink-0">
                  {hero.stats.hp} HP
                </span>
              </div>

              <div className="flex-1 min-h-[118px] flex items-center justify-center">
                <HeroStage heroId={selectedHero} height={138} scale={1.72} />
              </div>

              <div className="space-y-1 mb-2.5 shrink-0">
                <StatBar label="Power" value={Math.min(10, Math.round(hero.stats.primaryDamage / 1.8))} color="#ef4444" />
                <StatBar label="Speed" value={hero.stats.speed} color="#38bdf8" />
                <StatBar label="Range" value={hero.stats.range} color="#a78bfa" />
                <StatBar label="Flight" value={hero.stats.flight} color="#22c55e" />
              </div>

              <div className="space-y-1 mb-3 shrink-0">
                {[
                  { key: isPad ? 'RT' : 'LMB', icon: Swords, name: hero.primary.name, desc: hero.primary.shortDesc, color: '#f8fafc' },
                  { key: isPad ? 'RB' : 'RMB', icon: Sparkles, name: hero.ability1.name, desc: `${hero.ability1.shortDesc} · ${hero.ability1.cooldown}s`, color: '#38bdf8' },
                  { key: isPad ? 'LB' : 'E', icon: Shield, name: hero.ability2.name, desc: `${hero.ability2.shortDesc} · ${hero.ability2.cooldown}s`, color: '#a78bfa' },
                  { key: isPad ? 'Y' : 'Q', icon: Flame, name: hero.ultimate.name, desc: `${hero.ultimate.shortDesc} · Ultimate`, color: '#facc15' },
                ].map((ab) => {
                  const Icon = ab.icon;
                  return (
                    <div
                      key={ab.key}
                      className="flex items-center gap-2 px-2 py-1 bg-[#0f172a] border-2 border-[#0b0f19] rounded-lg"
                    >
                      <span
                        className="w-9 text-center font-mono-num text-[9px] font-bold py-0.5 bg-[#1e293b] border border-slate-700 rounded-xs shrink-0"
                        style={{ color: ab.color }}
                      >
                        {ab.key}
                      </span>
                      <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: ab.color }} />
                      <div className="min-w-0 flex-1 truncate">
                        <span className="font-display font-extrabold text-sm text-white">
                          {ab.name}
                        </span>
                        <span className="text-[10px] text-slate-400 ml-1.5">{ab.desc}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                data-start="true"
                onClick={() => onPlay(selectedHero)}
                className="w-full py-2.5 bg-[#facc15] hover:bg-[#fde047] text-[#0b0f19] border-[3px] border-[#0b0f19] comic-shadow rounded-xl font-display font-extrabold italic uppercase text-xl tracking-wider flex items-center justify-center gap-2 cursor-pointer shrink-0"
              >
                <Play className="w-5 h-5 fill-current" />
                Play as {hero.name}
              </button>
            </aside>
          </div>
        )}

        {tab === 'arenas' && (
          <div className="flex-1 min-h-0 flex flex-col gap-3 max-w-[1360px] w-full mx-auto">
            {/* Illustrated 6-card Arena Gallery (fits 2 rows cleanly on desktop) */}
            <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden roster-scroll pr-0.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 lg:grid-rows-2 gap-3 h-full">
                {/* Random Rotation Card */}
                <button
                  type="button"
                  onClick={() => onSelectMap('random')}
                  className={`group relative min-h-[130px] lg:min-h-0 h-full rounded-2xl border-[4px] overflow-hidden text-left cursor-pointer transition-transform ${
                    selectedMap === 'random'
                      ? 'border-[#facc15] comic-shadow'
                      : 'border-[#0b0f19] hover:-translate-y-0.5'
                  }`}
                >
                  <div className="absolute inset-0 grid grid-cols-3 group-hover:scale-105 transition-transform duration-300">
                    <div className="relative overflow-hidden border-r-[3px] border-[#0b0f19]">
                      <BiomeArtCanvas themeId="sky_sanctuary" mini={true} className="w-full h-full" />
                    </div>
                    <div className="relative overflow-hidden border-r-[3px] border-[#0b0f19]">
                      <BiomeArtCanvas themeId="crimson_shrine" mini={true} className="w-full h-full" />
                    </div>
                    <div className="relative overflow-hidden">
                      <BiomeArtCanvas themeId="cyber_metro" mini={true} className="w-full h-full" />
                    </div>
                  </div>
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(11,15,25,0.16) 0%, rgba(11,15,25,0.9) 100%)',
                    }}
                  />
                  <div className="relative h-full p-3.5 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0b1120]/90 border-2 border-[#0b0f19] rounded-md text-[10px] font-extrabold uppercase tracking-wider text-[#facc15]">
                        <Shuffle className="w-3 h-3" /> Rotation
                      </span>
                      {selectedMap === 'random' && (
                        <span className="px-2 py-0.5 bg-[#facc15] text-[#0b0f19] border-2 border-[#0b0f19] rounded-md text-[10px] font-extrabold uppercase">
                          Selected
                        </span>
                      )}
                    </div>
                    <div>
                      <h3 className="font-display font-extrabold italic uppercase text-2xl leading-none text-white comic-text-stroke-sm">
                        Random Arena
                      </h3>
                      <p className="text-xs text-slate-200 mt-1 line-clamp-1">
                        Picks a fresh biome and procedural layout each match.
                      </p>
                    </div>
                  </div>
                </button>

                {MAP_THEME_IDS.map((id) => {
                  const theme = MAP_THEMES[id];
                  const active = selectedMap === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectMap(id)}
                      className={`group relative min-h-[130px] lg:min-h-0 h-full rounded-2xl border-[4px] overflow-hidden text-left cursor-pointer transition-transform ${
                        active
                          ? 'border-[#facc15] comic-shadow'
                          : 'border-[#0b0f19] hover:-translate-y-0.5'
                      }`}
                      style={{
                        background: `linear-gradient(135deg, ${theme.skyStops[0]}, ${theme.skyStops[2]})`,
                      }}
                    >
                      <BiomeArtCanvas
                        themeId={id}
                        mini={true}
                        className="absolute inset-0 w-full h-full group-hover:scale-105 transition-transform duration-300"
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(11,15,25,0.1) 0%, rgba(11,15,25,0.88) 100%)',
                        }}
                      />
                      <div
                        className="absolute bottom-0 left-0 right-0 h-1.5"
                        style={{ backgroundColor: theme.accent }}
                        aria-hidden="true"
                      />
                      <div className="relative h-full p-4 flex flex-col justify-between">
                        <div className="flex items-center justify-end">
                          {active && (
                            <span className="px-2 py-0.5 bg-[#facc15] text-[#0b0f19] border-2 border-[#0b0f19] rounded-md text-[10px] font-extrabold uppercase">
                              Selected
                            </span>
                          )}
                        </div>
                        <div>
                          <h3 className="font-display font-extrabold italic uppercase text-2xl leading-none text-white comic-text-stroke-sm">
                            {theme.name}
                          </h3>
                          <p className="text-xs text-slate-200 mt-1 line-clamp-2">
                            {theme.tagline}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom Procedural Seed Lab Bar */}
            <div className="bg-[#0b1120]/94 border-[4px] border-[#0b0f19] comic-shadow-lg rounded-2xl p-4 flex flex-col md:flex-row items-center gap-4 shrink-0">
              <ProceduralMinimapPreview themeId={previewThemeId} seed={mapSeed} />

              <div className="flex-1 min-w-0 w-full">
                <div className="text-xs font-extrabold uppercase tracking-widest text-[#facc15]">
                  Procedural Seed Lab — {activeMapTheme.name}
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  Every arena rearranges floating islands, cover blocks, jump pads, and spawn arcs from this seed.
                </p>
                <div className="mt-2.5 flex items-center gap-2 flex-wrap">
                  <label className="sr-only" htmlFor="arena-seed-input">
                    Arena seed
                  </label>
                  <input
                    id="arena-seed-input"
                    type="text"
                    inputMode="numeric"
                    value={seedInput}
                    onChange={(e) => handleSeedInputChange(e.target.value)}
                    className="w-36 h-10 px-3 bg-[#020617] border-[3px] border-[#0b0f19] rounded-lg font-mono-num text-sm font-bold text-white focus:outline-none focus:border-[#facc15]"
                    placeholder="Seed"
                  />
                  <button
                    type="button"
                    onClick={handleReroll}
                    className="h-10 px-3.5 bg-[#1e293b] hover:bg-[#334155] border-[3px] border-[#0b0f19] comic-shadow-sm rounded-lg text-sm font-display font-extrabold italic uppercase tracking-wide text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Dices className="w-4 h-4 text-[#facc15]" />
                    Reroll Seed
                  </button>
                </div>
              </div>

              <button
                type="button"
                data-start="true"
                onClick={() => onPlay(selectedHero)}
                className="w-full md:w-auto px-7 h-13 bg-[#facc15] hover:bg-[#fde047] text-[#0b0f19] border-[4px] border-[#0b0f19] comic-shadow rounded-[2px] font-display font-extrabold not-italic uppercase text-2xl tracking-wider flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="w-5.5 h-5.5 fill-current" />
                Launch Arena
              </button>
            </div>
          </div>
        )}

        {/* Flat borderless control legend strip */}
        <footer className="mt-2.5 text-center text-[11px] font-bold tracking-wide text-white/80 comic-text-stroke-sm shrink-0">
          {isPad
            ? 'Left Stick Move · A Jump/Fly · Right Stick Aim · RT Attack · RB / LB Skills · Y Ultimate · Start Pause'
            : 'WASD Move · Space Jump/Fly · Mouse Aim · LMB Attack · RMB / E Skills · Q Ultimate · Shift Dash · Esc Pause'}
        </footer>
      </div>
    </div>
  );
}
