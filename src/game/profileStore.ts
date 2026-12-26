import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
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
      tag: typeof parsed.tag === 'string' && /^\d{4}$/.test(parsed.tag) ? parsed.tag : generatePlayerTag(),
      avatarHero: parsed.avatarHero ?? 'ironman',
      title: typeof parsed.title === 'string' && parsed.title.length >= 2 ? parsed.title.slice(0, 28) : 'Rookie Brawler',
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

function fromFirestoreProfile(data: Record<string, unknown>, uid: string): PlayerProfile {
  const rp = Math.max(0, Math.floor(Number(data.rp) || 0));
  const peakRp = Math.max(rp, Math.floor(Number(data.peakRp) || rp));
  return {
    uid,
    username: String(data.username || 'AceBrawler'),
    usernameLower: String(data.usernameLower || 'acebrawler'),
    tag: String(data.tag || '1000'),
    avatarHero: (data.avatarHero as HeroId) || 'ironman',
    title: String(data.title || 'Rookie Brawler'),
    bannerColor: String(data.bannerColor || '#facc15'),
    rp,
    peakRp,
    tier: getRankFromRp(rp).tier,
    wins: Math.max(0, Math.floor(Number(data.wins) || 0)),
    matches: Math.max(0, Math.floor(Number(data.matches) || 0)),
    kills: Math.max(0, Math.floor(Number(data.kills) || 0)),
    deaths: Math.max(0, Math.floor(Number(data.deaths) || 0)),
    damageDealt: Math.max(0, Math.floor(Number(data.damageDealt) || 0)),
    winStreak: Math.max(0, Math.floor(Number(data.winStreak) || 0)),
    bestStreak: Math.max(0, Math.floor(Number(data.bestStreak) || 0)),
    favoriteHero: (data.favoriteHero as HeroId) || 'ironman',
    season: CURRENT_SEASON,
    isCloudSynced: true,
  };
}

function makeUniqueFallbackUsername(base: string, uid: string): string {
  const cleaned = base.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 11);
  const root = cleaned.length >= 3 ? cleaned : 'Hero';
  const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4) || '99';
  return `${root}_${suffix}`.slice(0, 16);
}

/**
 * Loads the signed-in user's Firestore profile, or creates one cleanly seeded from their guest save.
 */
