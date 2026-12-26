import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Edit3,
  Flame,
  Globe,
  LogOut,
  Map as MapIcon,
  Play,
  Radar,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Trophy,
  User,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getMapTheme, MAP_THEME_IDS, MAP_THEMES } from '../game/arena';
import { getHero, HERO_IDS, HERO_REGISTRY, UNIVERSE_GROUPS } from '../game/heroes';
import { getTeamSizeLabel, type RoomState } from '../game/multiplayer';
import type { FriendRecord, LeaderboardEntry, PlayerProfile } from '../game/profileStore';
import { getRankFromRp, type LocalMatchHistoryItem } from '../game/ranks';
import type { GameModeId, HeroId, MapThemeId, TeamSize, Universe } from '../game/types';
import { BiomeArtCanvas } from './BiomeArtCanvas';
import { FriendsPanel } from './FriendsPanel';
import { HeroPortrait } from './HeroPortrait';
import { HeroStage } from './HeroStage';
import { RankBadge } from './RankBadge';
import { RankPanel } from './RankPanel';

export type LobbyTab = 'play' | 'fighters' | 'arenas' | 'rank' | 'friends' | 'online';

interface LobbyScreenProps {
  tab: LobbyTab;
  selectedHero: HeroId;
  player2Hero: HeroId;
  selectedMode: GameModeId;
  teamSize: TeamSize;
  selectedMap: MapThemeId;
  splitScreen: boolean;
  muted: boolean;
  room: RoomState;
  profile: PlayerProfile;
  friends: FriendRecord[];
  matches: LocalMatchHistoryItem[];
  leaderboard: LeaderboardEntry[];
  leaderboardLoading: boolean;
  authBusy: boolean;
  onChangeTab: (tab: LobbyTab) => void;
  onSelectHero: (heroId: HeroId) => void;
  onSelectP2Hero: (heroId: HeroId) => void;
  onSelectMode: (mode: GameModeId) => void;
  onSelectTeamSize: (size: TeamSize) => void;
  onSelectMap: (map: MapThemeId) => void;
  onToggleSplitScreen: () => void;
  onToggleMute: () => void;
  onHostRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onStartMatchmaking: () => void;
  onCancelMatchmaking: () => void;
  onLaunchMatchNow: () => void;
  onPlay: (heroId?: HeroId) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onSaveIdentity: (updates: {
    username: string;
    avatarHero: HeroId;
    title: string;
    bannerColor: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onSearchAndAddFriend: (rawUsername: string) => Promise<{ ok: boolean; message: string }>;
  onAcceptFriend: (friendUid: string) => void;
  onRemoveFriend: (friendUid: string) => void;
  onInviteFriend: (friend: FriendRecord) => void;
  onRefreshLeaderboard: () => void;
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
    id: 'ffa',
    label: 'Free-For-All',
    shortDesc: 'First to 15 KOs or top score in 3:00.',
    players: '6 Fighters',
    icon: Skull,
    accent: '#facc15',
  },
  {
    id: 'tdm',
    label: 'Team Deathmatch',
    shortDesc: 'Blue vs Red (1v1, 2v2, or 3v3). Friendly fire off.',
    players: 'Team Battle',
    icon: Swords,
    accent: '#38bdf8',
  },
  {
    id: 'core',
    label: 'Energy Core',
    shortDesc: 'Hold the moving central zone to 100 pts.',
    players: 'King of Hill',
    icon: Crown,
    accent: '#22c55e',
  },
  {
    id: 'boss',
    label: 'Boss Raid',
    shortDesc: 'Survive waves and defeat Dr. Doom Overlord.',
    players: 'Co-op Raid',
    icon: Flame,
    accent: '#ef4444',
  },
];

const UNIVERSE_FILTERS: { id: 'all' | Universe; label: string; accent: string }[] = [
  { id: 'all', label: `All (${HERO_IDS.length})`, accent: '#facc15' },
  ...UNIVERSE_GROUPS.map((g) => ({
    id: g.id,
    label: `${g.label} (${g.heroIds.length})`,
    accent: g.accent,
  })),
];

function StatBar({
  label,
  value,
  max = 10,
  display,
  color,
}: {
  label: string;
  value: number;
  max?: number;
  display?: string;
  color: string;
}) {
  const pct = Math.max(8, Math.min(100, (value / max) * 100));
  return (
    <div className="flex items-center gap-2.5">
      <span className="w-14 text-[10px] font-bold uppercase tracking-wider text-slate-300 shrink-0">
        {label}
      </span>
      <div className="flex-1 h-2.5 bg-[#020617] border-2 border-[#0c0b16] overflow-hidden">
        <div
          className="h-full transition-all duration-200"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
      <span className="w-16 text-right font-mono-num text-[10px] font-bold text-white shrink-0">
        {display ?? value}
      </span>
    </div>
  );
}

function LogoEmblem() {
  return (
    <div className="flex items-center gap-2 select-none shrink-0">
      <svg width="32" height="32" viewBox="0 0 36 36" fill="none" className="shrink-0" aria-hidden="true">
        <path
          d="M18 2L32 9L29 27L18 34L7 27L4 9L18 2Z"
          fill="#facc15"
          stroke="#0c0b16"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M20.5 7L11 20H18L15.5 29L25 16H18L20.5 7Z"
          fill="#dc2626"
          stroke="#0c0b16"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      </svg>
      <div className="flex items-baseline gap-1 leading-none">
        <span className="font-display font-bold text-xl sm:text-2xl tracking-tight text-white comic-text-stroke-sm">
          VERSE
        </span>
        <span className="font-display font-bold text-xl sm:text-2xl tracking-tight text-[#facc15] comic-text-stroke-sm">
          BRAWL
        </span>
      </div>
    </div>
  );
}

const TEAM_SIZE_OPTIONS: { id: TeamSize; label: string; icon: typeof User }[] = [
  { id: 'solo', label: 'Solo', icon: User },
  { id: 'duo', label: 'Duo', icon: Users },
  { id: 'squad', label: 'Squad', icon: Shield },
];

export function LobbyScreen({
  tab,
  selectedHero,
  player2Hero,
  selectedMode,
  teamSize,
  selectedMap,
  splitScreen,
  muted,
  room,
  profile,
  friends,
  matches,
  leaderboard,
  leaderboardLoading,
  authBusy,
  onChangeTab,
  onSelectHero,
  onSelectP2Hero,
  onSelectMode,
  onSelectTeamSize,
  onSelectMap,
  onToggleSplitScreen,
  onToggleMute,
  onHostRoom,
  onJoinRoom,
  onLeaveRoom,
  onStartMatchmaking,
  onCancelMatchmaking,
  onLaunchMatchNow,
  onPlay,
  onSignIn,
  onSignOut,
  onSaveIdentity,
  onSearchAndAddFriend,
  onAcceptFriend,
  onRemoveFriend,
  onInviteFriend,
  onRefreshLeaderboard,
}: LobbyScreenProps) {
  const [universeFilter, setUniverseFilter] = useState<'all' | Universe>('all');
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  const hero = getHero(selectedHero);
  const activeMap = getMapTheme(selectedMap);
  const myRank = getRankFromRp(profile.rp);
  const pendingInCount = friends.filter((f) => f.status === 'pending_in').length;

  const filteredHeroIds = useMemo(() => {
    if (universeFilter === 'all') return HERO_IDS;
    return HERO_IDS.filter((id) => HERO_REGISTRY[id].universe === universeFilter);
  }, [universeFilter]);

  const handleCopyCode = () => {
    if (!room.code) return;
    void navigator.clipboard?.writeText(room.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col overflow-hidden text-white"
      style={{
        background: `linear-gradient(145deg, ${activeMap.skyStops[0]} 0%, #0b0f19 72%, #020617 100%)`,
      }}
    >
      {/* Full-bleed static pixel-art parallax backdrop (keeps HeroStage silky 60fps) */}
      <BiomeArtCanvas
        themeId={selectedMap}
        animated={false}
        className="absolute inset-0 w-full h-full"
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(11,15,25,0.78) 0%, rgba(11,15,25,0.38) 40%, rgba(11,15,25,0.78) 80%, rgba(11,15,25,0.92) 100%)',
        }}
        aria-hidden="true"
      />

