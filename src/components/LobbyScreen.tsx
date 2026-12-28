import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Crown,
  Flame,
  Globe,
  HeadphoneOff,
  Headphones,
  LogOut,
  Map as MapIcon,
  Maximize2,
  Menu,
  Mic,
  MicOff,
  Play,
  Radar,
  Shield,
  Skull,
  SlidersHorizontal,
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
import { getMultiplayerFormatLabel, type OnlineSessionState } from '../game/onlineSync';
import type { FriendRecord, LeaderboardEntry, PlayerProfile } from '../game/profileStore';
import { getRankFromRp, type LocalMatchHistoryItem } from '../game/ranks';
import type { GameModeId, HeroId, MapThemeId, TeamSize, Universe } from '../game/types';
import { BiomeArtCanvas } from './BiomeArtCanvas';
import { FriendsPanel } from './FriendsPanel';
import { HeroPortrait } from './HeroPortrait';
import { HeroStage } from './HeroStage';
import { FullscreenButton, requestFullscreenLandscape } from './MobileOrientationGate';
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
  online: OnlineSessionState;
  profile: PlayerProfile;
  friends: FriendRecord[];
  matches: LocalMatchHistoryItem[];
  leaderboard: LeaderboardEntry[];
  leaderboardLoading: boolean;
  authBusy: boolean;
  guestOnlineReady: boolean;
  authError: string;
  supabaseReady: boolean;
  supabaseNotice: string | null;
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
  onSwitchRoomTeam: () => void;
  onToggleRoomReady: () => void;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
  onStartOnlineMatch: () => void;
  onStartMatchmaking: () => void;
  onCancelMatchmaking: () => void;
  onLaunchMatchNow: () => void;
  onPlay: (heroId?: HeroId) => void;
  onSignIn: () => void;
  onPlayAsGuest: (nickname: string) => void;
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
    accent: '#f4c842',
  },
  {
    id: 'tdm',
    label: 'Team Deathmatch',
    shortDesc: 'Blue vs Red (1v1, 2v2, or 3v3). Friendly fire off.',
    players: 'Team Battle',
    icon: Swords,
    accent: '#2de2e6',
  },
  {
    id: 'core',
    label: 'Energy Core',
    shortDesc: 'Hold the moving central zone to 100 pts.',
    players: 'King of Hill',
    icon: Crown,
    accent: '#4de6c5',
  },
  {
    id: 'boss',
    label: 'Boss Raid',
    shortDesc: 'Survive waves and defeat Dr. Doom Overlord.',
    players: 'Co-op Raid',
    icon: Flame,
    accent: '#ff8c6b',
  },
];

const UNIVERSE_FILTERS: { id: 'all' | Universe; label: string; accent: string }[] = [
  { id: 'all', label: `All (${HERO_IDS.length})`, accent: '#f4c842' },
  ...UNIVERSE_GROUPS.map((g) => ({
    id: g.id,
    label: `${g.label} (${g.heroIds.length})`,
    accent: g.accent,
  })),
];

const NAV_ITEMS: { id: LobbyTab; label: string; icon: typeof Swords }[] = [
  { id: 'play', label: 'Play', icon: Swords },
  { id: 'fighters', label: 'Fighters', icon: Users },
  { id: 'arenas', label: 'Arenas', icon: MapIcon },
  { id: 'rank', label: 'Rank', icon: Trophy },
  { id: 'friends', label: 'Friends', icon: UserPlus },
  { id: 'online', label: 'Online', icon: Globe },
];

const TEAM_SIZE_OPTIONS: { id: TeamSize; label: string; mpLabel: string; icon: typeof User }[] = [
  { id: 'solo', label: 'Solo', mpLabel: '1v1', icon: User },
  { id: 'duo', label: 'Duo', mpLabel: '2v2', icon: Users },
  { id: 'squad', label: 'Squad', mpLabel: 'Squad v Squad', icon: Shield },
];