export async function syncOrCreateCloudProfile(
  uid: string,
  displayNameHint: string | null,
  guestProfile: PlayerProfile
): Promise<PlayerProfile> {
  const profilePath = `profiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'profiles', uid));
    if (snap.exists()) {
      const loaded = fromFirestoreProfile(snap.data() as Record<string, unknown>, uid);
      saveLocalProfile(loaded);
      return loaded;
    }

    // Reserve a unique username handle (fallback if guest handle is already taken)
    let chosenName = guestProfile.username;
    if (!validateUsername(chosenName).ok) {
      chosenName = makeUniqueFallbackUsername(displayNameHint || 'Ace', uid);
    }
    const desiredLower = chosenName.toLowerCase();
    const resSnap = await getDoc(doc(db, 'usernames', desiredLower));
    if (resSnap.exists() && resSnap.data()?.uid !== uid) {
      chosenName = makeUniqueFallbackUsername(chosenName, uid);
    }
    const lower = chosenName.toLowerCase();

    const rp = Math.max(0, Math.floor(guestProfile.rp));
    const peakRp = Math.max(rp, Math.floor(guestProfile.peakRp));
    const tier = getRankFromRp(rp).tier;
    const tag = guestProfile.tag || generatePlayerTag();

    const batch = writeBatch(db);
    batch.set(doc(db, 'usernames', lower), {
      uid,
      username: chosenName,
      tag,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'profiles', uid), {
      uid,
      username: chosenName,
      usernameLower: lower,
      tag,
      avatarHero: guestProfile.avatarHero,
      title: guestProfile.title,
      bannerColor: guestProfile.bannerColor,
      rp,
      peakRp,
      tier,
      wins: Math.max(0, Math.floor(guestProfile.wins)),
      matches: Math.max(Math.floor(guestProfile.wins), Math.floor(guestProfile.matches)),
      kills: Math.max(0, Math.floor(guestProfile.kills)),
      deaths: Math.max(0, Math.floor(guestProfile.deaths)),
      damageDealt: Math.max(0, Math.floor(guestProfile.damageDealt)),
      winStreak: Math.max(0, Math.floor(guestProfile.winStreak)),
      bestStreak: Math.max(Math.floor(guestProfile.winStreak), Math.floor(guestProfile.bestStreak)),
      favoriteHero: guestProfile.favoriteHero,
      season: CURRENT_SEASON,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    const created: PlayerProfile = {
      ...guestProfile,
      uid,
      username: chosenName,
      usernameLower: lower,
      tag,
      rp,
      peakRp,
      tier,
      isCloudSynced: true,
    };
    saveLocalProfile(created);
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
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
  const newLower = valid.clean.toLowerCase();
  const nextProfile: PlayerProfile = {
    ...current,
    username: valid.clean,
    usernameLower: newLower,
    avatarHero: updates.avatarHero,
    title: updates.title.slice(0, 28),
    bannerColor: /^#[0-9a-fA-F]{6}$/.test(updates.bannerColor) ? updates.bannerColor : '#facc15',
  };

  if (!uid || !current.isCloudSynced) {
    saveLocalProfile(nextProfile);
    return { ok: true, profile: nextProfile };
  }

  try {
    const changingName = newLower !== current.usernameLower;
    if (changingName) {
      const existingHandle = await getDoc(doc(db, 'usernames', newLower));
      if (existingHandle.exists() && existingHandle.data()?.uid !== uid) {
        return { ok: false, error: `"${valid.clean}" is already taken. Try another username.` };
      }

      const batch = writeBatch(db);
      batch.set(doc(db, 'usernames', newLower), {
        uid,
        username: valid.clean,
        tag: current.tag,
        createdAt: serverTimestamp(),
      });
      batch.delete(doc(db, 'usernames', current.usernameLower));
      batch.update(doc(db, 'profiles', uid), {
        username: valid.clean,
        usernameLower: newLower,
        avatarHero: nextProfile.avatarHero,
        title: nextProfile.title,
        bannerColor: nextProfile.bannerColor,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await updateDoc(doc(db, 'profiles', uid), {
        username: valid.clean,
        usernameLower: newLower,
        avatarHero: nextProfile.avatarHero,
        title: nextProfile.title,
        bannerColor: nextProfile.bannerColor,
        updatedAt: serverTimestamp(),
      });
    }
    saveLocalProfile(nextProfile);
    return { ok: true, profile: nextProfile };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${uid}`);
  }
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
  if (!uid || !profile.isCloudSynced) return localItem;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'profiles', uid), {
      rp: profile.rp,
      peakRp: profile.peakRp,
      tier: profile.tier,
      wins: profile.wins,
      matches: profile.matches,
      kills: profile.kills,
      deaths: profile.deaths,
      damageDealt: profile.damageDealt,
      winStreak: profile.winStreak,
      bestStreak: profile.bestStreak,
      favoriteHero: profile.favoriteHero,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'profiles', uid, 'matches', localItem.id), {
      ownerUid: uid,
      mode: snap.mode,
      teamSize,
      mapTheme: snap.mapTheme,
      heroId: snap.heroId,
      outcome: snap.phase,
      kills: Math.max(0, Math.min(200, Math.round(snap.kills))),
      deaths: Math.max(0, Math.min(200, Math.round(snap.deaths))),
      damageDealt: Math.max(0, Math.min(500000, Math.round(snap.damageDealt))),
      placement: Math.max(1, Math.min(12, Math.round(snap.placement))),
      rpDelta: Math.max(-200, Math.min(400, Math.round(rpDelta))),
      rpAfter: Math.max(0, Math.min(999999, Math.round(profile.rp))),
      tierAfter: profile.tier,
      lobbyRankLabel: lobbyRankLabel.slice(0, 24),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `profiles/${uid}`);
  }
  return localItem;
}

