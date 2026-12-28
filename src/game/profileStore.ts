import { getCurrentUser } from '../lib/auth';
import { getSupabase, tryGetSupabase } from '../lib/supabase';
import { HERO_IDS } from './heroes';
import {
  CURRENT_SEASON,
  generatePlayerTag,
  getRankFromRp,
  type LocalMatchHistoryItem,
  type RankTierId,
  validateUsername,
} from './ranks';
import type { GameModeId, HeroId, MapThemeId, MatchSnapshot, TeamSize } from './types';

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

interface ProfileRow {
  uid: string;
  username: string;
  username_lower: string;
  tag: string;
  avatar_hero: string;
  title: string;
  banner_color: string;
  rp: number;
  peak_rp: number;
  tier: string;
  wins: number;
  matches: number;
  kills: number;
  deaths: number;
  damage_dealt: number;
  win_streak: number;
  best_streak: number;
  favorite_hero: string;
  season: number;
}

interface MatchRow {
  id: string;
  mode: string;
  team_size: string;
  map_theme: string;
  hero_id: string;
  outcome: string;
  kills: number;
  deaths: number;
  damage_dealt: number;
  placement: number;
  rp_delta: number;
  rp_after: number;
  tier_after: string;
  lobby_rank_label: string;
  created_at: string;
}

const STORAGE_PROFILE = 'vb_profile_v1';
const STORAGE_FRIENDS = 'vb_friends_v1';
const STORAGE_MATCHES = 'vb_matches_v1';
const STORAGE_HERO_COUNTS = 'vb_hero_counts_v1';

function safeHero(raw: unknown): HeroId {
  return HERO_IDS.includes(raw as HeroId) ? (raw as HeroId) : 'ironman';
}

function mapProfileRow(row: ProfileRow): PlayerProfile {
  const rp = Math.max(0, Math.floor(Number(row.rp) || 0));
  const peakRp = Math.max(rp, Math.floor(Number(row.peak_rp) || rp));
  const wins = Math.max(0, Math.floor(Number(row.wins) || 0));
  const matches = Math.max(wins, Math.floor(Number(row.matches) || wins));
  const winStreak = Math.max(0, Math.floor(Number(row.win_streak) || 0));
  return {
    uid: row.uid,
    username: row.username,
    usernameLower: row.username_lower,
    tag: /^\d{4}$/.test(row.tag) ? row.tag : '1000',
    avatarHero: safeHero(row.avatar_hero),
    title: row.title || 'Rookie Brawler',
    bannerColor: /^#[0-9a-fA-F]{6}$/.test(row.banner_color) ? row.banner_color : '#facc15',
    rp,
    peakRp,
    tier: getRankFromRp(rp).tier,
    wins,
    matches,
    kills: Math.max(0, Math.floor(Number(row.kills) || 0)),
    deaths: Math.max(0, Math.floor(Number(row.deaths) || 0)),
    damageDealt: Math.max(0, Math.floor(Number(row.damage_dealt) || 0)),
    winStreak,
    bestStreak: Math.max(winStreak, Math.floor(Number(row.best_streak) || winStreak)),
    favoriteHero: safeHero(row.favorite_hero),
    season: Number(row.season) || CURRENT_SEASON,
    isCloudSynced: true,
  };
}

function mapMatchRow(row: MatchRow): LocalMatchHistoryItem {
  return {
    id: row.id,
    mode: row.mode as GameModeId,
    teamSize: (row.team_size === 'duo' || row.team_size === 'squad' ? row.team_size : 'solo') as TeamSize,
    mapTheme: row.map_theme as MapThemeId,
    heroId: safeHero(row.hero_id),
    outcome: row.outcome === 'victory' ? 'victory' : 'defeat',
    kills: Number(row.kills) || 0,
    deaths: Number(row.deaths) || 0,
    damageDealt: Number(row.damage_dealt) || 0,
    placement: Number(row.placement) || 1,
    rpDelta: Number(row.rp_delta) || 0,
    rpAfter: Number(row.rp_after) || 0,
    tierAfter: getRankFromRp(Number(row.rp_after) || 0).tier,
    lobbyRankLabel: row.lobby_rank_label || 'Bronze III',
    createdAtMs: Date.parse(row.created_at) || Date.now(),
  };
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
      avatarHero: safeHero(parsed.avatarHero),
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
      favoriteHero: safeHero(parsed.favoriteHero ?? parsed.avatarHero),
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

function buildFallbackUsername(uid: string): string {
  const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4) || '1000';
  return `Hero_${suffix}`.slice(0, 16);
}

