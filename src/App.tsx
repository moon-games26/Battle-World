import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { HudOverlay } from './components/HudOverlay';
import { LobbyScreen, type LobbyTab } from './components/LobbyScreen';
import {
  isMobileViewport,
  MobileOrientationGate,
  requestFullscreenLandscape,
} from './components/MobileOrientationGate';
import { PauseModal, ResultModal } from './components/StatusModal';
import { TouchControls } from './components/TouchControls';
import {
  fetchSessionUser,
  getCurrentUser,
  loginAccount,
  registerAccount,
  signInAsGuest,
  signOutAccount,
  subscribeAuth,
} from './lib/auth';
import { getSupabaseConfigIssue, isSupabaseConfigured } from './lib/supabase';
import { computeBotInput } from './game/ai';
import { MAP_THEME_IDS } from './game/arena';
import { GameAudio } from './game/audio';
import { HERO_IDS } from './game/heroes';
import { InputManager } from './game/input';
import { RoomLobbyClient, type RoomState } from './game/multiplayer';
import { OnlineRoomManager, type OnlineSessionState } from './game/onlineSync';
import {
  acceptFriendRequestCloud,
  type FriendRecord,
  type LeaderboardEntry,
  loadCloudFriends,
  loadCloudMatches,
  loadGlobalLeaderboard,
  loadLocalFriends,
  loadLocalMatches,
  loadLocalProfile,
  persistMatchResultToCloud,
  type PlayerProfile,
  removeFriendCloud,
  saveLocalFriends,
  saveLocalMatches,
  saveLocalProfile,
  searchPlayerByUsername,
  sendFriendRequestCloud,
  syncOrCreateCloudProfile,
  trackHeroPickAndGetFavorite,
  updateCloudProfileIdentity,
} from './game/profileStore';
import {
  calculateMatchRp,
  getRankFromRp,
  type LocalMatchHistoryItem,
  type RpBreakdown,
  validateUsername,
} from './game/ranks';
import { CanvasRenderer } from './game/renderer';
import {
  buildHudSnapshot,
  buildMatchSnapshot,
  createInitialState,
  FIXED_DT,
  stepSimulation,
} from './game/simulation';
import type {
  GameModeId,
  GameState,
  HeroId,
  HudSnapshot,
  MapThemeId,
  MatchSnapshot,
  PlayerInput,
  TeamId,
  TeamSize,
} from './game/types';

type ScreenState = 'title' | 'select' | 'playing' | 'paused' | 'gameover';

const STORAGE_HERO = 'vb_hero';
const STORAGE_MODE = 'vb_mode';
const STORAGE_TEAM_SIZE = 'vb_team_size';
const STORAGE_MAP = 'vb_map';
const STORAGE_BEST = 'vb_best_kills';

const VALID_MODES: GameModeId[] = ['ffa', 'tdm', 'core', 'boss'];
const VALID_TEAM_SIZES: TeamSize[] = ['solo', 'duo', 'squad'];

function readHero(): HeroId {
  if (typeof window === 'undefined') return 'ironman';
  const param = new URLSearchParams(window.location.search).get('hero');
  if (param && HERO_IDS.includes(param as HeroId)) return param as HeroId;
  const saved = window.localStorage.getItem(STORAGE_HERO);
  return HERO_IDS.includes(saved as HeroId) ? (saved as HeroId) : 'ironman';
}

function readMode(): GameModeId {
  if (typeof window === 'undefined') return 'ffa';
  const param = new URLSearchParams(window.location.search).get('mode');
  if (param && VALID_MODES.includes(param as GameModeId)) return param as GameModeId;
  const saved = window.localStorage.getItem(STORAGE_MODE);
  return VALID_MODES.includes(saved as GameModeId) ? (saved as GameModeId) : 'ffa';
}

function readTeamSize(): TeamSize {
  if (typeof window === 'undefined') return 'solo';
  const param = new URLSearchParams(window.location.search).get('team');
  if (param && VALID_TEAM_SIZES.includes(param as TeamSize)) return param as TeamSize;
  const saved = window.localStorage.getItem(STORAGE_TEAM_SIZE);
  return VALID_TEAM_SIZES.includes(saved as TeamSize) ? (saved as TeamSize) : 'solo';
}

function readMap(): MapThemeId {
  if (typeof window === 'undefined') return 'stark_tower';
  const param = new URLSearchParams(window.location.search).get('map');
  if (param && MAP_THEME_IDS.includes(param as MapThemeId)) return param as MapThemeId;
  const saved = window.localStorage.getItem(STORAGE_MAP);
  return MAP_THEME_IDS.includes(saved as MapThemeId) ? (saved as MapThemeId) : 'stark_tower';
}

function readBestKills(): number {
  if (typeof window === 'undefined') return 0;
  const v = Number(window.localStorage.getItem(STORAGE_BEST) || '0');
  return Number.isFinite(v) ? v : 0;
}

function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  if (new URLSearchParams(window.location.search).get('touch') === '1') return true;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