export async function loadCloudMatches(uid: string): Promise<LocalMatchHistoryItem[]> {
  const path = `profiles/${uid}/matches`;
  try {
    const q = query(
      collection(db, 'profiles', uid, 'matches'),
      where('ownerUid', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        const ts = data.createdAt as Timestamp | undefined;
        return {
          id: d.id,
          mode: data.mode as LocalMatchHistoryItem['mode'],
          teamSize: data.teamSize as TeamSize,
          mapTheme: data.mapTheme as LocalMatchHistoryItem['mapTheme'],
          heroId: data.heroId as HeroId,
          outcome: data.outcome as 'victory' | 'defeat',
          kills: Number(data.kills) || 0,
          deaths: Number(data.deaths) || 0,
          damageDealt: Number(data.damageDealt) || 0,
          placement: Number(data.placement) || 1,
          rpDelta: Number(data.rpDelta) || 0,
          rpAfter: Number(data.rpAfter) || 0,
          tierAfter: (data.tierAfter as RankTierId) || 'bronze',
          lobbyRankLabel: String(data.lobbyRankLabel || 'Bronze III'),
          createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, 20);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadCloudFriends(uid: string): Promise<FriendRecord[]> {
  const path = `profiles/${uid}/friends`;
  try {
    const q = query(
      collection(db, 'profiles', uid, 'friends'),
      where('ownerUid', '==', uid),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        friendUid: String(data.friendUid || d.id),
        username: String(data.username || 'Player'),
        tag: String(data.tag || '0000'),
        avatarHero: (data.avatarHero as HeroId) || 'ironman',
        rp: Math.max(0, Math.floor(Number(data.rp) || 0)),
        tier: (data.tier as RankTierId) || 'bronze',
        status: (data.status as FriendRecord['status']) || 'accepted',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function searchPlayerByUsername(raw: string): Promise<PlayerProfile | null> {
  const clean = raw.trim().split('#')[0].toLowerCase();
  if (clean.length < 3 || clean.length > 16 || !/^[a-z0-9_-]+$/.test(clean)) return null;
  try {
    const res = await getDoc(doc(db, 'usernames', clean));
    if (!res.exists()) return null;
    const targetUid = String(res.data()?.uid || '');
    if (!targetUid) return null;
    const pSnap = await getDoc(doc(db, 'profiles', targetUid));
    if (!pSnap.exists()) return null;
    return fromFirestoreProfile(pSnap.data() as Record<string, unknown>, targetUid);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `usernames/${clean}`);
  }
}

export async function sendFriendRequestCloud(
  me: PlayerProfile,
  target: PlayerProfile
): Promise<FriendRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in with Google to add online friends.');
  const path = `profiles/${uid}/friends/${target.uid}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'profiles', uid, 'friends', target.uid), {
      ownerUid: uid,
      friendUid: target.uid,
      username: target.username,
      tag: target.tag,
      avatarHero: target.avatarHero,
      rp: target.rp,
      tier: target.tier,
      status: 'pending_out',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'profiles', target.uid, 'friends', uid), {
      ownerUid: target.uid,
      friendUid: uid,
      username: me.username,
      tag: me.tag,
      avatarHero: me.avatarHero,
      rp: me.rp,
      tier: me.tier,
      status: 'pending_in',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      friendUid: target.uid,
      username: target.username,
      tag: target.tag,
      avatarHero: target.avatarHero,
      rp: target.rp,
      tier: target.tier,
      status: 'pending_out',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function acceptFriendRequestCloud(friendUid: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `profiles/${uid}/friends/${friendUid}`;
  try {
    await updateDoc(doc(db, 'profiles', uid, 'friends', friendUid), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeFriendCloud(friendUid: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `profiles/${uid}/friends/${friendUid}`;
  try {
    await deleteDoc(doc(db, 'profiles', uid, 'friends', friendUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadGlobalLeaderboard(meUid: string): Promise<LeaderboardEntry[]> {
  try {
    const q = query(
      collection(db, 'profiles'),
      where('season', '==', CURRENT_SEASON),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          uid: d.id,
          username: String(data.username || 'Player'),
          tag: String(data.tag || '0000'),
          avatarHero: (data.avatarHero as HeroId) || 'ironman',
          title: String(data.title || 'Rookie Brawler'),
          rp: Math.max(0, Math.floor(Number(data.rp) || 0)),
          tier: getRankFromRp(Number(data.rp) || 0).tier,
          wins: Math.max(0, Math.floor(Number(data.wins) || 0)),
          matches: Math.max(0, Math.floor(Number(data.matches) || 0)),
          kills: Math.max(0, Math.floor(Number(data.kills) || 0)),
          isMe: d.id === meUid,
        };
      })
      .sort((a, b) => b.rp - a.rp || b.wins - a.wins)
      .slice(0, 25);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'profiles');
  }
}