/**
 * Loads the signed-in user's Supabase profile, or creates one seeded from their guest save.
 */
export async function syncOrCreateCloudProfile(
  uid: string,
  displayNameHint: string | null,
  guestProfile: PlayerProfile
): Promise<PlayerProfile> {
  const supabase = tryGetSupabase();
  if (!supabase) {
    const valid = validateUsername((displayNameHint || guestProfile.username || '').trim());
    const chosenName = valid.ok ? valid.clean : guestProfile.username || 'AceBrawler';
    const localProfile: PlayerProfile = {
      ...guestProfile,
      uid,
      username: chosenName,
      usernameLower: chosenName.toLowerCase(),
      isCloudSynced: false,
    };
    saveLocalProfile(localProfile);
    return localProfile;
  }

  const { data: existing, error: fetchErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('uid', uid)
    .maybeSingle();

  if (fetchErr) {
    throw new Error(fetchErr.message || 'Could not load player profile.');
  }
  if (existing) {
    const mapped = mapProfileRow(existing as ProfileRow);
    saveLocalProfile(mapped);
    return mapped;
  }

  const candidateRaw = (displayNameHint || guestProfile.username || '').trim();
  const valid = validateUsername(candidateRaw);
  let chosenName = valid.ok ? valid.clean : buildFallbackUsername(uid);

  // Check for unique username collision and auto-suffix on first cloud creation
  const { data: collision } = await supabase
    .from('profiles')
    .select('uid')
    .eq('username_lower', chosenName.toLowerCase())
    .maybeSingle();

  if (collision) {
    const rand = String(Math.floor(100 + Math.random() * 899));
    chosenName = `${chosenName.slice(0, 12)}_${rand}`;
  }

  const rp = Math.max(0, Math.floor(guestProfile.rp || 0));
  const peakRp = Math.max(rp, Math.floor(guestProfile.peakRp || rp));
  const wins = Math.max(0, Math.floor(guestProfile.wins || 0));
  const matches = Math.max(wins, Math.floor(guestProfile.matches || wins));
  const tag = /^\d{4}$/.test(guestProfile.tag) ? guestProfile.tag : generatePlayerTag();

  const insertPayload = {
    uid,
    username: chosenName,
    username_lower: chosenName.toLowerCase(),
    tag,
    avatar_hero: safeHero(guestProfile.avatarHero),
    title: (guestProfile.title || 'Rookie Brawler').slice(0, 28),
    banner_color: /^#[0-9a-fA-F]{6}$/.test(guestProfile.bannerColor)
      ? guestProfile.bannerColor
      : '#facc15',
    rp,
    peak_rp: peakRp,
    tier: getRankFromRp(rp).tier,
    wins,
    matches,
    kills: Math.max(0, Math.floor(guestProfile.kills || 0)),
    deaths: Math.max(0, Math.floor(guestProfile.deaths || 0)),
    damage_dealt: Math.max(0, Math.floor(guestProfile.damageDealt || 0)),
    win_streak: Math.max(0, Math.floor(guestProfile.winStreak || 0)),
    best_streak: Math.max(0, Math.floor(guestProfile.bestStreak || 0)),
    favorite_hero: safeHero(guestProfile.favoriteHero ?? guestProfile.avatarHero),
    season: CURRENT_SEASON,
  };

  const { data: created, error: insertErr } = await supabase
    .from('profiles')
    .insert(insertPayload)
    .select('*')
    .single();

  if (insertErr || !created) {
    if (insertErr?.code === '23505') {
      throw new Error('That username is already taken. Try another one.');
    }
    throw new Error(insertErr?.message || 'Could not create player profile in Supabase.');
  }

  const mapped = mapProfileRow(created as ProfileRow);
  saveLocalProfile(mapped);
  return mapped;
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

  const user = getCurrentUser();
  const nextProfile: PlayerProfile = {
    ...current,
    username: valid.clean,
    usernameLower: valid.clean.toLowerCase(),
    avatarHero: safeHero(updates.avatarHero),
    title: updates.title.slice(0, 28),
    bannerColor: /^#[0-9a-fA-F]{6}$/.test(updates.bannerColor) ? updates.bannerColor : '#facc15',
  };

  if (!user || !current.isCloudSynced || user.isGuest) {
    saveLocalProfile(nextProfile);
    return { ok: true, profile: nextProfile };
  }

  const supabase = tryGetSupabase();
  if (!supabase) {
    saveLocalProfile(nextProfile);
    return { ok: true, profile: nextProfile };
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({
      username: valid.clean,
      username_lower: valid.clean.toLowerCase(),
      avatar_hero: nextProfile.avatarHero,
      title: nextProfile.title,
      banner_color: nextProfile.bannerColor,
      updated_at: new Date().toISOString(),
    })
    .eq('uid', user.uid)
    .select('*')
    .single();

  if (error || !data) {
    if (error?.code === '23505') {
      return { ok: false, error: `Username "${valid.clean}" is already taken.` };
    }
    return { ok: false, error: error?.message || 'Could not update profile.' };
  }

  const mapped = mapProfileRow(data as ProfileRow);
  saveLocalProfile(mapped);
  return { ok: true, profile: mapped };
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

  const user = getCurrentUser();
  const supabase = tryGetSupabase();
  if (!user || !profile.isCloudSynced || user.isGuest || !supabase) return localItem;

  const { error: profErr } = await supabase
    .from('profiles')
    .update({
      rp: Math.max(0, Math.min(999999, Math.round(profile.rp))),
      peak_rp: Math.max(0, Math.min(999999, Math.round(profile.peakRp))),
      tier: getRankFromRp(profile.rp).tier,
      wins: Math.max(0, Math.round(profile.wins)),
      matches: Math.max(0, Math.round(profile.matches)),
      kills: Math.max(0, Math.round(profile.kills)),
      deaths: Math.max(0, Math.round(profile.deaths)),
      damage_dealt: Math.max(0, Math.round(profile.damageDealt)),
      win_streak: Math.max(0, Math.round(profile.winStreak)),
      best_streak: Math.max(0, Math.round(profile.bestStreak)),
      favorite_hero: safeHero(profile.favoriteHero),
      updated_at: new Date().toISOString(),
    })
    .eq('uid', user.uid);

  if (profErr) {
    throw new Error(profErr.message || 'Could not update cloud rank.');
  }

  const { data: matchData, error: matchErr } = await supabase
    .from('match_records')
    .insert({
      uid: user.uid,
      mode: snap.mode,
      team_size: teamSize,
      map_theme: snap.mapTheme,
      hero_id: safeHero(snap.heroId),
      outcome: snap.phase === 'victory' ? 'victory' : 'defeat',
      kills: Math.max(0, Math.min(500, Math.round(snap.kills))),
      deaths: Math.max(0, Math.min(500, Math.round(snap.deaths))),
      damage_dealt: Math.max(0, Math.round(snap.damageDealt)),
      placement: Math.max(1, Math.min(12, Math.round(snap.placement))),
      rp_delta: Math.max(-200, Math.min(400, Math.round(rpDelta))),
      rp_after: Math.max(0, Math.min(999999, Math.round(profile.rp))),
      tier_after: getRankFromRp(profile.rp).tier,
      lobby_rank_label: lobbyRankLabel.slice(0, 28) || 'Bronze III',
    })
    .select('*')
    .single();

  if (matchErr) {
    throw new Error(matchErr.message || 'Could not save match record.');
  }

  return matchData ? mapMatchRow(matchData as MatchRow) : localItem;
}

export async function loadCloudMatches(uid: string): Promise<LocalMatchHistoryItem[]> {
  const supabase = tryGetSupabase();
  if (!supabase) return loadLocalMatches();
  const { data, error } = await supabase
    .from('match_records')
    .select('*')
    .eq('uid', uid)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) {
    throw new Error(error.message || 'Could not load match history.');
  }
  return Array.isArray(data) ? data.map((r) => mapMatchRow(r as MatchRow)) : [];
}

export async function loadCloudFriends(uid: string): Promise<FriendRecord[]> {
  const supabase = tryGetSupabase();
  if (!supabase) return loadLocalFriends();

  const { data: rows, error } = await supabase
    .from('friends')
    .select('friend_uid, status')
    .eq('owner_uid', uid)
    .order('updated_at', { ascending: false })
    .limit(40);

  if (error) {
    throw new Error(error.message || 'Could not load friends list.');
  }
  if (!rows || rows.length === 0) return [];

  const friendUids = rows.map((r) => r.friend_uid as string);
  const { data: profs, error: profErr } = await supabase
    .from('profiles')
    .select('uid, username, tag, avatar_hero, rp, tier')
    .in('uid', friendUids);

  if (profErr) {
    throw new Error(profErr.message || 'Could not load friend profiles.');
  }

  const byUid = new Map<
    string,
    { uid: string; username: string; tag: string; avatar_hero: string; rp: number; tier: string }
  >();
  for (const p of profs ?? []) {
    byUid.set(p.uid as string, p as {
      uid: string;
      username: string;
      tag: string;
      avatar_hero: string;
      rp: number;
      tier: string;
    });
  }

  return rows
    .map((r) => {
      const p = byUid.get(r.friend_uid as string);
      if (!p) return null;
      return {
        friendUid: p.uid,
        username: p.username,
        tag: p.tag,
        avatarHero: safeHero(p.avatar_hero),
        rp: Number(p.rp) || 0,
        tier: getRankFromRp(Number(p.rp) || 0).tier,
        status: r.status as FriendRecord['status'],
      } satisfies FriendRecord;
    })
    .filter((f): f is FriendRecord => f !== null);
}

export async function searchPlayerByUsername(raw: string): Promise<PlayerProfile | null> {
  const clean = raw.trim().split('#')[0].toLowerCase();
  if (clean.length < 3 || clean.length > 16 || !/^[a-z0-9_-]+$/.test(clean)) return null;
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('username_lower', clean)
    .maybeSingle();
  if (error) {
    throw new Error(error.message || 'Player search failed.');
  }
  return data ? mapProfileRow(data as ProfileRow) : null;
}

export async function sendFriendRequestCloud(
  _me: PlayerProfile,
  target: PlayerProfile
): Promise<FriendRecord> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('send_friend_request', {
    p_target_uid: target.uid,
  });
  if (error || !data) {
    throw new Error(error?.message || 'Could not send friend request.');
  }
  const d = data as Record<string, unknown>;
  return {
    friendUid: String(d.friendUid ?? target.uid),
    username: String(d.username ?? target.username),
    tag: String(d.tag ?? target.tag),
    avatarHero: safeHero(d.avatarHero ?? target.avatarHero),
    rp: Number(d.rp ?? target.rp) || 0,
    tier: getRankFromRp(Number(d.rp ?? target.rp) || 0).tier,
    status: (d.status as FriendRecord['status']) ?? 'pending_out',
  };
}

