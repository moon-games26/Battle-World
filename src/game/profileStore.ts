import { auth, authFetch } from '../firebase';
import {
  CURRENT_SEASON,
  generatePlayerTag,
  getRankFromRp,
  type LocalMatchHistoryItem,
  type RankTierId,
  validateUsername,
} from './ranks';
import type { HeroId, MatchSnapshot, TeamSize } from './types';

export interface PlayerProfile {
  uid: string;
  username: string;
  usernameLower: string;
  tag: string;
  avatarHero: HeroId;
  title: string;
  bannerColor: string;
  rp: number;
  peakRp: number;
  tier: RankTierId;
  wins: number;
  matches: number;
  kills: number;
  deaths: number;
  damageDealt: number;
  winStreak: number;
  bestStreak: number;
  favoriteHero: HeroId;
  season: number;
  isCloudSynced: boolean;
}

export interface FriendRecord {
  friendUid: string;
  username: string;
  tag: string;
  avatarHero: HeroId;
  rp: number;
  tier: RankTierId;
  status: 'accepted' | 'pending_out' | 'pending_in';
  isLocalOnly?: boolean;
}

export interface LeaderboardEntry {
  uid: string;
  username: string;
  tag: string;
  avatarHero: HeroId;
  title: string;
  rp: number;
  tier: RankTierId;
  wins: number;
  matches: number;
  kills: number;
  isMe?: boolean;
}

const STORAGE_PROFILE = 'vb_profile_v1';
const STORAGE_FRIENDS = 'vb_friends_v1';
const STORAGE_MATCHES = 'vb_matches_v1';
const STORAGE_HERO_COUNTS = 'vb_hero_counts_v1';

async function readApiError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    if (typeof data?.error === 'string' && data.error.trim()) return data.error;
  } catch {
    // Ignore non-JSON bodies
  }
  return fallback;
}

function createDefaultGuestProfile(): PlayerProfile {
  return {
    uid: 'guest_local',
    username: 'AceBrawler',
    usernameLower: 'acebrawler',
    tag: generatePlayerTag(),
    avatarHero: 'ironman',
    title: 'Rookie Brawler',
    bannerColor: '#facc15',
    rp: 0,
    peakRp: 0,
    tier: 'bronze',
    wins: 0,
    matches: 0,
    kills: 0,
    deaths: 0,
    damageDealt: 0,
    winStreak: 0,
    bestStreak: 0,
    favoriteHero: 'ironman',
    season: CURRENT_SEASON,
    isCloudSynced: false,
  };
}

export function loadLocalProfile(): PlayerProfile {
  if (typeof window === 'undefined') return createDefaultGuestProfile();
  try {
    const raw = window.localStorage.getItem(STORAGE_PROFILE);
    if (!raw) {
      const def = createDefaultGuestProfile();
      window.localStorage.setItem(STORAGE_PROFILE, JSON.stringify(def));
      return def;
    }
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const valid = validateUsername(parsed.username ?? '');
    const username = valid.ok ? valid.clean : 'AceBrawler';
    const rp = Math.max(0, Math.floor(Number(parsed.rp) || 0));
    const peakRp = Math.max(rp, Math.floor(Number(parsed.peakRp) || rp));
    const wins = Math.max(0, Math.floor(Number(parsed.wins) || 0));
    const matches = Math.max(wins, Math.floor(Number(parsed.matches) || wins));
    const winStreak = Math.max(0, Math.floor(Number(parsed.winStreak) || 0));
    return {
      uid: typeof parsed.uid === 'string' && parsed.uid ? parsed.uid : 'guest_local',
      username,
      usernameLower: username.toLowerCase(),
      tag:
        typeof parsed.tag === 'string' && /^\d{4}$/.test(parsed.tag)
          ? parsed.tag
          : generatePlayerTag(),
      avatarHero: parsed.avatarHero ?? 'ironman',
      title:
        typeof parsed.title === 'string' && parsed.title.length >= 2
          ? parsed.title.slice(0, 28)
          : 'Rookie Brawler',
      bannerColor:
        typeof parsed.bannerColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.bannerColor)
          ? parsed.bannerColor
          : '#facc15',
      rp,
      peakRp,
      tier: getRankFromRp(rp).tier,
      wins,
      matches,
      kills: Math.max(0, Math.floor(Number(parsed.kills) || 0)),
      deaths: Math.max(0, Math.floor(Number(parsed.deaths) || 0)),
      damageDealt: Math.max(0, Math.floor(Number(parsed.damageDealt) || 0)),
      winStreak,
      bestStreak: Math.max(winStreak, Math.floor(Number(parsed.bestStreak) || winStreak)),
      favoriteHero: parsed.favoriteHero ?? parsed.avatarHero ?? 'ironman',
      season: CURRENT_SEASON,
      isCloudSynced: Boolean(parsed.isCloudSynced),
    };
  } catch {
    return createDefaultGuestProfile();
  }
}