export default function App() {
  const autoStart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';
  const autoSplit =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('split') === '1';

  const [screen, setScreen] = useState<ScreenState>(autoStart ? 'playing' : 'title');
  const [lobbyTab, setLobbyTab] = useState<LobbyTab>('play');
  const [selectedHero, setSelectedHero] = useState<HeroId>(readHero);
  const [player2Hero, setPlayer2Hero] = useState<HeroId>('vegeta');
  const [selectedMode, setSelectedMode] = useState<GameModeId>(readMode);
  const [teamSize, setTeamSize] = useState<TeamSize>(readTeamSize);
  const [selectedMap, setSelectedMap] = useState<MapThemeId>(readMap);
  const [splitScreen, setSplitScreen] = useState<boolean>(autoSplit);
  const [muted, setMuted] = useState(false);
  const [showTouch, setShowTouch] = useState<boolean>(isTouchDevice);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [result, setResult] = useState<MatchSnapshot | null>(null);
  const [lastRpBreakdown, setLastRpBreakdown] = useState<RpBreakdown | null>(null);
  const [lastLobbyRankLabel, setLastLobbyRankLabel] = useState<string>('');

  const [profile, setProfile] = useState<PlayerProfile>(() => loadLocalProfile());
  const [friends, setFriends] = useState<FriendRecord[]>(() => loadLocalFriends());
  const [matches, setMatches] = useState<LocalMatchHistoryItem[]>(() => loadLocalMatches());
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [guestOnlineReady, setGuestOnlineReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authInfo, setAuthInfo] = useState('');
  const supabaseConfigIssue = getSupabaseConfigIssue();

  const [room, setRoom] = useState<RoomState>(() => {
    const initial = loadLocalProfile();
    return {
      code: '',
      hostId: '',
      mode: 'ffa',
      teamSize: 'solo',
      mapTheme: 'stark_tower',
      members: [],
      status: 'idle',
      message: '',
      rtcReady: typeof window !== 'undefined' && typeof RTCPeerConnection !== 'undefined',
      queueElapsed: 0,
      queueCountdown: 5,
      targetPlayers: 6,
      queueStage: '',
      queueBandLabel: getRankFromRp(initial.rp).label,
      targetRp: initial.rp,
    };
  });

  const [online, setOnline] = useState<OnlineSessionState>({
    active: false,
    room: null,
    players: [],
    myUid: '',
    connectionMode: 'idle',
    p2pCount: 0,
    error: '',
    statusText: '',
    voice: {
      micOn: false,
      speakerOn: true,
      micBusy: false,
      micError: '',
      teammateCount: 0,
      connectedVoicePeers: 0,
    },
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const screenRef = useRef<ScreenState>(screen);
  const heroRef = useRef<HeroId>(selectedHero);
  const p2HeroRef = useRef<HeroId>(player2Hero);
  const modeRef = useRef<GameModeId>(selectedMode);
  const teamSizeRef = useRef<TeamSize>(teamSize);
  const mapRef = useRef<MapThemeId>(selectedMap);
  const splitRef = useRef<boolean>(splitScreen);
  const showTouchRef = useRef<boolean>(showTouch);
  const profileRef = useRef<PlayerProfile>(profile);
  const matchesRef = useRef<LocalMatchHistoryItem[]>(matches);
  const audioRef = useRef<GameAudio>(new GameAudio());
  const rendererRef = useRef<CanvasRenderer | null>(null);
  const inputRef = useRef<InputManager | null>(null);
  const lobbyClientRef = useRef<RoomLobbyClient | null>(null);
  const onlineRef = useRef<OnlineRoomManager | null>(null);
  const sizeRef = useRef({ width: 1280, height: 720 });

  const stateRef = useRef<GameState>(
    createInitialState(selectedHero, {
      mode: selectedMode,
      teamSize,
      mapTheme: selectedMap,
      splitScreen: autoSplit,
      player2Hero: 'vegeta',
      demoMode: !autoStart,
      bestScore: readBestKills(),
      lobbyRankRp: profile.rp,
      playerUsername: profile.username,
    })
  );

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    matchesRef.current = matches;
  }, [matches]);

  useEffect(() => {
    screenRef.current = screen;
    document.body.dataset.state = screen === 'select' ? 'title' : screen;
  }, [screen]);

  useEffect(() => {
    heroRef.current = selectedHero;
    lobbyClientRef.current?.syncHero(selectedHero);
    void onlineRef.current?.updateMyHero(selectedHero);
    try {
      window.localStorage.setItem(STORAGE_HERO, selectedHero);
    } catch {
      // Ignore storage errors
    }
  }, [selectedHero]);

  useEffect(() => {
    p2HeroRef.current = player2Hero;
  }, [player2Hero]);

  useEffect(() => {
    modeRef.current = selectedMode;
    void onlineRef.current?.updateRoomSettings({ mode: selectedMode });
    try {
      window.localStorage.setItem(STORAGE_MODE, selectedMode);
    } catch {
      // Ignore storage errors
    }
  }, [selectedMode]);

  useEffect(() => {
    teamSizeRef.current = teamSize;
    void onlineRef.current?.updateRoomSettings({ teamSize });
    try {
      window.localStorage.setItem(STORAGE_TEAM_SIZE, teamSize);
    } catch {
      // Ignore storage errors
    }
  }, [teamSize]);

  useEffect(() => {
    mapRef.current = selectedMap;
    void onlineRef.current?.updateRoomSettings({ mapTheme: selectedMap });
    try {
      window.localStorage.setItem(STORAGE_MAP, selectedMap);
    } catch {
      // Ignore storage errors
    }
  }, [selectedMap]);

  useEffect(() => {
    splitRef.current = splitScreen;
  }, [splitScreen]);

  // Auto-request fullscreen landscape on mobile on first user gesture
  useEffect(() => {
    if (!isMobileViewport()) return;
    let done = false;
    const onFirstGesture = () => {
      if (done) return;
      done = true;
      void requestFullscreenLandscape();
    };
    window.addEventListener('pointerdown', onFirstGesture, { once: true, passive: true });
    window.addEventListener('touchend', onFirstGesture, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('touchend', onFirstGesture);
    };
  }, []);

  useEffect(() => {
    showTouchRef.current = showTouch;
  }, [showTouch]);

  const hydratePermanentAccount = useCallback(async (uid: string, syncedProfile: PlayerProfile) => {
    setGuestOnlineReady(false);
    setAuthError('');
    setProfile(syncedProfile);
    saveLocalProfile(syncedProfile);
    try {
      const [cloudFriends, cloudMatches] = await Promise.all([
        loadCloudFriends(uid),
        loadCloudMatches(uid),
      ]);
      setFriends(cloudFriends);
      saveLocalFriends(cloudFriends);
      if (cloudMatches.length > 0) {
        setMatches(cloudMatches);
        saveLocalMatches(cloudMatches);
      }
    } catch (err) {
      console.error('Failed syncing cloud profile data:', err);
    }
  }, []);

  // Hydrate existing Supabase Auth session on initial mount & watch auth changes
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;

    const applyUser = async (user: ReturnType<typeof getCurrentUser>) => {
      if (cancelled) return;
      if (!user) {
        setGuestOnlineReady(false);
        setProfile({ ...loadLocalProfile(), isCloudSynced: false });
        return;
      }
      if (user.isGuest) {
        setGuestOnlineReady(true);
        setAuthError('');
        setProfile({ ...profileRef.current, isCloudSynced: false });
        return;
      }
      try {
        const synced = await syncOrCreateCloudProfile(
          user.uid,
          user.displayNameHint,
          profileRef.current
        );
        if (cancelled) return;
        await hydratePermanentAccount(user.uid, synced);
      } catch (err) {
        if (!cancelled) {
          console.error('Failed hydrating Supabase profile:', err);
        }
      }
    };

    void fetchSessionUser().then((user) => applyUser(user));
    const unsubscribe = subscribeAuth((user) => {
      if (!user) {
        setGuestOnlineReady(false);
      } else if (user.isGuest) {
        setGuestOnlineReady(true);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [hydratePermanentAccount]);

  const handleOpenAuthModal = useCallback(() => {
    setAuthError('');
    setAuthInfo('');
    setAuthModalOpen(true);
  }, []);

  const handleRegister = useCallback(
    async (params: {
      username: string;
      email: string;
      password: string;
    }): Promise<{ ok: boolean; closeOnSuccess?: boolean }> => {
      setAuthBusy(true);
      setAuthError('');
      setAuthInfo('');
      try {
        const { user, needsEmailConfirm } = await registerAccount(params);
        if (needsEmailConfirm) {
          setAuthInfo('Account created! Check your email to confirm your address, then Log In.');
          return { ok: true, closeOnSuccess: false };
        }
        const created = await syncOrCreateCloudProfile(
          user.uid,
          params.username,
          profileRef.current
        );
        await hydratePermanentAccount(user.uid, created);
        return { ok: true, closeOnSuccess: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not create account.';
        setAuthError(msg);
        return { ok: false };
      } finally {
        setAuthBusy(false);
      }
    },
    [hydratePermanentAccount]
  );

  const handleLogin = useCallback(
    async (params: { email: string; password: string }): Promise<boolean> => {
      setAuthBusy(true);
      setAuthError('');
      setAuthInfo('');
      try {
        const user = await loginAccount(params);
        const synced = await syncOrCreateCloudProfile(
          user.uid,
          user.displayNameHint,
          profileRef.current
        );
        await hydratePermanentAccount(user.uid, synced);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Incorrect email or password.';
        setAuthError(msg);
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    [hydratePermanentAccount]
  );

  const handlePlayAsGuest = useCallback(async (nickname: string) => {
    const cleaned = nickname.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16);
    const finalName = cleaned.length >= 3 ? cleaned : `Guest${Math.floor(100 + Math.random() * 899)}`;
    const updated: PlayerProfile = {
      ...profileRef.current,
      username: finalName,
      usernameLower: finalName.toLowerCase(),
      isCloudSynced: false,
    };
    profileRef.current = updated;
    saveLocalProfile(updated);
    setProfile(updated);

    setAuthBusy(true);
    setAuthError('');
    try {
      await signInAsGuest(finalName);
      setGuestOnlineReady(true);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not start guest session right now. Please try again.';
      setAuthError(msg);
      console.error('Guest sign-in failed:', err);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    try {
      await onlineRef.current?.leaveRoom();
      await signOutAccount();
      setGuestOnlineReady(false);
      const guest = { ...profileRef.current, isCloudSynced: false };
      saveLocalProfile(guest);
      setProfile(guest);
      setLeaderboard([]);
    } catch (err) {
      console.error('Sign-Out failed:', err);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSaveIdentity = useCallback(
    async (updates: {
      username: string;
      avatarHero: HeroId;
      title: string;
      bannerColor: string;
    }) => {
      try {
        const res = await updateCloudProfileIdentity(profileRef.current, updates);
        if (res.ok && res.profile) {
          setProfile(res.profile);
          return { ok: true };
        }
        return { ok: false, error: res.error || 'Could not update profile.' };
      } catch (err) {
        console.error('Identity update failed:', err);
        return { ok: false, error: 'Unable to save profile right now. Try again.' };
      }
    },
    []
  );

  const handleRefreshLeaderboard = useCallback(async () => {
    const me = getCurrentUser();
    if (!profileRef.current.isCloudSynced || !me || me.isGuest) return;
    setLeaderboardLoading(true);
    try {
      const entries = await loadGlobalLeaderboard(me.uid);
      setLeaderboard(entries);
    } catch (err) {
      console.error('Failed loading leaderboard:', err);
    } finally {
      setLeaderboardLoading(false);
    }
  }, []);

  const handleSearchAndAddFriend = useCallback(async (rawUsername: string) => {
    const clean = rawUsername.trim().split('#')[0];
    const check = validateUsername(clean);
    if (!check.ok) {
      return { ok: false, message: check.error || 'Enter a valid username (3–16 chars).' };
    }
    if (check.clean.toLowerCase() === profileRef.current.usernameLower) {
      return { ok: false, message: 'You cannot add yourself as a friend.' };
    }

    const me = getCurrentUser();
    if (!profileRef.current.isCloudSynced || !me || me.isGuest) {
      const localFriend: FriendRecord = {
        friendUid: `local_${check.clean.toLowerCase()}`,
        username: check.clean,
        tag: String(1000 + (check.clean.length * 371) % 8999),
        avatarHero: HERO_IDS[check.clean.length % HERO_IDS.length],
        rp: profileRef.current.rp,
        tier: profileRef.current.tier,
        status: 'accepted',
        isLocalOnly: true,
      };
      setFriends((prev) => {
        if (prev.some((f) => f.friendUid === localFriend.friendUid)) return prev;
        const next = [localFriend, ...prev];
        saveLocalFriends(next);
        return next;
      });
      return {
        ok: true,
        message: `Saved ${check.clean} locally. Create an account to send live friend requests.`,
      };
    }

    try {
      const target = await searchPlayerByUsername(check.clean);
      if (!target) {
        return { ok: false, message: `No player found with username "${check.clean}".` };
      }
      if (target.uid === me.uid) {
        return { ok: false, message: 'You cannot add yourself as a friend.' };
      }
      const req = await sendFriendRequestCloud(profileRef.current, target);
      setFriends((prev) => {
        const next = [req, ...prev.filter((f) => f.friendUid !== req.friendUid)];
        saveLocalFriends(next);
        return next;
      });
      return { ok: true, message: `Friend request sent to ${target.username}#${target.tag}!` };
    } catch (err) {
      console.error('Add friend failed:', err);
      return { ok: false, message: 'Could not reach player directory right now.' };
    }
  }, []);

  const handleAcceptFriend = useCallback((friendUid: string) => {
    setFriends((prev) => {
      const next = prev.map((f) =>
        f.friendUid === friendUid ? { ...f, status: 'accepted' as const } : f
      );
      saveLocalFriends(next);
      return next;
    });
    if (profileRef.current.isCloudSynced && !friendUid.startsWith('local_')) {
      void acceptFriendRequestCloud(friendUid);
    }
  }, []);

  const handleRemoveFriend = useCallback((friendUid: string) => {
    setFriends((prev) => {
      const next = prev.filter((f) => f.friendUid !== friendUid);
      saveLocalFriends(next);
      return next;
    });
    if (profileRef.current.isCloudSynced && !friendUid.startsWith('local_')) {
      void removeFriendCloud(friendUid);
    }
  }, []);

  const handleInviteFriend = useCallback((_friend: FriendRecord) => {
    const p = profileRef.current;
    if (onlineRef.current?.isSignedInForRooms()) {
      void onlineRef.current.createRoom({
        username: p.username,
        tag: p.tag,
        heroId: heroRef.current,
        mode: modeRef.current === 'ffa' ? 'tdm' : modeRef.current,
        teamSize: teamSizeRef.current,
        mapTheme: mapRef.current,
        rp: p.rp,
      });
    } else {
      lobbyClientRef.current?.hostRoom(
        p.username,
        heroRef.current,
        modeRef.current,
        mapRef.current,
        teamSizeRef.current,
        p.rp,
        p.tag
      );
    }
    setLobbyTab('online');
    setScreen('title');
  }, []);

  const finalizeMatchOutcome = useCallback((sim: GameState, snap: MatchSnapshot) => {
    if (snap.kills > readBestKills()) {
      try {
        window.localStorage.setItem(STORAGE_BEST, String(snap.kills));
      } catch {
        // Ignore storage errors
      }
    }

    const current = profileRef.current;
    const lobbyLabel = sim.lobbyRankLabel || getRankFromRp(current.rp).label;
    setLastLobbyRankLabel(lobbyLabel);

    const breakdown = calculateMatchRp({
      currentRp: current.rp,
      mode: snap.mode,
      phase: snap.phase,
      placement: snap.placement,
      kills: snap.kills,
      damageDealt: snap.damageDealt,
      coreScore: snap.coreScore,
      waveReached: snap.waveReached,
      winStreak: current.winStreak,
    });
    setLastRpBreakdown(breakdown);

    const nextStreak = snap.phase === 'victory' ? current.winStreak + 1 : 0;
    const favHero = trackHeroPickAndGetFavorite(snap.heroId, current.favoriteHero);
    const updatedProfile: PlayerProfile = {
      ...current,
      rp: breakdown.newRp,
      peakRp: Math.max(current.peakRp, breakdown.newRp),
      tier: breakdown.newRank.tier,
      wins: current.wins + (snap.phase === 'victory' ? 1 : 0),
      matches: current.matches + 1,
      kills: current.kills + snap.kills,
      deaths: current.deaths + snap.deaths,
      damageDealt: current.damageDealt + Math.round(snap.damageDealt),
      winStreak: nextStreak,
      bestStreak: Math.max(current.bestStreak, nextStreak),
      favoriteHero: favHero,
    };
    profileRef.current = updatedProfile;
    saveLocalProfile(updatedProfile);
    setProfile(updatedProfile);

    const localHistoryItem: LocalMatchHistoryItem = {
      id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      mode: snap.mode,
      teamSize: sim.teamSize,
      mapTheme: snap.mapTheme,
      heroId: snap.heroId,
      outcome: snap.phase,
      kills: snap.kills,
      deaths: snap.deaths,
      damageDealt: Math.round(snap.damageDealt),
      placement: snap.placement,
      rpDelta: breakdown.delta,
      rpAfter: updatedProfile.rp,
      tierAfter: updatedProfile.tier,
      lobbyRankLabel: lobbyLabel,
      createdAtMs: Date.now(),
    };
    const nextHistory = [localHistoryItem, ...matchesRef.current].slice(0, 20);
    matchesRef.current = nextHistory;
    saveLocalMatches(nextHistory);
    setMatches(nextHistory);

    if (updatedProfile.isCloudSynced) {
      void persistMatchResultToCloud(
        updatedProfile,
        snap,
        sim.teamSize,
        breakdown.delta,
        lobbyLabel
      ).catch((err) => console.error('Cloud match save failed:', err));
    }
  }, []);

  const startMatch = useCallback(
    (
      heroId?: HeroId,
      override?: {
        mode?: GameModeId;
        teamSize?: TeamSize;
        mapTheme?: MapThemeId;
        seed?: number;
        localTeam?: TeamId;
        onlineMatch?: boolean;
        remotePeers?: { uid: string; username: string; heroId: HeroId; team: TeamId; rp?: number }[];
      }
    ) => {
      if (isMobileViewport()) {
        void requestFullscreenLandscape();
      }
      const hero = heroId ?? heroRef.current;
      const mode = override?.mode ?? modeRef.current;
      const nextTeamSize = override?.teamSize ?? teamSizeRef.current;
      const mapTheme = override?.mapTheme ?? mapRef.current;
      const seed = override?.seed ?? Math.floor(Math.random() * 99999);
      if (heroId) setSelectedHero(heroId);
      if (override?.teamSize) setTeamSize(override.teamSize);
      audioRef.current.unlock();
      audioRef.current.play('ui_click');

      const p = profileRef.current;
      const fresh = createInitialState(hero, {
        mode,
        teamSize: nextTeamSize,
        mapTheme,
        mapSeed: seed,
        splitScreen: override?.onlineMatch ? false : splitRef.current,
        player2Hero: p2HeroRef.current,
        demoMode: false,
        bestScore: readBestKills(),
        lobbyRankRp: p.rp,
        playerUsername: p.username,
        localTeam: override?.localTeam,
        remotePeers: override?.remotePeers,
        onlineMatch: override?.onlineMatch,
      });
      stateRef.current = fresh;
      const p1 = fresh.fighters.find((f) => f.id === fresh.playerId);
      if (p1 && rendererRef.current) rendererRef.current.snapCamera(p1.x, p1.y, 1);
      if (fresh.player2Id) {
        const p2 = fresh.fighters.find((f) => f.id === fresh.player2Id);
        if (p2 && rendererRef.current) rendererRef.current.snapCamera(p2.x, p2.y, 2);
      }

      inputRef.current?.clear();
      setResult(null);
      setLastRpBreakdown(null);
      setHud(buildHudSnapshot(fresh));
      setScreen('playing');
      document.body.dataset.state = 'playing';
    },
    []
  );

  // Setup local same-browser BroadcastChannel lobby fallback
  useEffect(() => {
    const client = new RoomLobbyClient(
      (nextRoom) => setRoom(nextRoom),
      (payload) => startMatch(undefined, payload)
    );
    lobbyClientRef.current = client;
    return () => {
      client.dispose();
      lobbyClientRef.current = null;
    };
  }, [startMatch]);

  // Setup real cross-device Supabase Realtime + WebRTC P2P multiplayer manager
  useEffect(() => {
    const mgr = new OnlineRoomManager(
      (next) => setOnline(next),
      (payload) => {
        const myUid = getCurrentUser()?.uid ?? '';
        const remotes = payload.players
          .filter((pl) => pl.uid !== myUid)
          .map((pl) => ({
            uid: pl.uid,
            username: pl.username,
            heroId: pl.heroId,
            team: pl.team,
            rp: pl.rp,
          }));
        startMatch(heroRef.current, {
          mode: payload.mode,
          teamSize: payload.teamSize,
          mapTheme: payload.mapTheme,
          seed: payload.seed,
          localTeam: payload.localTeam,
          remotePeers: remotes,
          onlineMatch: true,
        });
      }
    );
    onlineRef.current = mgr;
    return () => {
      mgr.dispose();
      onlineRef.current = null;
    };
  }, [startMatch]);

  const openLobby = useCallback((nextTab: LobbyTab) => {
    audioRef.current.unlock();
    audioRef.current.play('ui_click');
    inputRef.current?.clear();
    setResult(null);
    setLobbyTab(nextTab);
    setScreen(nextTab === 'fighters' ? 'select' : 'title');
  }, []);

  const handleToggleMute = useCallback(() => {
    audioRef.current.unlock();
    setMuted(audioRef.current.toggleMute());
  }, []);

  // Keyboard start shortcut on lobby
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      if (
        (screenRef.current === 'title' || screenRef.current === 'select') &&
        (e.code === 'Enter' || e.code === 'Space')
      ) {
        e.preventDefault();
        startMatch();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [startMatch]);

  // Mount Canvas2D & fixed-timestep 60Hz loop ONCE
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderer = new CanvasRenderer(ctx);
    rendererRef.current = renderer;

    const inputMgr = new InputManager({
      onUserGesture: () => audioRef.current.unlock(),
    });
    inputRef.current = inputMgr;
    const detachInput = inputMgr.attach(canvas);

    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const isCompact = w < 900 || h < 540 || showTouchRef.current;
      const dpr = Math.min(isCompact ? 1.5 : 2, window.devicePixelRatio || 1);
      sizeRef.current = { width: w, height: h };
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;
    let hudTimer = 0;

    setHud(buildHudSnapshot(stateRef.current));

    const loop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      if (inputMgr.consumeMute()) {
        setMuted(audioRef.current.toggleMute());
      }
      if (inputMgr.consumePause()) {
        if (screenRef.current === 'playing') {
          inputMgr.clear();
          setScreen('paused');
        } else if (screenRef.current === 'paused') {
          inputMgr.clear();
          setScreen('playing');
        }
      }

      const mode = screenRef.current;
      const sim = stateRef.current;

      if (mode === 'playing') {
        accumulator += dt;
        const { width, height } = sizeRef.current;
        while (accumulator >= FIXED_DT) {
          accumulator -= FIXED_DT;
          const inputs: Record<string, PlayerInput> = {};
          const cam1 = renderer.getCamera(1);

          let localPrimaryHeld = false;
          const p1Fighter = sim.fighters.find((f) => f.id === sim.playerId);
          if (p1Fighter && p1Fighter.alive && p1Fighter.isPlayer) {
            const p1In = inputMgr.sampleP1(
              cam1.x,
              cam1.y,
              cam1.zoom,
              sim.splitScreen ? width / 2 : width,
              height,
              p1Fighter.x,
              p1Fighter.y,
              sim.splitScreen
            );
            inputs[p1Fighter.id] = p1In;
            localPrimaryHeld = p1In.primaryHeld;
            if (sim.onlineMatch && onlineRef.current) {
              if (p1In.signaturePressed) onlineRef.current.recordLocalAbilityPulse('sig');
              if (p1In.ultPressed) onlineRef.current.recordLocalAbilityPulse('ult');
              if (p1In.dashPressed) onlineRef.current.recordLocalAbilityPulse('dash');
            }
          }

          const remoteInputs =
            sim.onlineMatch && onlineRef.current
              ? onlineRef.current.syncGameTick(sim, localPrimaryHeld, FIXED_DT)
              : {};

          for (const f of sim.fighters) {
            if (!f.alive || f.id === sim.playerId) continue;
            if (f.id === sim.player2Id && f.isPlayer) {
              inputs[f.id] = inputMgr.sampleP2(f.x, f.y, f.facing);
            } else if (f.isRemote) {
              if (remoteInputs[f.id]) {
                inputs[f.id] = remoteInputs[f.id];
              }
            } else {
              inputs[f.id] = computeBotInput(sim, f, FIXED_DT);
            }
          }

          stepSimulation(sim, inputs, FIXED_DT);

          if (sim.pendingEvents.length > 0) {
            renderer.handleEvents(sim.pendingEvents);
            for (const ev of sim.pendingEvents) {
              if (ev.type === 'hitstop') {
                sim.hitstopTimer = Math.max(sim.hitstopTimer, ev.duration);
              } else if (ev.type === 'sfx') {
                audioRef.current.play(ev.sound, ev.intensity);
              }
            }
          }

          if (
            !sim.demoMode &&
            (sim.phase === 'victory' || sim.phase === 'defeat') &&
            sim.finishDelay <= 0
          ) {
            const snap = buildMatchSnapshot(sim);
            finalizeMatchOutcome(sim, snap);
            setResult(snap);
            setScreen('gameover');
            inputMgr.clear();
            break;
          }
        }

        renderer.updateEffects(dt);
        const mouse = inputMgr.getMouseScreenPos();
        renderer.render(sim, width, height, dt, {
          mouseX: mouse.x,
          mouseY: mouse.y,
          showCrosshair: !showTouchRef.current,
        });
      }

      hudTimer += dt;
      if (hudTimer >= 0.065 && mode === 'playing') {
        hudTimer = 0;
        setHud(buildHudSnapshot(sim));
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      detachInput();
    };
  }, [finalizeMatchOutcome]);

  const handleLaunchFromLobby = useCallback(
    (heroId?: HeroId) => {
      const st = lobbyClientRef.current?.getState();
      if (st && st.status === 'hosting') {
        lobbyClientRef.current?.broadcastStart(
          modeRef.current,
          mapRef.current,
          42,
          teamSizeRef.current
        );
      }
      startMatch(heroId);
    },
    [startMatch]
  );

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0b0f19]">
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        className={`block w-full h-full ${screen === 'playing' && !showTouch && !splitScreen ? 'cursor-none' : 'cursor-default'}`}
      />

      {(screen === 'title' || screen === 'select') && (
        <LobbyScreen
          tab={lobbyTab}
          selectedHero={selectedHero}
          player2Hero={player2Hero}
          selectedMode={selectedMode}
          teamSize={teamSize}
          selectedMap={selectedMap}
          splitScreen={splitScreen}
          muted={muted}
          room={room}
          online={online}
          profile={profile}
          friends={friends}
          matches={matches}
          leaderboard={leaderboard}
          leaderboardLoading={leaderboardLoading}
          authBusy={authBusy}
          guestOnlineReady={guestOnlineReady}
          authError={authError}
          supabaseReady={isSupabaseConfigured}
          supabaseNotice={supabaseConfigIssue}
          onChangeTab={(next) => {
            audioRef.current.unlock();
            audioRef.current.play('ui_click');
            setLobbyTab(next);
            setScreen(next === 'fighters' ? 'select' : 'title');
          }}
          onSelectHero={(h) => {
            audioRef.current.unlock();
            audioRef.current.play('ui_click');
            setSelectedHero(h);
          }}
          onSelectP2Hero={(h) => setPlayer2Hero(h)}
          onSelectMode={(m) => {
            audioRef.current.unlock();
            audioRef.current.play('ui_click');
            setSelectedMode(m);
          }}
          onSelectTeamSize={(s) => {
            audioRef.current.unlock();
            audioRef.current.play('ui_click');
            setTeamSize(s);
          }}
          onSelectMap={(m) => {
            audioRef.current.unlock();
            audioRef.current.play('ui_click');
            setSelectedMap(m);
          }}
          onToggleSplitScreen={() => setSplitScreen((prev) => !prev)}
          onToggleMute={handleToggleMute}
          onHostRoom={() => {
            const p = profileRef.current;
            if (onlineRef.current?.isSignedInForRooms()) {
              const roomMode = selectedMode === 'ffa' ? 'tdm' : selectedMode;
              if (selectedMode === 'ffa') setSelectedMode('tdm');
              void onlineRef.current.createRoom({
                username: p.username,
                tag: p.tag,
                heroId: selectedHero,
                mode: roomMode,
                teamSize,
                mapTheme: selectedMap,
                rp: p.rp,
              });
            } else {
              setAuthError('Tap "Play as Guest" above or Sign In to host a cross-device room!');
            }
          }}
          onJoinRoom={(code) => {
            const p = profileRef.current;
            if (onlineRef.current?.isSignedInForRooms()) {
              void onlineRef.current.joinRoom({
                rawCode: code,
                username: p.username,
                tag: p.tag,
                heroId: selectedHero,
                rp: p.rp,
              });
            } else {
              setAuthError('Tap "Play as Guest" above or Sign In to join a friend’s room!');
            }
          }}
          onLeaveRoom={() => {
            if (onlineRef.current?.getSessionState().active) {
              void onlineRef.current.leaveRoom();
            } else {
              lobbyClientRef.current?.leaveRoom();
            }
          }}
          onSwitchRoomTeam={() => void onlineRef.current?.switchMyTeam()}
          onToggleRoomReady={() => void onlineRef.current?.toggleMyReady()}
          onToggleMic={() => void onlineRef.current?.toggleMic()}
          onToggleSpeaker={() => onlineRef.current?.toggleSpeaker()}
          onStartOnlineMatch={() => void onlineRef.current?.startMatchAsHost()}
          onStartMatchmaking={() =>
            lobbyClientRef.current?.startMatchmaking(
              profileRef.current.username,
              selectedHero,
              selectedMode,
              selectedMap,
              teamSize,
              profileRef.current.rp,
              profileRef.current.tag
            )
          }
          onCancelMatchmaking={() => lobbyClientRef.current?.cancelMatchmaking()}
          onLaunchMatchNow={() => lobbyClientRef.current?.launchMatchNow()}
          onPlay={handleLaunchFromLobby}
          onSignIn={handleOpenAuthModal}
          onPlayAsGuest={(nickname) => void handlePlayAsGuest(nickname)}
          onSignOut={() => void handleSignOut()}
          onSaveIdentity={handleSaveIdentity}
          onSearchAndAddFriend={handleSearchAndAddFriend}
          onAcceptFriend={handleAcceptFriend}
          onRemoveFriend={handleRemoveFriend}
          onInviteFriend={handleInviteFriend}
          onRefreshLeaderboard={() => void handleRefreshLeaderboard()}
        />
      )}

      {screen === 'playing' && hud && (
        <>
          <HudOverlay
            hud={hud}
            muted={muted}
            showTouch={showTouch}
            onlineRoomCode={online.active && online.room ? online.room.roomCode : undefined}
            onlineConnLabel={
              online.connectionMode === 'p2p'
                ? 'P2P'
                : online.connectionMode === 'relay'
                  ? 'CLOUD'
                  : 'LIVE'
            }
            micOn={online.voice.micOn}
            speakerOn={online.voice.speakerOn}
            onToggleMic={() => void onlineRef.current?.toggleMic()}
            onToggleSpeaker={() => onlineRef.current?.toggleSpeaker()}
            onToggleTouch={() => setShowTouch((prev) => !prev)}
            onToggleMute={handleToggleMute}
            onPause={() => {
              inputRef.current?.clear();
              setScreen('paused');
            }}
          />
          {showTouch && (
            <TouchControls
              ultReady={(hud.player?.ultCharge ?? 0) >= 100 && (hud.player?.empTimer ?? 0) <= 0}
              ultCharge={hud.player?.ultCharge ?? 0}
              sigReady={(hud.player?.signatureCd ?? 1) <= 0 && (hud.player?.empTimer ?? 0) <= 0}
              sigCd={hud.player?.signatureCd ?? 0}
              dashReady={(hud.player?.dashCd ?? 1) <= 0 && (hud.player?.empTimer ?? 0) <= 0}
              dashCd={hud.player?.dashCd ?? 0}
              onUpdate={(partial) => inputRef.current?.updateTouch(partial)}
              onAction={(action) => inputRef.current?.queueTouchAction(action)}
            />
          )}
        </>
      )}

      {screen === 'paused' && (
        <PauseModal
          onResume={() => {
            inputRef.current?.clear();
            setScreen('playing');
          }}
          onRestart={() => startMatch()}
          onSelectFighter={() => openLobby('fighters')}
          onTitle={() => openLobby('play')}
        />
      )}

      {screen === 'gameover' && result && (
        <ResultModal
          result={result}
          rpBreakdown={lastRpBreakdown}
          lobbyRankLabel={lastLobbyRankLabel}
          onRematch={() => startMatch()}
          onSelectFighter={() => openLobby('fighters')}
          onViewRank={() => openLobby('rank')}
        />
      )}
      <AuthModal
        open={authModalOpen}
        defaultUsername={profile.username}
        busy={authBusy}
        error={authError}
        infoMessage={authInfo}
        supabaseReady={isSupabaseConfigured}
        supabaseNotice={supabaseConfigIssue}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthError('');
          setAuthInfo('');
        }}
        onLogin={handleLogin}
        onRegister={handleRegister}
      />
      <MobileOrientationGate />
    </main>
  );
}