export async function acceptFriendRequestCloud(friendUid: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('accept_friend_request', {
    p_friend_uid: friendUid,
  });
  if (error) {
    throw new Error(error.message || 'Could not accept friend request.');
  }
}

export async function removeFriendCloud(friendUid: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('remove_friend', {
    p_friend_uid: friendUid,
  });
  if (error) {
    throw new Error(error.message || 'Could not remove friend.');
  }
}

export async function loadGlobalLeaderboard(meUid: string): Promise<LeaderboardEntry[]> {
  const supabase = tryGetSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('profiles')
    .select('uid, username, tag, avatar_hero, title, rp, tier, wins, matches, kills')
    .order('rp', { ascending: false })
    .order('wins', { ascending: false })
    .limit(50);

  if (error) {
    throw new Error(error.message || 'Could not load leaderboard.');
  }
  return (data ?? []).map((row) => ({
    uid: row.uid as string,
    username: row.username as string,
    tag: row.tag as string,
    avatarHero: safeHero(row.avatar_hero),
    title: (row.title as string) || 'Rookie Brawler',
    rp: Number(row.rp) || 0,
    tier: getRankFromRp(Number(row.rp) || 0).tier,
    wins: Number(row.wins) || 0,
    matches: Number(row.matches) || 0,
    kills: Number(row.kills) || 0,
    isMe: row.uid === meUid,
  }));
}