export function saveLocalProfile(profile: PlayerProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_PROFILE, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalFriends(): FriendRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_FRIENDS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 40) : [];
  } catch {
    return [];
  }
}

export function saveLocalFriends(friends: FriendRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_FRIENDS, JSON.stringify(friends.slice(0, 40)));
  } catch {
    // Ignore storage errors
  }
}

export function loadLocalMatches(): LocalMatchHistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_MATCHES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 25) : [];
  } catch {
    return [];
  }
}

export function saveLocalMatches(items: LocalMatchHistoryItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_MATCHES, JSON.stringify(items.slice(0, 25)));
  } catch {
    // Ignore storage errors
  }
}

export function trackHeroPickAndGetFavorite(heroId: HeroId, fallback: HeroId): HeroId {
  if (typeof window === 'undefined') return heroId;
  try {
    const raw = window.localStorage.getItem(STORAGE_HERO_COUNTS);
    const counts: Record<string, number> = raw ? JSON.parse(raw) : {};
    counts[heroId] = (counts[heroId] ?? 0) + 1;
    window.localStorage.setItem(STORAGE_HERO_COUNTS, JSON.stringify(counts));
    let best = fallback;
    let max = -1;
    for (const [k, v] of Object.entries(counts)) {
      if (v > max) {
        max = v;
        best = k as HeroId;
      }
    }
    return best;
  } catch {
    return heroId;
  }
}

/**
 * Loads the signed-in user's PostgreSQL profile, or creates one seeded from their guest save.
 */
export async function syncOrCreateCloudProfile(
  _uid: string,
  displayNameHint: string | null,
  guestProfile: PlayerProfile
): Promise<PlayerProfile> {
  const res = await authFetch('/api/profile/sync', {
    method: 'POST',
    body: JSON.stringify({ displayNameHint, guestProfile }),
  });
  if (!res.ok) {
    throw new Error(await readApiError(res, 'Could not sync player profile.'));
  }
  const data = (await res.json()) as { profile: PlayerProfile };
  saveLocalProfile(data.profile);
  return data.profile;
}

export async function updateCloudProfileIdentity(
  current: PlayerProfile,
  updates: {
    username: string;
    avatarHero: HeroId;
    title: string;
    bannerColor: string;
  }
): Promise<{ ok: boolean; profile?: PlayerProfile; error?: string }> {
  const valid = validateUsername(updates.username);
  if (!valid.ok) return { ok: false, error: valid.error };

  const uid = auth.currentUser?.uid;
  const nextProfile: PlayerProfile = {
    ...current,
    username: valid.clean,
    usernameLower: valid.clean.toLowerCase(),
    avatarHero: updates.avatarHero,
    title: updates.title.slice(0, 28),
    bannerColor: /^#[0-9a-fA-F]{6}$/.test(updates.bannerColor) ? updates.bannerColor : '#facc15',
  };

  if (!uid || !current.isCloudSynced || auth.currentUser?.isAnonymous) {
    saveLocalProfile(nextProfile);
    return { ok: true, profile: nextProfile };
  }

  const res = await authFetch('/api/profile/identity', {
    method: 'PATCH',
    body: JSON.stringify({
      username: valid.clean,
      avatarHero: nextProfile.avatarHero,
      title: nextProfile.title,
      bannerColor: nextProfile.bannerColor,
    }),
  });
  if (!res.ok) {
    return { ok: false, error: await readApiError(res, 'Could not update profile.') };
  }
  const data = (await res.json()) as { profile: PlayerProfile };
  saveLocalProfile(data.profile);
  return { ok: true, profile: data.profile };
}