      {/* TOP SLIM LOBBY BAR */}
      <header className="relative z-10 safe-area-top px-3 sm:px-5 py-2 sm:py-0 sm:h-14 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 border-b-[3px] border-[#0c0b16] bg-[#0b1120]/92 shrink-0">
        <LogoEmblem />

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 sm:order-last">
          <button
            type="button"
            onClick={() => onChangeTab('rank')}
            aria-label={`Rank ${myRank.label}, ${profile.rp} RP`}
            className="hidden md:flex items-center gap-1.5 px-2.5 h-9 bg-[#1e293b] hover:bg-[#334155] border-[2px] border-[#0c0b16] rounded-lg whitespace-nowrap cursor-pointer"
          >
            <RankBadge tier={myRank.tier} divisionRoman={myRank.divisionRoman} size={22} />
            <div className="text-left leading-none">
              <div className="font-display font-bold text-[10px] uppercase" style={{ color: myRank.tierDef.primary }}>
                {myRank.label}
              </div>
              <div className="font-mono-num text-[9px] text-slate-300">
                {profile.rp.toLocaleString()} RP
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('friends')}
            aria-label={`Profile ${profile.username}`}
            className="flex items-center gap-1.5 pl-1 pr-2.5 h-9 bg-[#1e293b] hover:bg-[#334155] border-[2px] border-[#0c0b16] rounded-lg whitespace-nowrap cursor-pointer"
          >
            <HeroPortrait heroId={profile.avatarHero} size={24} />
            <span className="font-display font-bold text-xs text-white max-w-[78px] truncate">
              {profile.username}
            </span>
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                profile.isCloudSynced ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
              title={profile.isCloudSynced ? 'Cloud Saved' : 'Local Save'}
            />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="w-9 h-9 flex items-center justify-center bg-[#1e293b] hover:bg-[#334155] text-white border-[3px] border-[#0c0b16] comic-shadow-sm rounded-lg cursor-pointer shrink-0"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        <nav className="w-full sm:w-auto grid grid-cols-6 sm:flex items-center gap-1 sm:gap-1.5 overflow-x-auto" aria-label="Lobby sections">
          {(
            [
              { id: 'play', label: 'Play', icon: Swords },
              { id: 'fighters', label: 'Fighters', icon: Users },
              { id: 'arenas', label: 'Arenas', icon: MapIcon },
              { id: 'rank', label: 'Rank', icon: Trophy },
              { id: 'friends', label: 'Friends', icon: UserPlus },
              { id: 'online', label: 'Online', icon: Globe },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeTab(id)}
                className={`relative h-8 sm:h-9 px-1 sm:px-2.5 lg:px-3.5 flex items-center justify-center gap-1 font-display font-bold uppercase tracking-wide text-[9px] sm:text-xs lg:text-sm border-[2px] sm:border-[3px] border-[#0c0b16] rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-transform ${
                  active
                    ? 'bg-[#facc15] text-[#0c0b16] comic-shadow-sm'
                    : 'bg-[#1e293b] hover:bg-[#334155] text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xs:inline sm:inline">{label}</span>
                {id === 'friends' && pendingInCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white font-mono-num text-[9px] font-bold flex items-center justify-center border border-[#0c0b16]">
                    {pendingInCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* MAIN CONTENT */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col px-3 sm:px-7 py-3 overflow-hidden">
        {tab === 'play' && (
          <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-12 gap-3 md:gap-4 lg:gap-6 max-w-[1360px] w-full mx-auto md:items-stretch lg:items-center overflow-y-auto md:overflow-hidden roster-scroll pb-4 md:pb-0">
            {/* LEFT: Live Hero Pedestal Stage */}
            <section className="shrink-0 md:shrink md:col-span-6 lg:col-span-7 flex flex-col justify-between gap-2 md:gap-1 lg:gap-0 md:h-full md:max-h-[620px] md:min-h-0 py-0.5 md:py-1 md:overflow-y-auto md:overflow-x-hidden roster-scroll">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] sm:text-xs font-bold uppercase tracking-widest text-[#facc15] comic-text-stroke-sm">
                    {hero.universe} · {hero.archetypeLabel}
                  </div>
                  <div className="flex items-center gap-2.5 mt-0.5">
                    <h1 className="font-display font-bold uppercase text-3xl sm:text-4xl lg:text-6xl leading-[0.95] text-white comic-text-stroke">
                      {hero.name}
                    </h1>
                    <button
                      type="button"
                      onClick={() => onChangeTab('fighters')}
                      className="px-2.5 h-7 sm:h-8 bg-[#0b1120]/90 hover:bg-[#1e293b] text-white border-[2px] border-[#0c0b16] comic-shadow-sm rounded-lg font-display font-bold uppercase text-[10px] sm:text-[11px] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Swap
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-slate-100 max-w-md drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] [@media(max-height:460px)]:hidden">
                    {hero.tagline}
                  </p>
                </div>
              </div>

              <div className="flex md:flex-1 items-center justify-center py-0.5 lg:py-0">
                <HeroStage heroId={selectedHero} height={155} scale={2.05} className="hidden md:block lg:hidden" />
                <HeroStage heroId={selectedHero} height={210} scale={2.6} className="md:hidden" />
                <HeroStage heroId={selectedHero} height={260} scale={3.1} className="hidden lg:block" />
              </div>

              {/* Loadout Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4 gap-1.5 sm:gap-2">
                {[
                  { key: 'LMB', label: hero.primary.name, sub: hero.primary.shortDesc, color: '#f8fafc' },
                  { key: 'E / RMB', label: hero.signature.name, sub: `${hero.signature.cooldown}s CD`, color: '#38bdf8' },
                  { key: 'Q', label: hero.ultimate.name, sub: 'Ultimate', color: '#facc15' },
                  { key: 'SHIFT', label: 'Quick Dash', sub: hero.mobilityLabel, color: '#a78bfa' },
                ].map((slot) => (
                  <div
                    key={slot.key}
                    className="px-2 py-1.5 bg-[#0b1120]/92 border-[2px] sm:border-[3px] border-[#0c0b16] comic-shadow-sm rounded-lg"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono-num text-[9px] sm:text-[10px] font-bold whitespace-nowrap" style={{ color: slot.color }}>
                        {slot.key}
                      </span>
                      <span className="text-[9px] text-slate-300 truncate hidden lg:inline">{slot.sub}</span>
                    </div>
                    <div className="font-display font-bold text-[11px] sm:text-xs lg:text-sm text-white truncate mt-0.5">
                      {slot.label}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* RIGHT: Queue Panel */}
            <aside className="shrink-0 md:shrink md:col-span-6 lg:col-span-5 md:max-h-full md:overflow-y-auto roster-scroll bg-[#0b1120]/94 border-[4px] border-[#0c0b16] comic-shadow-lg rounded-xl p-3 sm:p-4 flex flex-col gap-3">
              {/* Game Mode Selector */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-slate-300">
                    Game Mode
                  </span>
                  <span className="text-[10px] font-bold text-[#facc15]">
                    {getTeamSizeLabel(selectedMode, teamSize)}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {MODE_OPTIONS.map((m) => {
                    const Icon = m.icon;
                    const active = selectedMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onSelectMode(m.id)}
                        className={`w-full px-3 py-1.5 flex items-center gap-2.5 text-left border-[3px] rounded-lg cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#1e293b] comic-shadow-sm'
                            : 'bg-[#0f172a] border-[#0c0b16] hover:bg-[#1e293b]/80 opacity-85'
                        }`}
                        style={{ borderColor: active ? m.accent : '#0c0b16' }}
                      >
                        <div
                          className="w-7 h-7 rounded border-2 border-[#0c0b16] flex items-center justify-center shrink-0"
                          style={{ backgroundColor: active ? m.accent : '#1e293b' }}
                        >
                          <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#0c0b16]' : 'text-slate-300'}`} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-display font-bold uppercase text-sm leading-none text-white">
                            {m.label}
                          </div>
                          <div className="text-[10px] text-slate-300 truncate mt-0.5">
                            {m.shortDesc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Team Size Selector (Solo / Duo / Squad) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-slate-300">
                    Team Size
                  </span>
                  <span className="text-[10px] font-bold text-sky-300">
                    {teamSize === 'solo' ? 'No Allies' : teamSize === 'duo' ? 'You + 1 Ally' : 'You + 2 Allies'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Team size">
                  {TEAM_SIZE_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = teamSize === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => onSelectTeamSize(opt.id)}
                        className={`h-9 flex items-center justify-center gap-1.5 border-[3px] rounded-lg font-display font-bold uppercase text-xs cursor-pointer transition-colors ${
                          active
                            ? 'bg-sky-400 text-[#0c0b16] border-[#0c0b16] comic-shadow-sm'
                            : 'bg-[#0f172a] text-slate-200 border-[#0c0b16] hover:bg-[#1e293b]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Arena Quick Picker */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-slate-300">
                    Arena Map
                  </span>
                  <button
                    type="button"
                    onClick={onToggleSplitScreen}
                    aria-pressed={splitScreen}
                    className={`px-2 py-0.5 text-[10px] font-bold uppercase border-2 border-[#0c0b16] rounded cursor-pointer ${
                      splitScreen ? 'bg-[#38bdf8] text-[#0c0b16]' : 'bg-[#1e293b] text-slate-300'
                    }`}
                  >
                    {splitScreen ? 'Split-Screen ON' : 'Split-Screen OFF'}
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {MAP_THEME_IDS.map((mid) => {
                    const t = MAP_THEMES[mid];
                    const active = selectedMap === mid;
                    return (
                      <button
                        key={mid}
                        type="button"
                        onClick={() => onSelectMap(mid)}
                        className={`relative h-14 rounded-lg border-[3px] overflow-hidden text-left cursor-pointer ${
                          active ? 'border-[#facc15]' : 'border-[#0c0b16] opacity-80 hover:opacity-100'
                        }`}
                      >
                        <BiomeArtCanvas themeId={mid} mini className="absolute inset-0 w-full h-full" />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0b0f19]/92 via-[#0b0f19]/30 to-transparent" />
                        <span className="absolute bottom-1 left-1.5 right-1.5 font-display font-bold text-[11px] leading-tight text-white truncate">
                          {t.shortName}
                        </span>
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
                className="w-full py-3 bg-[#facc15] hover:bg-[#fde047] active:translate-y-0.5 text-[#0c0b16] border-[4px] border-[#0c0b16] comic-shadow rounded-xl font-display font-bold uppercase text-2xl sm:text-3xl tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-6 h-6 fill-current" />
                Play Match
              </button>
            </aside>
          </div>
        )}

        {tab === 'fighters' && (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 max-w-[1360px] w-full mx-auto overflow-y-auto lg:overflow-hidden roster-scroll">
            {/* Roster Grid */}
            <section className="lg:col-span-7 flex flex-col min-h-0 bg-[#0b1120]/92 border-[4px] border-[#0c0b16] comic-shadow-lg rounded-xl p-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b-2 border-slate-800 shrink-0 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {UNIVERSE_FILTERS.map((uf) => {
                    const active = universeFilter === uf.id;
                    return (
                      <button
                        key={uf.id}
                        type="button"
                        onClick={() => setUniverseFilter(uf.id)}
                        className={`h-8 px-3 border-2 border-[#0c0b16] rounded-lg text-xs font-bold uppercase cursor-pointer whitespace-nowrap ${
                          active ? 'text-[#0c0b16] comic-shadow-sm' : 'bg-[#1e293b] text-slate-200 hover:bg-[#334155]'
                        }`}
                        style={active ? { backgroundColor: uf.accent } : undefined}
                      >
                        {uf.label}
                      </button>
                    );
                  })}
                </div>
                <span className="text-[11px] font-bold text-slate-400">
                  300-Pt Balanced Roster
                </span>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto roster-scroll pt-3 pr-1">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {filteredHeroIds.map((id) => {
                    const h = HERO_REGISTRY[id];
                    const active = selectedHero === id;
                    const uniAccent = UNIVERSE_GROUPS.find((g) => g.id === h.universe)?.accent ?? '#facc15';
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectHero(id)}
                        aria-label={`Select ${h.name}`}
                        aria-pressed={active}
                        className={`relative p-2.5 rounded-xl border-[3px] flex flex-col items-center text-center cursor-pointer transition-transform ${
                          active
                            ? 'bg-[#1e293b] border-[#facc15] comic-shadow-sm -translate-y-0.5'
                            : 'bg-[#0f172a] border-[#0c0b16] hover:bg-[#1e293b]'
                        }`}
                      >
                        <div
                          className="w-full h-1 rounded-t mb-1"
                          style={{ backgroundColor: uniAccent }}
                        />
                        <HeroPortrait heroId={id} size={64} animated={active} />
                        <span className="font-display font-bold uppercase text-base leading-tight text-white mt-1 truncate w-full">
                          {h.name}
                        </span>
                        <span className="text-[10px] text-slate-400 truncate w-full">
                          {h.archetypeLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {splitScreen && (
                  <div className="mt-4 pt-3 border-t-2 border-slate-800">
                    <div className="text-xs font-bold uppercase text-sky-300 mb-2">
                      Player 2 Fighter (Split-Screen)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {HERO_IDS.map((id) => (
                        <button
                          key={`p2_${id}`}
                          type="button"
                          onClick={() => onSelectP2Hero(id)}
                          className={`px-2.5 py-1 text-xs font-bold border-2 border-[#0c0b16] rounded cursor-pointer ${
                            player2Hero === id ? 'bg-[#38bdf8] text-[#0c0b16]' : 'bg-[#1e293b] text-slate-200'
                          }`}
                        >
                          {HERO_REGISTRY[id].name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Right Selected Fighter Stats */}
            <aside className="lg:col-span-5 flex flex-col min-h-0 bg-[#0b1120]/94 border-[4px] border-[#0c0b16] comic-shadow-lg rounded-xl p-4 overflow-hidden">
              <div className="flex items-start justify-between gap-2 shrink-0">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#facc15]">
                    {hero.universe} · {hero.mobilityLabel}
                  </span>
                  <h2 className="font-display font-bold uppercase text-3xl sm:text-4xl leading-none text-white comic-text-stroke-sm mt-0.5">
                    {hero.name}
                  </h2>
                </div>
                <span className="font-mono-num text-xs font-bold px-2 py-1 bg-[#1e293b] border-2 border-[#0c0b16] rounded text-emerald-300 shrink-0">
                  {hero.budget.total} PTS
                </span>
              </div>

              <div className="flex-1 min-h-[120px] flex items-center justify-center">
                <HeroStage heroId={selectedHero} height={148} scale={2.0} />
              </div>

              <div className="space-y-1.5 mb-3 shrink-0">
                <StatBar label="HP" value={hero.stats.hp} max={150} display={`${hero.stats.hp}`} color="#22c55e" />
                <StatBar label="ATK" value={hero.stats.atk} max={28} display={`${hero.stats.atk}`} color="#ef4444" />
                <StatBar label="SPD" value={hero.stats.speed} max={10} display={`${hero.stats.speed}/10`} color="#facc15" />
                <StatBar label="RNG" value={hero.stats.range} max={10} display={hero.rangeLabel} color="#38bdf8" />
                <StatBar label="FLIGHT" value={hero.stats.flight} max={10} display={`${hero.stats.flight}/10`} color="#a78bfa" />
              </div>

              <div className="space-y-1.5 mb-3 shrink-0">
                {[
                  { key: 'LMB', icon: Swords, name: hero.primary.name, desc: hero.primary.shortDesc, color: '#f8fafc' },
                  { key: 'E', icon: Sparkles, name: hero.signature.name, desc: `${hero.signature.shortDesc} · ${hero.signature.cooldown}s`, color: '#38bdf8' },
                  { key: 'Q', icon: Flame, name: hero.ultimate.name, desc: `${hero.ultimate.shortDesc} · Ult`, color: '#facc15' },
                  { key: 'SHFT', icon: Shield, name: 'Quick Dash', desc: 'Dodge & brief i-frames', color: '#a78bfa' },
                ].map((ab) => {
                  const Icon = ab.icon;
                  return (
                    <div key={ab.key} className="flex items-center gap-2 px-2 py-1.5 bg-[#0f172a] border-2 border-[#0c0b16] rounded-lg">
                      <span className="w-10 text-center font-mono-num text-[9px] font-bold py-0.5 bg-[#1e293b] rounded shrink-0" style={{ color: ab.color }}>
                        {ab.key}
                      </span>
                      <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: ab.color }} />
                      <div className="min-w-0 flex-1 truncate">
                        <span className="font-display font-bold text-sm text-white">{ab.name}</span>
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
                className="w-full py-2.5 bg-[#facc15] hover:bg-[#fde047] text-[#0c0b16] border-[3px] border-[#0c0b16] comic-shadow rounded-xl font-display font-bold uppercase text-xl flex items-center justify-center gap-2 cursor-pointer shrink-0"
              >
                <Play className="w-5 h-5 fill-current" />
                Play as {hero.name}
              </button>
            </aside>
          </div>
        )}

        {tab === 'arenas' && (
          <div className="flex-1 min-h-0 flex flex-col gap-4 max-w-[1360px] w-full mx-auto overflow-y-auto roster-scroll">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 flex-1 min-h-[260px]">
              {MAP_THEME_IDS.map((id) => {
                const t = MAP_THEMES[id];
                const active = selectedMap === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectMap(id)}
                    className={`group relative rounded-xl border-[4px] overflow-hidden text-left flex flex-col justify-end p-4 min-h-[240px] cursor-pointer transition-transform ${
                      active ? 'border-[#facc15] comic-shadow' : 'border-[#0c0b16] hover:-translate-y-0.5'
                    }`}
                  >
                    <BiomeArtCanvas themeId={id} animated={false} className="absolute inset-0 w-full h-full" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0b0f19]/96 via-[#0b0f19]/50 to-transparent" />
                    <div
                      className="absolute bottom-0 left-0 right-0 h-1.5"
                      style={{ backgroundColor: t.accent }}
                    />
                    <div className="relative z-10 space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: t.accent }}>
                        {t.timeOfDay} {active ? '· Selected' : ''}
                      </div>
                      <h3 className="font-display font-bold uppercase text-3xl leading-none text-white comic-text-stroke-sm">
                        {t.name}
                      </h3>
                      <p className="text-xs text-slate-200 leading-relaxed">{t.tagline}</p>
                      <div className="text-[11px] font-bold text-[#facc15] pt-1">
                        {t.features.join(' · ')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="bg-[#0b1120]/94 border-[4px] border-[#0c0b16] comic-shadow-lg rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4 shrink-0">
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-[#facc15]">
                  Selected Arena · {activeMap.name}
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  Features destructible props, random Medkit / Energy Orb / Overcharge Shield pickups, and unique terrain hazards.
                </p>
              </div>
              <button
                type="button"
                data-start="true"
                onClick={() => onPlay(selectedHero)}
                className="w-full sm:w-auto px-7 py-3 bg-[#facc15] hover:bg-[#fde047] text-[#0c0b16] border-[4px] border-[#0c0b16] comic-shadow rounded-xl font-display font-bold uppercase text-xl flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-5 h-5 fill-current" />
                Launch Arena
              </button>
            </div>
          </div>
        )}

        {tab === 'rank' && (
          <RankPanel
            profile={profile}
            matches={matches}
            leaderboard={leaderboard}
            leaderboardLoading={leaderboardLoading}
            onRefreshLeaderboard={onRefreshLeaderboard}
            onSignIn={onSignIn}
          />
        )}

        {tab === 'friends' && (
          <FriendsPanel
            profile={profile}
            friends={friends}
            authBusy={authBusy}
            onSignIn={onSignIn}
            onSignOut={onSignOut}
            onSaveIdentity={onSaveIdentity}
            onSearchAndAddFriend={onSearchAndAddFriend}
            onAcceptFriend={onAcceptFriend}
            onRemoveFriend={onRemoveFriend}
            onInviteFriend={onInviteFriend}
          />
        )}

        {tab === 'online' && (
          <div className="flex-1 min-h-0 flex items-start sm:items-center justify-center max-w-3xl w-full mx-auto overflow-y-auto roster-scroll py-2">
            <div className="w-full bg-[#0b1120]/94 border-[4px] border-[#0c0b16] comic-shadow-lg rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold uppercase text-3xl text-white comic-text-stroke-sm">
                    Ranked Online Matchmaking
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                    Matches you into {getTeamSizeLabel(selectedMode, teamSize)} lobbies scaled to{' '}
                    <span className="font-bold" style={{ color: myRank.tierDef.primary }}>
                      {myRank.label} ({profile.rp.toLocaleString()} RP)
                    </span>
                    .
                  </p>
                </div>
                <div className="flex items-center gap-1 bg-[#0f172a] border-2 border-[#0c0b16] rounded-lg p-1">
                  {TEAM_SIZE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectTeamSize(opt.id)}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase cursor-pointer ${
                        teamSize === opt.id
                          ? 'bg-sky-400 text-[#0c0b16]'
                          : 'text-slate-300 hover:bg-[#1e293b]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {room.status === 'matchmaking' ? (
                <div className="p-4 sm:p-5 bg-[#0f172a] border-[3px] border-[#facc15] rounded-xl space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-lg bg-[#facc15] border-[3px] border-[#0c0b16] flex items-center justify-center shrink-0">
                        <Radar className="w-6 h-6 text-[#0c0b16] animate-spin" />
                      </div>
                      <div>
                        <div className="font-display font-bold uppercase text-xl text-[#facc15] leading-none">
                          Finding Match · {room.queueCountdown}s
                        </div>
                        <div className="text-xs text-slate-300 mt-1">
                          {room.queueStage || 'Scanning open ranked lobbies...'}
                        </div>
                        <div className="text-[10px] font-bold text-amber-300 mt-0.5">
                          Bracket: {room.queueBandLabel}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num text-sm font-bold text-sky-300 px-2.5 py-1 bg-[#020617] border-2 border-[#0c0b16] rounded shrink-0">
                      {room.members.length}/{room.targetPlayers}
                    </span>
                  </div>

                  {/* Queue Progress Bar */}
                  <div className="h-3 bg-[#020617] border-2 border-[#0c0b16] rounded overflow-hidden">
                    <div
                      className="h-full bg-[#facc15] transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.max(12, ((5 - room.queueCountdown) / 5) * 100))}%`,
                      }}
                    />
                  </div>

                  {/* Live Slot Preview */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {Array.from({ length: room.targetPlayers }).map((_, idx) => {
                      const peer = room.members[idx];
                      const peerRank = peer ? getRankFromRp(peer.rp ?? profile.rp) : null;
                      return (
                        <div
                          key={idx}
                          className={`px-2.5 py-1.5 rounded border-2 flex items-center gap-2 ${
                            peer
                              ? 'bg-[#020617] border-sky-400 text-white'
                              : 'bg-[#020617]/60 border-slate-700 text-slate-400'
                          }`}
                        >
                          {peer && peerRank ? (
                            <>
                              <HeroPortrait heroId={peer.heroId} size={26} />
                              <div className="min-w-0 flex-1 leading-tight">
                                <div className="text-xs font-bold truncate">{peer.name}</div>
                                <div className="text-[9px] font-bold truncate" style={{ color: peerRank.tierDef.primary }}>
                                  {peerRank.label}
                                </div>
                              </div>
                            </>
                          ) : (
                            <span className="text-[10px] font-bold uppercase tracking-wider">
                              Slot {idx + 1} · {myRank.label} AI
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      data-start="true"
                      onClick={onLaunchMatchNow}
                      className="flex-1 py-2.5 bg-[#facc15] hover:bg-[#fde047] text-[#0c0b16] font-display font-bold uppercase text-lg border-[3px] border-[#0c0b16] comic-shadow-sm rounded-lg flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      Drop In Now
                    </button>
                    <button
                      type="button"
                      onClick={onCancelMatchmaking}
                      className="px-4 py-2.5 bg-[#1e293b] hover:bg-rose-900 text-white font-display font-bold uppercase text-sm border-[3px] border-[#0c0b16] rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      Cancel
                    </button>
                  </div>
                </div>
              ) : room.status === 'idle' || room.status === 'error' ? (
                <div className="space-y-3">
                  {/* Active Player Rank Card Banner */}
                  <div className="px-3.5 py-2.5 bg-[#0f172a] border-2 border-slate-700 rounded-xl flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <RankBadge tier={myRank.tier} divisionRoman={myRank.divisionRoman} size={34} />
                      <div className="min-w-0">
                        <div className="font-display font-bold text-sm text-white truncate">
                          {profile.username}{' '}
                          <span className="font-mono-num text-[10px] text-slate-400">#{profile.tag}</span>
                        </div>
                        <div className="text-[10px] font-bold" style={{ color: myRank.tierDef.primary }}>
                          {myRank.label} · {profile.rp.toLocaleString()} RP · Entry:{' '}
                          {myRank.tierDef.entryFee === 0 ? 'Free' : `-${myRank.tierDef.entryFee} RP`}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onChangeTab('friends')}
                      className="px-2.5 py-1 bg-[#1e293b] hover:bg-[#334155] border border-[#0c0b16] rounded text-[10px] font-bold uppercase text-slate-200 flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Edit3 className="w-3 h-3" /> Edit
                    </button>
                  </div>

                  {/* Prominent Auto Matchmaking Card */}
                  <div className="p-4 bg-[#0f172a] border-[3px] border-[#facc15] rounded-xl flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="font-display font-bold uppercase text-xl text-[#facc15] flex items-center gap-2">
                        <Radar className="w-5 h-5" />
                        Ranked Auto Matchmaking
                      </div>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Pairs players near <strong className="text-white">{myRank.label}</strong> in{' '}
                        {getTeamSizeLabel(selectedMode, teamSize)} on {activeMap.shortName}, filling remaining slots with {myRank.label}-scaled AI.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onStartMatchmaking}
                      className="px-6 py-3 bg-[#facc15] hover:bg-[#fde047] text-[#0c0b16] font-display font-bold uppercase text-lg border-[3px] border-[#0c0b16] comic-shadow-sm rounded-lg flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Radar className="w-4 h-4" />
                      Find Match
                    </button>
                  </div>

                  {/* Private Host / Join Room Code */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-4 bg-[#0f172a] border-[3px] border-[#0c0b16] rounded-xl space-y-2.5 flex flex-col justify-between">
                      <div>
                        <div className="font-display font-bold uppercase text-lg text-white">
                          Host Private Room
                        </div>
                        <p className="text-[11px] text-slate-300 mt-1">
                          Creates a shareable code using your callsign <strong className="text-[#facc15]">{profile.username}</strong> and rank <strong className="text-white">{myRank.label}</strong>.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={onHostRoom}
                        className="w-full py-2 bg-[#1e293b] hover:bg-[#334155] text-[#facc15] font-display font-bold uppercase text-base border-[3px] border-[#0c0b16] rounded-lg cursor-pointer"
                      >
                        Create Room Code
                      </button>
                    </div>

                    <div className="p-4 bg-[#0f172a] border-[3px] border-[#0c0b16] rounded-xl space-y-2.5">
                      <div className="font-display font-bold uppercase text-lg text-sky-300">
                        Join Room
                      </div>
                      <label className="block text-[11px] font-bold uppercase text-slate-400">
                        Room Code
                        <input
                          type="text"
                          value={joinCode}
                          onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 6))}
                          className="mt-1 w-full h-9 px-3 bg-[#020617] border-2 border-[#0c0b16] rounded font-mono-num text-sm tracking-widest text-white uppercase focus:outline-none focus:border-sky-400"
                          placeholder="ABC123"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => onJoinRoom(joinCode)}
                        className="w-full py-2 bg-sky-400 hover:bg-sky-300 text-[#0c0b16] font-display font-bold uppercase text-base border-[3px] border-[#0c0b16] rounded-lg cursor-pointer"
                      >
                        Join Room
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-[#0f172a] border-[3px] border-[#facc15] rounded-xl space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[10px] font-bold uppercase text-slate-400">Room Code</div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="font-mono-num text-3xl text-[#facc15] tracking-widest">
                          {room.code}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyCode}
                          aria-label="Copy room code"
                          className="p-2 bg-[#1e293b] hover:bg-[#334155] border-2 border-[#0c0b16] rounded text-white cursor-pointer"
                        >
                          {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onLeaveRoom}
                      className="px-3 py-1.5 bg-[#1e293b] hover:bg-rose-900 border-2 border-[#0c0b16] rounded text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Leave
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {room.members.map((m) => {
                      const mr = getRankFromRp(m.rp ?? profile.rp);
                      return (
                        <div
                          key={m.id}
                          className="flex items-center justify-between px-3 py-2 bg-[#020617] border-2 border-[#0c0b16] rounded"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <HeroPortrait heroId={m.heroId} size={32} />
                            <div className="min-w-0">
                              <div className="font-bold text-sm text-white truncate">
                                {m.name} {m.isHost ? '· Host' : ''}
                              </div>
                              <div className="flex items-center gap-1">
                                <RankBadge tier={mr.tier} divisionRoman={mr.divisionRoman} size={16} />
                                <span className="text-[10px] font-bold" style={{ color: mr.tierDef.primary }}>
                                  {mr.label}
                                </span>
                              </div>
                            </div>
                          </div>
                          <span className="text-xs font-bold text-emerald-400 shrink-0">
                            {getHero(m.heroId).name} · Ready
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      data-start="true"
                      onClick={() => onPlay(selectedHero)}
                      className="flex-1 py-3 bg-[#facc15] hover:bg-[#fde047] text-[#0c0b16] font-display font-bold uppercase text-xl border-[3px] border-[#0c0b16] comic-shadow-sm rounded-lg flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Play className="w-5 h-5 fill-current" />
                      Launch Match ({room.members.length} Peer{room.members.length === 1 ? '' : 's'} + Bots)
                    </button>
                  </div>
                </div>
              )}

              {room.message && room.status !== 'matchmaking' && (
                <p className={`text-xs font-bold ${room.status === 'error' ? 'text-rose-400' : 'text-emerald-300'}`}>
                  {room.message}
                </p>
              )}

              <div className="pt-2 border-t-2 border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>WebRTC DataChannel: {room.rtcReady ? 'Supported in Browser' : 'Unavailable'}</span>
                <span>Local Split-Screen: P1 WASD+F/E/Q · P2 Arrows+//,./Enter</span>
              </div>
            </div>
          </div>
        )}

        {/* Flat borderless bottom control hint line */}
        <footer className="mt-1.5 text-center text-[10px] sm:text-xs font-bold tracking-wide text-white/80 comic-text-stroke-sm shrink-0 pb-[max(0.15rem,env(safe-area-inset-bottom))]">
          <span className="sm:hidden [@media(max-height:520px)]:inline">
            Dual Joysticks Auto-Enabled · Tap Abilities to Strike
          </span>
          <span className="hidden sm:inline [@media(max-height:520px)]:hidden">
            {splitScreen
              ? 'P1: WASD Fly/Move · F Fire · E Skill · Q Ult  |  P2: Arrows Fly/Move · / Fire · . Skill · , Ult · Esc Pause'
              : 'WASD Move/Fly · Mouse Aim · LMB Primary · E / RMB Signature · Q Ultimate · Shift Dash · Esc Pause'}
          </span>
        </footer>
      </div>
    </div>
  );
}