function useIsCompactViewport(): boolean {
  const getCompact = () => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 1024 || window.innerHeight <= 520;
  };
  const [compact, setCompact] = useState(getCompact);

  useEffect(() => {
    const onResize = () => setCompact(getCompact());
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  return compact;
}

/** Tiny 1px pixel corner brackets for tactical arcade HUD framing */
function PixelCorners({ color = '#2de2e6' }: { color?: string }) {
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-px -left-px w-2 h-2 border-t-2 border-l-2"
        style={{ borderColor: color }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-px -right-px w-2 h-2 border-t-2 border-r-2"
        style={{ borderColor: color }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-px -left-px w-2 h-2 border-b-2 border-l-2"
        style={{ borderColor: color }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-px -right-px w-2 h-2 border-b-2 border-r-2"
        style={{ borderColor: color }}
      />
    </>
  );
}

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
      <span className="w-14 text-[10px] font-bold uppercase tracking-wider text-[#8b88a8] shrink-0">
        {label}
      </span>
      <div className="flex-1 h-2 bg-[#0e0817] border border-[#3c3a54] overflow-hidden">
        <div
          className="h-full"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
      <span className="w-16 text-right font-mono-num text-[10px] font-bold text-[#eef2f6] shrink-0">
        {display ?? value}
      </span>
    </div>
  );
}

function LogoEmblem({ compact = false }: { compact?: boolean }) {
  const s = compact ? 22 : 26;
  return (
    <div className="flex items-center gap-2 select-none shrink-0">
      <svg
        width={s}
        height={s}
        viewBox="0 0 16 16"
        fill="none"
        className="shrink-0 pixel-crisp"
        aria-hidden="true"
      >
        {/* Hard stepped 16-bit shield + bolt */}
        <path d="M2 1H14V2H15V9H14V11H12V13H10V14H9V15H7V14H6V13H4V11H2V9H1V2H2V1Z" fill="#0e0817" />
        <path d="M3 2H13V3H14V8H13V10H11V12H9V13H7V12H5V10H3V8H2V3H3V2Z" fill="#f4c842" />
        <path d="M9 3H7V6H5V8H8V12H9V9H11V7H8V4H9V3Z" fill="#0e0817" />
        <path d="M8 4H7V7H6V7.5H9V11H9.5V8H10.5V7.5H7.5V4H8Z" fill="#ff8c6b" />
      </svg>
      <div className="flex items-baseline gap-0.5 leading-none whitespace-nowrap">
        <span
          className={`font-display font-bold uppercase tracking-tight text-[#eef2f6] pixel-hud-stroke ${
            compact ? 'text-sm' : 'text-base sm:text-lg'
          }`}
        >
          BATTLE
        </span>
        <span
          className={`font-display font-bold text-[#ff8c6b] pixel-hud-stroke ${
            compact ? 'text-sm' : 'text-base sm:text-lg'
          }`}
        >
          -
        </span>
        <span
          className={`font-display font-bold uppercase tracking-tight text-[#f4c842] pixel-hud-stroke ${
            compact ? 'text-sm' : 'text-base sm:text-lg'
          }`}
        >
          WORLD
        </span>
      </div>
    </div>
  );
}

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
  online,
  profile,
  friends,
  matches,
  leaderboard,
  leaderboardLoading,
  authBusy,
  guestOnlineReady,
  authError,
  supabaseReady,
  supabaseNotice,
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
  onSwitchRoomTeam,
  onToggleRoomReady,
  onToggleMic,
  onToggleSpeaker,
  onStartOnlineMatch,
  onStartMatchmaking,
  onCancelMatchmaking,
  onLaunchMatchNow,
  onPlay,
  onSignIn,
  onPlayAsGuest,
  onSignOut,
  onSaveIdentity,
  onSearchAndAddFriend,
  onAcceptFriend,
  onRemoveFriend,
  onInviteFriend,
  onRefreshLeaderboard,
}: LobbyScreenProps) {
  const isCompact = useIsCompactViewport();
  const [universeFilter, setUniverseFilter] = useState<'all' | Universe>('all');
  const [joinCode, setJoinCode] = useState('');
  const [guestName, setGuestName] = useState(() => profile.username || 'GuestHero');
  const [copied, setCopied] = useState(false);

  // Mobile-specific dropdown / bottom-sheet states
  const [menuOpen, setMenuOpen] = useState(false);
  const [setupSheetOpen, setSetupSheetOpen] = useState(false);
  const [showSheetSkills, setShowSheetSkills] = useState(false);
  const [fighterSheetOpen, setFighterSheetOpen] = useState(false);
  const [onlineActionTab, setOnlineActionTab] = useState<'host' | 'join' | 'match'>('host');
  const menuRef = useRef<HTMLDivElement | null>(null);

  const hero = getHero(selectedHero);
  const activeMap = getMapTheme(selectedMap);
  const activeModeObj = MODE_OPTIONS.find((m) => m.id === selectedMode) ?? MODE_OPTIONS[0];
  const myRank = getRankFromRp(profile.rp);
  const pendingInCount = friends.filter((f) => f.status === 'pending_in').length;
  const activeNavObj = NAV_ITEMS.find((n) => n.id === tab) ?? NAV_ITEMS[0];

  const filteredHeroIds = useMemo(() => {
    if (universeFilter === 'all') return HERO_IDS;
    return HERO_IDS.filter((id) => HERO_REGISTRY[id].universe === universeFilter);
  }, [universeFilter]);

  const activeRoomCode = online.active && online.room ? online.room.roomCode : room.code;
  const handleCopyCode = () => {
    if (!activeRoomCode) return;
    void navigator.clipboard?.writeText(activeRoomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [menuOpen]);

  const navigateTab = (next: LobbyTab) => {
    setMenuOpen(false);
    setSetupSheetOpen(false);
    setFighterSheetOpen(false);
    onChangeTab(next);
  };

  const handleSelectFighter = (id: HeroId) => {
    onSelectHero(id);
    if (isCompact) setFighterSheetOpen(true);
  };

  const heroStatsBlock = (
    <div className="space-y-1.5">
      <StatBar label="HP" value={hero.stats.hp} max={150} display={`${hero.stats.hp}`} color="#4de6c5" />
      <StatBar label="ATK" value={hero.stats.atk} max={28} display={`${hero.stats.atk}`} color="#ff8c6b" />
      <StatBar label="SPD" value={hero.stats.speed} max={10} display={`${hero.stats.speed}/10`} color="#f4c842" />
      <StatBar label="RNG" value={hero.stats.range} max={10} display={hero.rangeLabel} color="#2de2e6" />
      <StatBar label="FLIGHT" value={hero.stats.flight} max={10} display={`${hero.stats.flight}/10`} color="#a78bfa" />
    </div>
  );

  const heroAbilitiesList = (
    <div className="space-y-1.5">
      {[
        { key: 'LMB', icon: Swords, name: hero.primary.name, desc: hero.primary.shortDesc, color: '#eef2f6' },
        { key: 'E', icon: Sparkles, name: hero.signature.name, desc: `${hero.signature.shortDesc} · ${hero.signature.cooldown}s`, color: '#2de2e6' },
        { key: 'Q', icon: Flame, name: hero.ultimate.name, desc: `${hero.ultimate.shortDesc} · Ult`, color: '#f4c842' },
        { key: 'SHFT', icon: Shield, name: 'Quick Dash', desc: 'Dodge & brief i-frames', color: '#4de6c5' },
      ].map((ab) => {
        const Icon = ab.icon;
        return (
          <div
            key={ab.key}
            className="flex items-center gap-2 px-2 py-1.5 bg-[#0e0817] border border-[#3c3a54]"
          >
            <span
              className="w-10 text-center font-mono-num text-[9px] font-bold py-0.5 bg-[#160d24] border border-[#3c3a54] shrink-0"
              style={{ color: ab.color }}
            >
              {ab.key}
            </span>
            <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: ab.color }} />
            <div className="min-w-0 flex-1 truncate">
              <span className="font-display font-bold text-[11px] uppercase text-[#eef2f6]">{ab.name}</span>
              <span className="font-pixel-body text-[11px] text-[#8b88a8] ml-1.5">{ab.desc}</span>
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="fixed inset-0 z-20 flex flex-col overflow-hidden bg-[#0e0817] text-[#eef2f6]">
      {/* Full-bleed Bayer 4x4 ordered-dithered cosmic pixel-art backdrop */}
      <BiomeArtCanvas
        themeId={selectedMap}
        animated
        className="absolute inset-0 w-full h-full"
      />

      {/* =================================================================
          TOP ARCADE NAVIGATION STRIP (Strict 0px geometry, 1px borders)
         ================================================================= */}
      {isCompact ? (
        <header className="relative z-30 safe-area-top px-2.5 h-11 flex items-center justify-between gap-2 border-b border-[#3c3a54] bg-[#0e0817] shrink-0">
          {tab === 'play' ? (
            <LogoEmblem compact />
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => navigateTab('play')}
                aria-label="Back to Play screen"
                className="h-8 px-2 flex items-center gap-1 bg-[#160d24] hover:bg-[#1b334f] border border-[#3c3a54] hover:border-[#2de2e6] font-display font-bold uppercase text-[10px] text-[#eef2f6] cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
              <span className="font-display font-bold uppercase text-sm text-[#f4c842] truncate">
                {activeNavObj.label}
              </span>
            </div>
          )}

          <div className="flex items-center gap-1 shrink-0">
            {tab === 'play' && (
              <button
                type="button"
                onClick={() => navigateTab('rank')}
                aria-label={`Rank ${myRank.label}, ${profile.rp} RP`}
                className="h-8 px-2 flex items-center gap-1 bg-[#160d24] hover:bg-[#1b334f] border border-[#3c3a54] cursor-pointer whitespace-nowrap"
              >
                <RankBadge tier={myRank.tier} divisionRoman={myRank.divisionRoman} size={18} />
                <span className="font-mono-num text-[9px] font-bold" style={{ color: myRank.tierDef.primary }}>
                  {profile.rp}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => navigateTab('friends')}
              aria-label={`Profile ${profile.username}`}
              className="h-8 pl-1 pr-2 flex items-center gap-1.5 bg-[#160d24] hover:bg-[#1b334f] border border-[#3c3a54] cursor-pointer whitespace-nowrap"
            >
              <HeroPortrait heroId={profile.avatarHero} size={20} />
              <span className="font-display font-bold uppercase text-[10px] text-[#eef2f6] max-w-[96px] truncate hidden sm:inline">
                {profile.username}
              </span>
            </button>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Open navigation menu"
                className={`relative h-8 px-2 flex items-center gap-1 border font-display font-bold uppercase text-[10px] cursor-pointer whitespace-nowrap ${
                  menuOpen
                    ? 'bg-[#2de2e6] text-[#0e0817] border-[#2de2e6]'
                    : 'bg-[#160d24] text-[#eef2f6] border-[#3c3a54] hover:border-[#2de2e6]'
                }`}
              >
                <Menu className="w-3.5 h-3.5" />
                <span>Menu</span>
                <ChevronDown className={`w-3 h-3 ${menuOpen ? 'rotate-180' : ''}`} />
                {pendingInCount > 0 && !menuOpen && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-[#ff8c6b] text-[#0e0817] font-mono-num text-[9px] font-bold flex items-center justify-center border border-[#0e0817]">
                    {pendingInCount}
                  </span>
                )}
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="animate-dropdown-in absolute right-0 top-[calc(100%+4px)] w-64 bg-[#0e0817] border border-[#2de2e6] p-2 z-50"
                >
                  <PixelCorners color="#f4c842" />
                  <div className="grid grid-cols-2 gap-1">
                    {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                      const active = tab === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          role="menuitem"
                          onClick={() => navigateTab(id)}
                          className={`relative h-8 px-2 border flex items-center gap-1.5 font-display font-bold uppercase text-[10px] cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-[#f4c842] text-[#0e0817] border-[#f4c842]'
                              : 'bg-[#140c21] text-[#eef2f6] border-[#3c3a54] hover:border-[#2de2e6]'
                          }`}
                        >
                          <Icon className="w-3 h-3 shrink-0" />
                          <span className="truncate">{label}</span>
                          {id === 'friends' && pendingInCount > 0 && (
                            <span className="ml-auto px-1 bg-[#ff8c6b] text-[#0e0817] font-mono-num text-[8px]">
                              {pendingInCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <div className="my-1.5 h-px bg-[#3c3a54]" />
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        void requestFullscreenLandscape();
                        setMenuOpen(false);
                      }}
                      className="h-8 px-2 border border-[#3c3a54] bg-[#140c21] hover:border-[#2de2e6] text-[#eef2f6] text-[9px] font-bold uppercase flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Maximize2 className="w-3 h-3" />
                      Full
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onToggleMute();
                        setMenuOpen(false);
                      }}
                      className="h-8 px-2 border border-[#3c3a54] bg-[#140c21] hover:border-[#2de2e6] text-[#eef2f6] text-[9px] font-bold uppercase flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      {muted ? (
                        <VolumeX className="w-3 h-3 text-[#ff8c6b]" />
                      ) : (
                        <Volume2 className="w-3 h-3 text-[#4de6c5]" />
                      )}
                      {muted ? 'Muted' : 'Sound'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>
      ) : (
        <header className="relative z-10 safe-area-top px-4 h-12 flex items-center justify-between gap-3 border-b border-[#3c3a54] bg-[#0e0817] shrink-0">
          <LogoEmblem />

          <nav className="flex items-center gap-1" aria-label="Lobby sections">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigateTab(id)}
                  className={`relative h-8 px-3 flex items-center justify-center gap-1.5 font-display font-bold uppercase tracking-wide text-[11px] border whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#2de2e6] text-[#0e0817] border-[#2de2e6]'
                      : 'bg-[#140c21] hover:bg-[#1b334f] text-[#eef2f6] border-[#3c3a54] hover:border-[#2de2e6]'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span>{label}</span>
                  {id === 'friends' && pendingInCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 bg-[#ff8c6b] text-[#0e0817] font-mono-num text-[9px] font-bold flex items-center justify-center border border-[#0e0817]">
                      {pendingInCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => navigateTab('rank')}
              aria-label={`Rank ${myRank.label}, ${profile.rp} RP`}
              className="flex items-center gap-1.5 px-2 h-8 bg-[#140c21] hover:bg-[#1b334f] border border-[#3c3a54] hover:border-[#f4c842] whitespace-nowrap cursor-pointer"
            >
              <RankBadge tier={myRank.tier} divisionRoman={myRank.divisionRoman} size={20} />
              <div className="text-left leading-none">
                <div className="font-display font-bold text-[9px] uppercase" style={{ color: myRank.tierDef.primary }}>
                  {myRank.label}
                </div>
                <div className="font-mono-num text-[8px] text-[#8b88a8]">
                  {profile.rp.toLocaleString()} RP
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigateTab('friends')}
              aria-label={`Profile ${profile.username}`}
              className="flex items-center gap-1.5 pl-1 pr-2 h-8 bg-[#140c21] hover:bg-[#1b334f] border border-[#3c3a54] hover:border-[#2de2e6] whitespace-nowrap cursor-pointer"
            >
              <HeroPortrait heroId={profile.avatarHero} size={22} />
              <span className="font-display font-bold uppercase text-[10px] text-[#eef2f6] max-w-[92px] truncate">
                {profile.username}
              </span>
            </button>

            <FullscreenButton className="w-8 h-8 bg-[#140c21] hover:bg-[#1b334f] border border-[#3c3a54] hover:border-[#2de2e6]" />

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="w-8 h-8 flex items-center justify-center bg-[#140c21] hover:bg-[#1b334f] text-[#eef2f6] border border-[#3c3a54] hover:border-[#2de2e6] cursor-pointer shrink-0"
            >
              {muted ? (
                <VolumeX className="w-3.5 h-3.5 text-[#ff8c6b]" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-[#4de6c5]" />
              )}
            </button>
          </div>
        </header>
      )}

      {/* =================================================================
          MAIN CONTENT AREA
         ================================================================= */}
      <div
        className={`relative z-10 flex-1 min-h-0 flex flex-col overflow-hidden ${
          isCompact ? 'px-3 py-1.5' : 'px-6 py-3'
        }`}
      >
        {/* ======================== TAB: PLAY ======================== */}
        {tab === 'play' && isCompact && (
          <div className="flex-1 min-h-0 flex flex-col justify-between gap-1">
            {/* Hero Spotlight directly over cosmic dithered nebula */}
            <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center relative">
              <div className="font-display text-[9px] font-bold uppercase tracking-widest text-[#4de6c5] pixel-hud-stroke">
                {hero.universe} · {hero.archetypeLabel}
              </div>
              <div className="flex items-center justify-center gap-2 mt-0.5">
                <h1 className="font-display font-bold uppercase text-2xl sm:text-3xl leading-none text-[#eef2f6] pixel-hud-stroke">
                  {hero.name}
                </h1>
                <button
                  type="button"
                  onClick={() => navigateTab('fighters')}
                  className="h-6 px-2 bg-[#0e0817] hover:bg-[#1b334f] text-[#2de2e6] border border-[#3c3a54] hover:border-[#2de2e6] font-display font-bold uppercase text-[9px] cursor-pointer whitespace-nowrap"
                >
                  Swap
                </button>
              </div>
              <div className="flex items-center justify-center flex-1 min-h-0 w-full">
                <HeroStage heroId={selectedHero} height={162} scale={2.1} />
              </div>
            </div>

            {/* Slim Sharp Bottom-Up Action Dock */}
            <div className="shrink-0 flex items-center gap-2 pb-[max(0.2rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => setSetupSheetOpen(true)}
                className="flex-1 min-w-0 h-11 px-2.5 bg-[#0e0817] hover:bg-[#160d24] border border-[#2de2e6] flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 bg-[#f4c842] border border-[#0e0817] flex items-center justify-center shrink-0">
                    <activeModeObj.icon className="w-3.5 h-3.5 text-[#0e0817]" />
                  </div>
                  <div className="min-w-0 leading-tight">
                    <div className="font-display font-bold uppercase text-[10px] text-[#eef2f6] truncate">
                      {activeModeObj.label} · {teamSize}
                    </div>
                    <div className="font-pixel-body text-[11px] text-[#4de6c5] truncate">
                      {activeMap.shortName}
                      {splitScreen ? ' · Split-Screen' : ''}
                    </div>
                  </div>
                </div>
                <span className="flex items-center gap-1 text-[9px] font-bold uppercase text-[#f4c842] shrink-0">
                  <SlidersHorizontal className="w-3 h-3" />
                  <ChevronUp className="w-3.5 h-3.5" />
                </span>
              </button>

              <button
                type="button"
                data-start="true"
                onClick={() => onPlay(selectedHero)}
                className="h-11 px-6 sm:px-8 arcade-cta font-display font-bold uppercase text-base tracking-wider flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                Play
              </button>
            </div>
          </div>
        )}

        {/* DESKTOP PLAY LAYOUT */}
        {tab === 'play' && !isCompact && (
          <div className="flex-1 min-h-0 grid grid-cols-12 gap-6 max-w-[1380px] w-full mx-auto items-center overflow-hidden">
            {/* LEFT: Open Cosmic Character Showcase (Zero flat black container!) */}
            <section className="col-span-7 flex flex-col justify-between h-full max-h-[680px] min-h-0 py-2">
              <div className="space-y-1">
                <div className="font-display text-[11px] font-bold uppercase tracking-widest text-[#4de6c5] pixel-hud-stroke">
                  {hero.universe} · {hero.archetypeLabel}
                </div>
                <div className="flex items-center gap-3">
                  <h1 className="font-display font-bold uppercase text-5xl xl:text-6xl leading-none text-[#eef2f6] pixel-hud-stroke tracking-tight">
                    {hero.name}
                  </h1>
                  <button
                    type="button"
                    onClick={() => navigateTab('fighters')}
                    className="px-2.5 h-7 bg-[#0e0817] hover:bg-[#1b334f] text-[#2de2e6] border border-[#3c3a54] hover:border-[#2de2e6] font-display font-bold uppercase text-[10px] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Swap
                  </button>
                </div>
                <p className="font-pixel-body text-sm text-[#eef2f6]/85 max-w-md pixel-hud-stroke leading-snug">
                  {hero.tagline}
                </p>
              </div>

              <div className="flex flex-1 items-center justify-center min-h-0">
                <HeroStage heroId={selectedHero} height={290} scale={3.25} />
              </div>

              {/* Ultra-clean flat sharp void ability tiles */}
              <div className="grid grid-cols-4 gap-2 items-stretch">
                {[
                  { key: 'LMB', label: hero.primary.name, sub: hero.primary.shortDesc, color: '#2de2e6' },
                  { key: 'E / RMB', label: hero.signature.name, sub: `${hero.signature.cooldown}s CD`, color: '#4de6c5' },
                  { key: 'Q', label: hero.ultimate.name, sub: 'Ultimate', color: '#f4c842' },
                  { key: 'SHIFT', label: 'Quick Dash', sub: hero.mobilityLabel, color: '#ff8c6b' },
                ].map((slot) => (
                  <div
                    key={slot.key}
                    className="px-2.5 py-2 bg-[#0e0817] border border-[#3c3a54] flex flex-col justify-between min-w-0"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="font-mono-num text-[10px] font-bold uppercase whitespace-nowrap"
                        style={{ color: slot.color }}
                      >
                        {slot.key}
                      </span>
                      <span className="font-pixel-body text-[10px] text-[#8b88a8] truncate">
                        {slot.sub}
                      </span>
                    </div>
                    <div className="font-display font-bold uppercase text-[10px] leading-tight text-[#eef2f6] mt-1 tracking-normal">
                      {slot.label}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* RIGHT: Hairline Tactical HUD Match Control Panel */}
            <div className="relative col-span-5 max-h-full flex flex-col min-h-0">
              <PixelCorners color="#f4c842" />
              <aside className="max-h-full overflow-y-auto roster-scroll bg-[#0e0817]/92 border border-[#2de2e6]/80 p-4 flex flex-col gap-3.5">

              {/* Game Mode Selector */}
              <div>
                <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-[#3c3a54]">
                  <span className="font-display text-[10px] font-bold uppercase tracking-widest text-[#eef2f6]">
                    Game Mode
                  </span>
                  <span className="font-mono-num text-[10px] font-bold uppercase text-[#f4c842]">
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
                        className={`w-full px-2.5 py-2 flex items-center gap-2.5 text-left border cursor-pointer ${
                          active
                            ? 'bg-[#1b334f] border-[#f4c842]'
                            : 'bg-[#140c21] border-[#3c3a54] hover:border-[#2de2e6] hover:bg-[#1a1129]'
                        }`}
                      >
                        <div
                          className={`w-7 h-7 border flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-[#f4c842] border-[#f4c842] text-[#0e0817]'
                              : 'bg-[#0e0817] border-[#3c3a54] text-[#8b88a8]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div
                            className={`font-display font-bold uppercase text-xs leading-none ${
                              active ? 'text-[#f4c842]' : 'text-[#eef2f6]'
                            }`}
                          >
                            {m.label}
                          </div>
                          <div className="font-pixel-body text-[11px] text-[#8b88a8] truncate mt-0.5">
                            {m.shortDesc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Team Size Segmented Buttons */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-display text-[10px] font-bold uppercase tracking-widest text-[#eef2f6]">
                    Team Size
                  </span>
                  <span className="font-pixel-body text-[11px] font-bold text-[#4de6c5]">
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
                        className={`h-8 flex items-center justify-center gap-1.5 border font-display font-bold uppercase text-[10px] cursor-pointer ${
                          active
                            ? 'bg-[#2de2e6] text-[#0e0817] border-[#2de2e6]'
                            : 'bg-[#140c21] text-[#eef2f6] border-[#3c3a54] hover:border-[#2de2e6]'
                        }`}
                      >
                        <Icon className="w-3 h-3 shrink-0" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Arena Map Cards with miniature dithered pixel previews */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-display text-[10px] font-bold uppercase tracking-widest text-[#eef2f6]">
                    Arena Map
                  </span>
                  <button
                    type="button"
                    onClick={onToggleSplitScreen}
                    aria-pressed={splitScreen}
                    className={`px-2 py-0.5 text-[9px] font-display font-bold uppercase border cursor-pointer ${
                      splitScreen
                        ? 'bg-[#2de2e6] text-[#0e0817] border-[#2de2e6]'
                        : 'bg-[#140c21] text-[#8b88a8] border-[#3c3a54] hover:border-[#2de2e6]'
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
                        className={`relative h-16 border overflow-hidden text-left cursor-pointer flex flex-col justify-end ${
                          active
                            ? 'border-[#f4c842]'
                            : 'border-[#3c3a54] hover:border-[#2de2e6] opacity-80 hover:opacity-100'
                        }`}
                      >
                        <BiomeArtCanvas themeId={mid} mini showLayout className="absolute inset-0 w-full h-full" />
                        <div className="relative z-10 px-1.5 py-0.5 bg-[#0e0817]/92 border-t border-[#3c3a54]">
                          <span
                            className={`block font-display font-bold uppercase text-[9px] leading-tight truncate ${
                              active ? 'text-[#f4c842]' : 'text-[#eef2f6]'
                            }`}
                          >
                            {t.shortName}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bold Sharp 16-bit Arcade Gold CTA */}
              <button
                type="button"
                data-start="true"
                onClick={() => onPlay(selectedHero)}
                className="w-full py-3 arcade-cta font-display font-bold uppercase text-xl tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                Play Match
              </button>
              </aside>
            </div>
          </div>
        )}

        {/* ======================== TAB: FIGHTERS ======================== */}
        {tab === 'fighters' && (
          <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-3 lg:gap-4 max-w-[1380px] w-full mx-auto overflow-hidden">
            {/* Roster Grid */}
            <section className="relative flex-1 lg:col-span-7 flex flex-col min-h-0 bg-[#0e0817]/92 border border-[#3c3a54] p-3 lg:p-4">
              <PixelCorners color="#2de2e6" />
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#3c3a54] shrink-0">
                {isCompact ? (
                  <label className="flex items-center gap-2 text-[9px] font-bold uppercase text-[#8b88a8]">
                    Universe
                    <select
                      aria-label="Filter fighters by universe"
                      value={universeFilter}
                      onChange={(e) => setUniverseFilter(e.target.value as 'all' | Universe)}
                      className="h-8 px-2.5 bg-[#140c21] border border-[#3c3a54] font-display font-bold uppercase text-[10px] text-[#eef2f6] focus:outline-none focus:border-[#f4c842]"
                    >
                      {UNIVERSE_FILTERS.map((uf) => (
                        <option key={uf.id} value={uf.id}>
                          {uf.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {UNIVERSE_FILTERS.map((uf) => {
                      const active = universeFilter === uf.id;
                      return (
                        <button
                          key={uf.id}
                          type="button"
                          onClick={() => setUniverseFilter(uf.id)}
                          className={`h-7 px-2.5 border text-[10px] font-display font-bold uppercase cursor-pointer whitespace-nowrap ${
                            active
                              ? 'text-[#0e0817] border-[#f4c842] bg-[#f4c842]'
                              : 'bg-[#140c21] text-[#eef2f6] border-[#3c3a54] hover:border-[#2de2e6]'
                          }`}
                        >
                          {uf.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {isCompact ? (
                  <button
                    type="button"
                    onClick={() => setFighterSheetOpen(true)}
                    className="h-8 px-2.5 arcade-cta font-display font-bold uppercase text-[10px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    {hero.name}
                    <ChevronUp className="w-3 h-3" />
                  </button>
                ) : (
                  <span className="font-mono-num text-[9px] font-bold uppercase text-[#8b88a8]">
                    300-Pt Balanced Roster
                  </span>
                )}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto roster-scroll pt-3 pr-1">
                <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-3 gap-2">
                  {filteredHeroIds.map((id) => {
                    const h = HERO_REGISTRY[id];
                    const active = selectedHero === id;
                    const uniAccent = UNIVERSE_GROUPS.find((g) => g.id === h.universe)?.accent ?? '#f4c842';
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleSelectFighter(id)}
                        aria-label={`Select ${h.name}`}
                        aria-pressed={active}
                        className={`relative p-2 border flex flex-col items-center text-center cursor-pointer ${
                          active
                            ? 'bg-[#1b334f] border-[#f4c842]'
                            : 'bg-[#140c21] border-[#3c3a54] hover:border-[#2de2e6]'
                        }`}
                      >
                        <div className="w-full h-1 mb-1" style={{ backgroundColor: uniAccent }} />
                        <HeroPortrait heroId={id} size={isCompact ? 48 : 62} animated={active} />
                        <span className="font-display font-bold uppercase text-[10px] sm:text-xs leading-tight text-[#eef2f6] mt-1 truncate w-full">
                          {h.name}
                        </span>
                        <span className="hidden lg:inline font-pixel-body text-[10px] text-[#8b88a8] truncate w-full">
                          {h.archetypeLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {splitScreen && (
                  <div className="mt-4 pt-3 border-t border-[#3c3a54]">
                    <div className="font-display text-[10px] font-bold uppercase text-[#2de2e6] mb-2">
                      Player 2 Fighter (Split-Screen)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {HERO_IDS.map((id) => (
                        <button
                          key={`p2_${id}`}
                          type="button"
                          onClick={() => onSelectP2Hero(id)}
                          className={`px-2 py-1 text-[10px] font-display font-bold uppercase border cursor-pointer ${
                            player2Hero === id
                              ? 'bg-[#2de2e6] text-[#0e0817] border-[#2de2e6]'
                              : 'bg-[#140c21] text-[#eef2f6] border-[#3c3a54] hover:border-[#2de2e6]'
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

            {/* Desktop Right Selected Fighter Stats */}
            {!isCompact && (
              <aside className="relative lg:col-span-5 flex flex-col min-h-0 bg-[#0e0817]/92 border border-[#2de2e6]/80 p-4 overflow-hidden">
                <PixelCorners color="#f4c842" />
                <div className="flex items-start justify-between gap-2 shrink-0">
                  <div>
                    <span className="font-display text-[9px] font-bold uppercase tracking-widest text-[#4de6c5]">
                      {hero.universe} · {hero.mobilityLabel}
                    </span>
                    <h2 className="font-display font-bold uppercase text-3xl leading-none text-[#eef2f6] pixel-hud-stroke mt-0.5">
                      {hero.name}
                    </h2>
                  </div>
                  <span className="font-mono-num text-[10px] font-bold px-2 py-1 bg-[#140c21] border border-[#4de6c5] text-[#4de6c5] shrink-0">
                    {hero.budget.total} PTS
                  </span>
                </div>

                <div className="flex-1 min-h-[120px] flex items-center justify-center">
                  <HeroStage heroId={selectedHero} height={156} scale={2.0} />
                </div>

                <div className="mb-3 shrink-0">{heroStatsBlock}</div>
                <div className="mb-3 shrink-0">{heroAbilitiesList}</div>

                <button
                  type="button"
                  data-start="true"
                  onClick={() => onPlay(selectedHero)}
                  className="w-full py-2.5 arcade-cta font-display font-bold uppercase text-base flex items-center justify-center gap-2 cursor-pointer shrink-0"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Play as {hero.name}
                </button>
              </aside>
            )}
          </div>
        )}

        {/* ======================== TAB: ARENAS ======================== */}
        {tab === 'arenas' && (
          <div className="flex-1 min-h-0 flex flex-col gap-3 max-w-[1380px] w-full mx-auto overflow-hidden">
            <div
              className={
                isCompact
                  ? 'flex-1 min-h-0 flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 roster-scroll'
                  : 'grid grid-cols-3 gap-4 flex-1 min-h-[260px]'
              }
            >
              {MAP_THEME_IDS.map((id) => {
                const t = MAP_THEMES[id];
                const active = selectedMap === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectMap(id)}
                    className={`relative border overflow-hidden text-left flex flex-col justify-end cursor-pointer ${
                      isCompact ? 'min-w-[72%] sm:min-w-[46%] h-full snap-center shrink-0' : 'min-h-[240px]'
                    } ${active ? 'border-[#f4c842]' : 'border-[#3c3a54] hover:border-[#2de2e6]'}`}
                  >
                    <BiomeArtCanvas themeId={id} showLayout animated={false} className="absolute inset-0 w-full h-full" />
                    <div className="relative z-10 p-3.5 bg-[#0e0817]/92 border-t border-[#3c3a54] space-y-1">
                      <div
                        className="font-display text-[9px] font-bold uppercase tracking-wider"
                        style={{ color: active ? '#f4c842' : '#4de6c5' }}
                      >
                        {t.timeOfDay} {active ? '· Selected' : ''}
                      </div>
                      <h3 className="font-display font-bold uppercase text-lg lg:text-xl leading-none text-[#eef2f6]">
                        {t.name}
                      </h3>
                      <p className="font-pixel-body text-xs text-[#8b88a8] leading-snug line-clamp-2">{t.tagline}</p>
                      <div className="font-mono-num text-[9px] font-bold text-[#2de2e6]">
                        {t.features.join(' · ')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="relative bg-[#0e0817]/94 border border-[#2de2e6]/80 px-3.5 py-2.5 lg:p-4 flex items-center justify-between gap-3 shrink-0">
              <PixelCorners color="#f4c842" />
              <div className="min-w-0">
                <div className="font-display text-xs font-bold uppercase tracking-wider text-[#f4c842] truncate">
                  {activeMap.name}
                </div>
                <p className="hidden lg:block font-pixel-body text-xs text-[#8b88a8] mt-0.5">
                  Features destructible props, random Medkit / Energy Orb / Overcharge Shield pickups, and unique terrain hazards.
                </p>
              </div>
              <button
                type="button"
                data-start="true"
                onClick={() => onPlay(selectedHero)}
                className="px-5 lg:px-7 py-2.5 arcade-cta font-display font-bold uppercase text-sm lg:text-base flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                Launch Arena
              </button>
            </div>
          </div>
        )}

        {/* ======================== TAB: RANK ======================== */}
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

        {/* ======================== TAB: FRIENDS ======================== */}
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

        {/* ======================== TAB: ONLINE ======================== */}
        {tab === 'online' && (
          <div className="flex-1 min-h-0 flex items-start lg:items-center justify-center max-w-4xl w-full mx-auto overflow-y-auto roster-scroll py-1 lg:py-2">
            <div className="relative w-full bg-[#0e0817]/94 border border-[#2de2e6]/80 p-3.5 lg:p-5 space-y-3 lg:space-y-4">
              <PixelCorners color="#f4c842" />
              <div className="flex items-center justify-between gap-2.5 flex-wrap">
                <div className="min-w-0">
                  <h2 className="font-display font-bold uppercase text-base lg:text-2xl text-[#eef2f6] pixel-hud-stroke leading-tight">
                    Online Multiplayer
                  </h2>
                  <p className="hidden lg:block font-pixel-body text-sm text-[#8b88a8] mt-0.5">
                    Play <strong className="text-[#2de2e6]">{getMultiplayerFormatLabel(teamSize)}</strong> with friends on any device or queue ranked matchmaking at{' '}
                    <span className="font-bold" style={{ color: myRank.tierDef.primary }}>
                      {myRank.label}
                    </span>
                    .
                  </p>
                </div>

                {isCompact ? (
                  <select
                    aria-label="Multiplayer format"
                    value={teamSize}
                    onChange={(e) => onSelectTeamSize(e.target.value as TeamSize)}
                    className="h-8 px-2.5 bg-[#140c21] border border-[#f4c842] font-display font-bold uppercase text-[10px] text-[#f4c842] focus:outline-none"
                  >
                    {TEAM_SIZE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.mpLabel}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div
                    className="flex items-center gap-1 bg-[#140c21] border border-[#3c3a54] p-1"
                    role="radiogroup"
                    aria-label="Multiplayer format"
                  >
                    {TEAM_SIZE_OPTIONS.map((opt) => {
                      const active = teamSize === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => onSelectTeamSize(opt.id)}
                          className={`px-2.5 py-1 text-[10px] font-display font-bold uppercase whitespace-nowrap cursor-pointer border ${
                            active
                              ? 'bg-[#2de2e6] text-[#0e0817] border-[#2de2e6]'
                              : 'text-[#eef2f6] border-transparent hover:border-[#3c3a54]'
                          }`}
                        >
                          {opt.mpLabel}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {!profile.isCloudSynced && !guestOnlineReady && !online.active && (
                <div className="p-3 bg-[#1b334f]/60 border border-[#2de2e6] space-y-2">
                  <div className="font-display font-bold uppercase text-[10px] text-[#2de2e6]">
                    Jump In As Guest Or Sign In
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16))}
                      placeholder="Your Nickname"
                      aria-label="Guest nickname"
                      className="flex-1 h-9 px-3 bg-[#0e0817] border border-[#3c3a54] font-display font-bold text-xs text-[#eef2f6] focus:outline-none focus:border-[#4de6c5]"
                    />
                    <div className="grid grid-cols-2 sm:flex gap-2">
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => onPlayAsGuest(guestName)}
                        className="px-3.5 h-9 bg-[#4de6c5] hover:bg-[#6ef2d6] text-[#0e0817] font-display font-bold uppercase text-[10px] border border-[#0e0817] cursor-pointer whitespace-nowrap disabled:opacity-60"
                      >
                        {authBusy ? 'Connecting...' : 'Play as Guest'}
                      </button>
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={onSignIn}
                        className="px-3.5 h-9 arcade-cta font-display font-bold uppercase text-[10px] cursor-pointer whitespace-nowrap disabled:opacity-60"
                      >
                        Sign In / Save
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {guestOnlineReady && !profile.isCloudSynced && !online.active && (
                <div className="px-3 py-2 bg-[#140c21] border border-[#4de6c5] flex flex-wrap items-center justify-between gap-2">
                  <div className="font-pixel-body text-xs text-[#4de6c5]">
                    Guest <strong className="text-[#eef2f6]">{profile.username}</strong> ready for online rooms &amp; voice chat!
                  </div>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={onSignIn}
                    className="px-2.5 py-1 arcade-cta font-display font-bold uppercase text-[9px] cursor-pointer whitespace-nowrap"
                  >
                    Create Account
                  </button>
                </div>
              )}

              {!supabaseReady && supabaseNotice && (
                <div className="px-3 py-2 bg-[#2d183b] border border-[#f4c842] flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-display font-bold uppercase text-[10px] text-[#f4c842] mr-1.5">
                      Local Mode Active
                    </span>
                    <span className="font-pixel-body text-xs text-[#eef2f6] leading-snug">
                      {supabaseNotice}
                    </span>
                  </div>
                </div>
              )}

              {online.active && online.room ? (
                <div className="p-3.5 bg-[#140c21] border border-[#f4c842] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div>
                      <div className="flex items-center gap-2 font-display text-[9px] font-bold uppercase text-[#8b88a8]">
                        <span>Room Code</span>
                        <span
                          className={
                            online.connectionMode === 'p2p'
                              ? 'text-[#4de6c5]'
                              : online.connectionMode === 'relay'
                                ? 'text-[#2de2e6]'
                                : 'text-[#f4c842]'
                          }
                        >
                          ·{' '}
                          {online.connectionMode === 'p2p'
                            ? `P2P (${online.p2pCount})`
                            : online.connectionMode === 'relay'
                              ? 'Relay'
                              : 'Waiting'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="font-mono-num text-xl lg:text-2xl text-[#f4c842] tracking-widest">
                          {online.room.roomCode}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyCode}
                          aria-label="Copy room code"
                          className="p-1.5 bg-[#0e0817] hover:bg-[#1b334f] border border-[#3c3a54] text-[#eef2f6] cursor-pointer"
                        >
                          {copied ? <Check className="w-3.5 h-3.5 text-[#4de6c5]" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                        <span className="text-[10px] font-display font-bold uppercase text-[#2de2e6]">
                          {getMultiplayerFormatLabel(online.room.teamSize)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={onToggleMic}
                        disabled={online.voice.micBusy}
                        aria-label={online.voice.micOn ? 'Turn mic off' : 'Turn mic on'}
                        aria-pressed={online.voice.micOn}
                        className={`px-2 py-1.5 border text-[10px] font-display font-bold uppercase flex items-center gap-1 cursor-pointer disabled:opacity-60 ${
                          online.voice.micOn
                            ? 'bg-[#4de6c5] text-[#0e0817] border-[#4de6c5]'
                            : 'bg-[#0e0817] hover:bg-[#1b334f] text-[#ff8c6b] border-[#3c3a54]'
                        }`}
                      >
                        {online.voice.micOn ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
                        {online.voice.micOn ? 'Mic On' : 'Mic Off'}
                      </button>
                      <button
                        type="button"
                        onClick={onToggleSpeaker}
                        aria-label={online.voice.speakerOn ? 'Turn speaker off' : 'Turn speaker on'}
                        aria-pressed={online.voice.speakerOn}
                        className={`px-2 py-1.5 border text-[10px] font-display font-bold uppercase flex items-center gap-1 cursor-pointer ${
                          online.voice.speakerOn
                            ? 'bg-[#2de2e6] text-[#0e0817] border-[#2de2e6]'
                            : 'bg-[#0e0817] hover:bg-[#1b334f] text-[#ff8c6b] border-[#3c3a54]'
                        }`}
                      >
                        {online.voice.speakerOn ? <Headphones className="w-3 h-3" /> : <HeadphoneOff className="w-3 h-3" />}
                        {online.voice.speakerOn ? 'Spkr On' : 'Spkr Off'}
                      </button>
                      <button
                        type="button"
                        onClick={onSwitchRoomTeam}
                        className="px-2 py-1.5 bg-[#0e0817] hover:bg-[#1b334f] border border-[#3c3a54] text-[10px] font-display font-bold uppercase text-[#eef2f6] cursor-pointer"
                      >
                        Switch Team
                      </button>
                      <button
                        type="button"
                        onClick={onToggleRoomReady}
                        className="px-2 py-1.5 bg-[#4de6c5] hover:bg-[#6ef2d6] border border-[#4de6c5] text-[10px] font-display font-bold uppercase text-[#0e0817] cursor-pointer"
                      >
                        {online.players.find((p) => p.uid === online.myUid)?.ready ? 'Ready ✓' : 'Ready Up'}
                      </button>
                      <button
                        type="button"
                        onClick={onLeaveRoom}
                        className="px-2 py-1.5 bg-[#0e0817] hover:bg-[#432159] border border-[#ff8c6b] text-[10px] font-display font-bold uppercase text-[#ff8c6b] flex items-center gap-1 cursor-pointer"
                      >
                        <LogOut className="w-3 h-3" />
                        Leave
                      </button>
                    </div>
                  </div>
                  {online.voice.micError && (
                    <p className="font-pixel-body text-xs font-bold text-[#f4c842]">{online.voice.micError}</p>
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    {([1, 2] as const).map((teamId) => {
                      const perTeam = online.room?.teamSize === 'solo' ? 1 : online.room?.teamSize === 'duo' ? 2 : 3;
                      const teamPlayers = online.players.filter((p) => (teamId === 1 ? p.team !== 2 : p.team === 2));
                      return (
                        <div
                          key={teamId}
                          className={`p-2.5 border bg-[#0e0817] space-y-1.5 ${
                            teamId === 1 ? 'border-[#2de2e6]' : 'border-[#ff8c6b]'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className={`font-display font-bold uppercase text-[10px] ${
                                teamId === 1 ? 'text-[#2de2e6]' : 'text-[#ff8c6b]'
                              }`}
                            >
                              {teamId === 1 ? 'Blue' : 'Red'}
                            </span>
                            <span className="font-mono-num text-[9px] text-[#8b88a8]">
                              {teamPlayers.length}/{perTeam}
                            </span>
                          </div>
                          {Array.from({ length: perTeam }).map((_, idx) => {
                            const member = teamPlayers[idx];
                            if (!member) {
                              return (
                                <div
                                  key={idx}
                                  className="px-2 py-1.5 border border-dashed border-[#3c3a54] text-[10px] font-pixel-body text-[#8b88a8] flex items-center justify-between"
                                >
                                  <span>Slot {idx + 1}</span>
                                  <span className="font-display text-[8px] uppercase">Bot</span>
                                </div>
                              );
                            }
                            const mr = getRankFromRp(member.rp);
                            return (
                              <div
                                key={member.uid}
                                className="px-2 py-1.5 bg-[#140c21] border border-[#3c3a54] flex items-center gap-2"
                              >
                                <HeroPortrait heroId={member.heroId} size={24} />
                                <div className="min-w-0 flex-1 leading-tight">
                                  <div className="font-display font-bold text-[10px] text-[#eef2f6] truncate">
                                    {member.username}
                                    {member.uid === online.myUid ? ' (You)' : ''}
                                  </div>
                                  <div className="font-mono-num text-[8px] truncate" style={{ color: mr.tierDef.primary }}>
                                    {mr.label}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>

                  {online.room.hostUid === online.myUid ? (
                    <button
                      type="button"
                      data-start="true"
                      onClick={onStartOnlineMatch}
                      className="w-full py-2.5 arcade-cta font-display font-bold uppercase text-sm lg:text-base flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      Start {getMultiplayerFormatLabel(online.room.teamSize)} Match
                    </button>
                  ) : (
                    <div className="py-2 text-center font-display text-[10px] font-bold uppercase tracking-wider text-[#f4c842] bg-[#0e0817] border border-[#3c3a54]">
                      Waiting for Host to start...
                    </div>
                  )}
                </div>
              ) : room.status === 'matchmaking' ? (
                <div className="p-4 bg-[#140c21] border border-[#f4c842] space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-[#f4c842] border border-[#0e0817] flex items-center justify-center shrink-0">
                        <Radar className="w-4 h-4 text-[#0e0817] animate-spin" />
                      </div>
                      <div>
                        <div className="font-display font-bold uppercase text-sm text-[#f4c842] leading-none">
                          Finding Match · {room.queueCountdown}s
                        </div>
                        <div className="font-pixel-body text-xs text-[#8b88a8] mt-1">
                          {room.queueStage || 'Scanning open ranked lobbies...'}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-[#2de2e6] shrink-0">
                      {room.members.length}/{room.targetPlayers}
                    </span>
                  </div>
                  <div className="h-2 bg-[#0e0817] border border-[#3c3a54] overflow-hidden">
                    <div
                      className="h-full bg-[#f4c842]"
                      style={{
                        width: `${Math.min(100, Math.max(12, ((5 - room.queueCountdown) / 5) * 100))}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-start="true"
                      onClick={onLaunchMatchNow}
                      className="flex-1 py-2 arcade-cta font-display font-bold uppercase text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Drop In Now
                    </button>
                    <button
                      type="button"
                      onClick={onCancelMatchmaking}
                      className="px-4 py-2 bg-[#0e0817] hover:bg-[#432159] text-[#ff8c6b] font-display font-bold uppercase text-xs border border-[#ff8c6b] flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Cancel
                    </button>
                  </div>
                </div>
              ) : room.status === 'hosting' || room.status === 'joined' ? (
                <div className="p-4 bg-[#140c21] border border-[#2de2e6] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-display text-[9px] font-bold uppercase text-[#8b88a8]">
                        Local Same-Browser Room
                      </div>
                      <span className="font-mono-num text-xl text-[#2de2e6] tracking-widest">{room.code}</span>
                    </div>
                    <button
                      type="button"
                      onClick={onLeaveRoom}
                      className="px-3 py-1.5 bg-[#0e0817] hover:bg-[#432159] border border-[#ff8c6b] text-[10px] font-display font-bold uppercase text-[#ff8c6b] cursor-pointer"
                    >
                      Leave
                    </button>
                  </div>
                  <button
                    type="button"
                    data-start="true"
                    onClick={() => onPlay(selectedHero)}
                    className="w-full py-2.5 arcade-cta font-display font-bold uppercase text-sm cursor-pointer"
                  >
                    Launch Match ({getMultiplayerFormatLabel(teamSize)})
                  </button>
                </div>
              ) : isCompact ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#140c21] border border-[#3c3a54]">
                    {(
                      [
                        { id: 'host', label: 'Host Room' },
                        { id: 'join', label: 'Join Code' },
                        { id: 'match', label: 'Quick Match' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setOnlineActionTab(opt.id)}
                        className={`h-8 font-display font-bold uppercase text-[9px] border cursor-pointer whitespace-nowrap ${
                          onlineActionTab === opt.id
                            ? 'bg-[#f4c842] text-[#0e0817] border-[#f4c842]'
                            : 'text-[#eef2f6] border-transparent hover:border-[#3c3a54]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {onlineActionTab === 'host' && (
                    <div className="p-3 bg-[#140c21] border border-[#3c3a54] flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-display font-bold uppercase text-xs text-[#f4c842]">
                          Create Friends Room
                        </div>
                        <p className="font-pixel-body text-xs text-[#8b88a8] mt-0.5 truncate">
                          {getMultiplayerFormatLabel(teamSize)} on {activeMap.shortName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={onHostRoom}
                        className="px-3.5 h-9 arcade-cta font-display font-bold uppercase text-[10px] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Host Room
                      </button>
                    </div>
                  )}

                  {onlineActionTab === 'join' && (
                    <div className="p-3 bg-[#140c21] border border-[#3c3a54] flex items-center gap-2">
                      <input
                        type="text"
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 6))}
                        className="flex-1 h-9 px-3 bg-[#0e0817] border border-[#3c3a54] font-mono-num text-xs tracking-widest text-[#eef2f6] uppercase focus:outline-none focus:border-[#2de2e6]"
                        placeholder="ABC123"
                        aria-label="6-Character Room Code"
                      />
                      <button
                        type="button"
                        onClick={() => onJoinRoom(joinCode)}
                        className="px-4 h-9 bg-[#2de2e6] hover:bg-[#5ceef2] text-[#0e0817] font-display font-bold uppercase text-[10px] border border-[#2de2e6] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Join
                      </button>
                    </div>
                  )}

                  {onlineActionTab === 'match' && (
                    <div className="p-3 bg-[#140c21] border border-[#3c3a54] flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-display font-bold uppercase text-xs text-[#eef2f6]">
                          Quick Ranked Match
                        </div>
                        <p className="font-pixel-body text-xs text-[#8b88a8] mt-0.5 truncate">
                          {getMultiplayerFormatLabel(teamSize)} · {myRank.label}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={onStartMatchmaking}
                        className="px-3.5 h-9 arcade-cta font-display font-bold uppercase text-[10px] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Find Match
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-4 bg-[#140c21] border border-[#3c3a54] space-y-2.5 flex flex-col justify-between">
                      <div>
                        <div className="font-display font-bold uppercase text-sm text-[#f4c842]">
                          Create Friends Room
                        </div>
                        <p className="font-pixel-body text-xs text-[#8b88a8] mt-1">
                          Hosts a real online <strong className="text-[#eef2f6]">{getMultiplayerFormatLabel(teamSize)}</strong> room on {activeMap.shortName}. Share the code with friends on any phone or PC!
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={onHostRoom}
                        className="w-full py-2.5 arcade-cta font-display font-bold uppercase text-xs cursor-pointer"
                      >
                        Host {getMultiplayerFormatLabel(teamSize)} Room
                      </button>
                    </div>

                    <div className="p-4 bg-[#140c21] border border-[#3c3a54] space-y-2.5">
                      <div className="font-display font-bold uppercase text-sm text-[#2de2e6]">
                        Join Friend’s Code
                      </div>
                      <label className="block font-display text-[9px] font-bold uppercase text-[#8b88a8]">
                        6-Character Room Code
                        <input
                          type="text"
                          value={joinCode}
                          onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 6))}
                          className="mt-1 w-full h-9 px-3 bg-[#0e0817] border border-[#3c3a54] font-mono-num text-xs tracking-widest text-[#eef2f6] uppercase focus:outline-none focus:border-[#2de2e6]"
                          placeholder="ABC123"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => onJoinRoom(joinCode)}
                        className="w-full py-2 bg-[#2de2e6] hover:bg-[#5ceef2] text-[#0e0817] font-display font-bold uppercase text-xs border border-[#2de2e6] cursor-pointer"
                      >
                        Join Room
                      </button>
                    </div>
                  </div>

                  <div className="p-3.5 bg-[#140c21] border border-[#3c3a54] flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="font-display font-bold uppercase text-sm text-[#eef2f6] flex items-center gap-2">
                        <Radar className="w-4 h-4 text-[#f4c842]" />
                        Quick Ranked Matchmaking
                      </div>
                      <p className="font-pixel-body text-xs text-[#8b88a8] mt-0.5">
                        Auto-queues <strong className="text-[#eef2f6]">{getMultiplayerFormatLabel(teamSize)}</strong> scaled to <strong style={{ color: myRank.tierDef.primary }}>{myRank.label}</strong> with unique bots filling empty seats.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onStartMatchmaking}
                      className="px-4 py-2 bg-[#0e0817] hover:bg-[#1b334f] text-[#f4c842] font-display font-bold uppercase text-xs border border-[#f4c842] flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Radar className="w-3.5 h-3.5" />
                      Find Match
                    </button>
                  </div>
                </div>
              )}

              {(authError || online.error || room.message) && room.status !== 'matchmaking' && (
                <p
                  className={`font-pixel-body text-xs font-bold ${
                    authError || online.error || room.status === 'error' ? 'text-[#ff8c6b]' : 'text-[#4de6c5]'
                  }`}
                >
                  {authError || online.error || room.message}
                </p>
              )}

              {online.statusText && online.active && (
                <p className="font-pixel-body text-xs font-bold text-[#2de2e6]">{online.statusText}</p>
              )}

              {!isCompact && (
                <div className="pt-2 border-t border-[#3c3a54] flex items-center justify-between gap-2 font-mono-num text-[9px] text-[#8b88a8]">
                  <span>
                    Cross-Device Sync:{' '}
                    {profile.isCloudSynced
                      ? 'Supabase + WebRTC Voice Ready'
                      : guestOnlineReady
                        ? 'Guest Online + Voice Ready'
                        : supabaseReady
                          ? 'Tap Play as Guest or Sign In'
                          : 'Local Mode (localStorage fallback)'}
                  </span>
                  <span>Local Split-Screen: P1 WASD · P2 Arrows</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Minimal centered uppercase pixel control strip */}
        {!isCompact && (
          <footer className="mt-1.5 text-center font-mono-num text-[9px] uppercase tracking-wider text-[#8b88a8] shrink-0">
            {splitScreen
              ? 'P1: WASD Fly/Move · F Fire · E Skill · Q Ult  |  P2: Arrows Fly/Move · / Fire · . Skill · , Ult · Esc Pause'
              : 'WASD Move/Fly · Mouse Aim · LMB Primary · E / RMB Signature · Q Ultimate · Shift Dash · Esc Pause'}
          </footer>
        )}
      </div>

      {/* =================================================================
          MOBILE DROP-UP SHEET: Match Setup (Sharp 0px arcade drawer)
         ================================================================= */}
      {isCompact && setupSheetOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0e0817]/80 flex items-end justify-center"
          onClick={() => setSetupSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Match setup"
        >
          <div
            className="animate-sheet-up relative w-full max-w-2xl max-h-[88dvh] bg-[#0e0817] border-t border-x border-[#2de2e6] p-3.5 pb-[max(0.9rem,env(safe-area-inset-bottom))] flex flex-col gap-3 overflow-y-auto roster-scroll"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#3c3a54]">
              <span className="font-display font-bold uppercase text-sm text-[#f4c842]">
                Match Setup
              </span>
              <button
                type="button"
                onClick={() => setSetupSheetOpen(false)}
                aria-label="Close match setup"
                className="w-7 h-7 bg-[#140c21] border border-[#3c3a54] hover:border-[#2de2e6] flex items-center justify-center text-[#eef2f6] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="block font-display text-[9px] font-bold uppercase tracking-wider text-[#8b88a8]">
                Game Mode
                <select
                  value={selectedMode}
                  onChange={(e) => onSelectMode(e.target.value as GameModeId)}
                  className="mt-1 w-full h-9 px-2.5 bg-[#140c21] border border-[#3c3a54] font-display font-bold uppercase text-[10px] text-[#eef2f6] focus:outline-none focus:border-[#f4c842]"
                >
                  {MODE_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block font-display text-[9px] font-bold uppercase tracking-wider text-[#8b88a8]">
                Team Size
                <select
                  value={teamSize}
                  onChange={(e) => onSelectTeamSize(e.target.value as TeamSize)}
                  className="mt-1 w-full h-9 px-2.5 bg-[#140c21] border border-[#3c3a54] font-display font-bold uppercase text-[10px] text-[#eef2f6] focus:outline-none focus:border-[#2de2e6]"
                >
                  {TEAM_SIZE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} ({opt.mpLabel})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block font-display text-[9px] font-bold uppercase tracking-wider text-[#8b88a8]">
                Arena Map
                <select
                  value={selectedMap}
                  onChange={(e) => onSelectMap(e.target.value as MapThemeId)}
                  className="mt-1 w-full h-9 px-2.5 bg-[#140c21] border border-[#3c3a54] font-display font-bold uppercase text-[10px] text-[#eef2f6] focus:outline-none focus:border-[#f4c842]"
                >
                  {MAP_THEME_IDS.map((mid) => (
                    <option key={mid} value={mid}>
                      {MAP_THEMES[mid].name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <button
                type="button"
                onClick={onToggleSplitScreen}
                aria-pressed={splitScreen}
                className={`h-8 px-3 border font-display font-bold uppercase text-[9px] cursor-pointer ${
                  splitScreen
                    ? 'bg-[#2de2e6] text-[#0e0817] border-[#2de2e6]'
                    : 'bg-[#140c21] text-[#eef2f6] border-[#3c3a54]'
                }`}
              >
                Split-Screen: {splitScreen ? 'ON' : 'OFF'}
              </button>

              <button
                type="button"
                onClick={() => setShowSheetSkills((v) => !v)}
                className="h-8 px-3 bg-[#140c21] border border-[#3c3a54] text-[#eef2f6] font-display font-bold uppercase text-[9px] flex items-center gap-1 cursor-pointer"
              >
                {hero.name} Skills
                <ChevronDown className={`w-3 h-3 ${showSheetSkills ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {showSheetSkills && <div className="pt-1">{heroAbilitiesList}</div>}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSetupSheetOpen(false)}
                className="h-10 px-4 bg-[#140c21] text-[#eef2f6] border border-[#3c3a54] font-display font-bold uppercase text-[10px] cursor-pointer"
              >
                Done
              </button>
              <button
                type="button"
                data-start="true"
                onClick={() => {
                  setSetupSheetOpen(false);
                  onPlay(selectedHero);
                }}
                className="flex-1 h-10 arcade-cta font-display font-bold uppercase text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Play Match
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================
          MOBILE DROP-UP SHEET: Fighter Details & Play CTA
         ================================================================= */}
      {isCompact && fighterSheetOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0e0817]/80 flex items-end justify-center"
          onClick={() => setFighterSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`${hero.name} details`}
        >
          <div
            className="animate-sheet-up relative w-full max-w-xl max-h-[86dvh] bg-[#0e0817] border-t border-x border-[#2de2e6] p-3.5 pb-[max(0.9rem,env(safe-area-inset-bottom))] flex flex-col gap-3 overflow-y-auto roster-scroll"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2.5 pb-1.5 border-b border-[#3c3a54]">
              <div className="flex items-center gap-2.5 min-w-0">
                <HeroPortrait heroId={selectedHero} size={42} animated />
                <div className="min-w-0">
                  <div className="font-display text-[9px] font-bold uppercase text-[#4de6c5]">
                    {hero.universe} · {hero.mobilityLabel}
                  </div>
                  <h2 className="font-display font-bold uppercase text-lg leading-none text-[#eef2f6] truncate">
                    {hero.name}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFighterSheetOpen(false)}
                aria-label="Close fighter details"
                className="w-7 h-7 bg-[#140c21] border border-[#3c3a54] hover:border-[#2de2e6] flex items-center justify-center text-[#eef2f6] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>{heroStatsBlock}</div>
              <div>{heroAbilitiesList}</div>
            </div>

            <button
              type="button"
              data-start="true"
              onClick={() => {
                setFighterSheetOpen(false);
                onPlay(selectedHero);
              }}
              className="w-full h-10 arcade-cta font-display font-bold uppercase text-sm flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Play as {hero.name}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