export async function persistMatchResultToCloud(
  profile: PlayerProfile,
  snap: MatchSnapshot,
  teamSize: TeamSize,
  rpDelta: number,
  lobbyRankLabel: string
): Promise<LocalMatchHistoryItem> {
  const localItem: LocalMatchHistoryItem = {
    id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    mode: snap.mode,
    teamSize,
    mapTheme: snap.mapTheme,
    heroId: snap.heroId,
    outcome: snap.phase,
    kills: snap.kills,
    deaths: snap.deaths,
    damageDealt: Math.round(snap.damageDealt),
    placement: snap.placement,
    rpDelta,
    rpAfter: profile.rp,
    tierAfter: profile.tier,
    lobbyRankLabel: lobbyRankLabel.slice(0, 24),
    createdAtMs: Date.now(),
  };

  const uid = auth.currentUser?.uid;
  if (!uid || !profile.isCloudSynced || auth.currentUser?.isAnonymous) return localItem;

  const res = await authFetch('/api/matches', {
    method: 'POST',
    body: JSON.stringify({
      profile: {
        rp: profile.rp,
        peakRp: profile.peakRp,
        wins: profile.wins,
        matches: profile.matches,
        kills: profile.kills,
        deaths: profile.deaths,
        damageDealt: profile.damageDealt,
        winStreak: profile.winStreak,
        bestStreak: profile.bestStreak,
        favoriteHero: profile.favoriteHero,
      },
      match: {
        mode: snap.mode,
        teamSize,
        mapTheme: snap.mapTheme,
        heroId: snap.heroId,
        outcome: snap.phase,
        kills: snap.kills,
        deaths: snap.deaths,
        damageDealt: snap.damageDealt,
        placement: snap.placement,
        rpDelta,
        lobbyRankLabel: lobbyRankLabel.slice(0, 24),
      },
    }),
  });
  if (!res.ok) {
    throw new Error(await readApiError(res, 'Could not save match record.'));
  }
  const data = (await res.json()) as { match?: LocalMatchHistoryItem };
  return data.match ?? localItem;
}

export async function loadCloudMatches(_uid: string): Promise<LocalMatchHistoryItem[]> {
  const res = await authFetch('/api/matches');
  if (!res.ok) {
    throw new Error(await readApiError(res, 'Could not load match history.'));
  }
  const data = (await res.json()) as { matches: LocalMatchHistoryItem[] };
  return Array.isArray(data.matches) ? data.matches : [];
}

export async function loadCloudFriends(_uid: string): Promise<FriendRecord[]> {
  const res = await authFetch('/api/friends');
  if (!res.ok) {
    throw new Error(await readApiError(res, 'Could not load friends list.'));
  }
  const data = (await res.json()) as { friends: FriendRecord[] };
  return Array.isArray(data.friends) ? data.friends : [];
}

export async function searchPlayerByUsername(raw: string): Promise<PlayerProfile | null> {
  const clean = raw.trim().split('#')[0].toLowerCase();
  if (clean.length < 3 || clean.length > 16 || !/^[a-z0-9_-]+$/.test(clean)) return null;
  const res = await authFetch(`/api/players/search?username=${encodeURIComponent(clean)}`);
  if (!res.ok) {
    throw new Error(await readApiError(res, 'Player search failed.'));
  }
  const data = (await res.json()) as { player: PlayerProfile | null };
  return data.player ?? null;
}

export async function sendFriendRequestCloud(
  _me: PlayerProfile,
  target: PlayerProfile
): Promise<FriendRecord> {
  const res = await authFetch('/api/friends/request', {
    method: 'POST',
    body: JSON.stringify({ targetUid: target.uid }),
  });
  if (!res.ok) {
    throw new Error(await readApiError(res, 'Could not send friend request.'));
  }
  const data = (await res.json()) as { friend: FriendRecord };
  return data.friend;
}

export async function acceptFriendRequestCloud(friendUid: string): Promise<void> {
  const res = await authFetch(`/api/friends/${encodeURIComponent(friendUid)}/accept`, {
    method: 'POST',
  });
  if (!res.ok) {
    throw new Error(await readApiError(res, 'Could not accept friend request.'));
  }
}

export async function removeFriendCloud(friendUid: string): Promise<void> {
  const res = await authFetch(`/api/friends/${encodeURIComponent(friendUid)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error(await readApiError(res, 'Could not remove friend.'));
  }
}

export async function loadGlobalLeaderboard(_meUid: string): Promise<LeaderboardEntry[]> {
  const res = await authFetch('/api/leaderboard');
  if (!res.ok) {
    throw new Error(await readApiError(res, 'Could not load leaderboard.'));
  }
  const data = (await res.json()) as { entries: LeaderboardEntry[] };
  return Array.isArray(data.entries) ? data.entries : [];
}
