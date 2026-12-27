import 'dotenv/config';
import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, asc, desc, eq, gt, ne, or } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  accounts,
  authSessions,
  friends,
  matchRecords,
  onlineRooms,
  profiles,
  roomPlayers,
  rtcSignals,
} from './src/db/schema.ts';
import {
  clearSessionCookie,
  extractRawToken,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  requireAuth,
  requireVerifiedAuth,
  SESSION_TTL_MS,
  setSessionCookie,
  verifyPassword,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  CURRENT_SEASON,
  getRankFromRp,
  validateUsername,
  type RankTierId,
} from './src/game/ranks.ts';
import { getHero } from './src/game/heroes.ts';
import { generateRoomCode, getTargetPlayerCount, normalizeRoomCode } from './src/game/multiplayer.ts';
import type { AnimPose, GameModeId, HeroId, MapThemeId, TeamId, TeamSize } from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_HEROES = new Set<string>([
  'ironman',
  'superman',
  'drdoom',
  'thor',
  'batman',
  'spiderman',
  'goku',
  'vegeta',
  'naruto',
]);
const VALID_MODES = new Set<string>(['tdm', 'ffa', 'core', 'boss']);
const VALID_TEAM_SIZES = new Set<string>(['solo', 'duo', 'squad']);
const VALID_MAPS = new Set<string>(['stark_tower', 'hyperbolic_wasteland', 'hidden_leaf']);
const VALID_POSES = new Set<string>(['idle', 'run', 'jump', 'fly', 'dash', 'shoot', 'ult', 'hurt']);
const VALID_OUTCOMES = new Set<string>(['victory', 'defeat']);
const VALID_ROOM_STATUSES = new Set<string>(['waiting', 'playing', 'finished']);
const VALID_SIGNAL_KINDS = new Set<string>(['offer', 'answer', 'ice']);

function clampNum(v: unknown, min: number, max: number, fallback = 0): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return n < min ? min : n > max ? max : n;
}

function clampInt(v: unknown, min: number, max: number, fallback = 0): number {
  return Math.round(clampNum(v, min, max, fallback));
}

function sanitizeHero(raw: unknown): HeroId {
  return typeof raw === 'string' && VALID_HEROES.has(raw) ? (raw as HeroId) : 'ironman';
}

function sanitizeMode(raw: unknown): GameModeId {
  return typeof raw === 'string' && VALID_MODES.has(raw) ? (raw as GameModeId) : 'tdm';
}

function sanitizeTeamSize(raw: unknown): TeamSize {
  return typeof raw === 'string' && VALID_TEAM_SIZES.has(raw) ? (raw as TeamSize) : 'solo';
}

function sanitizeMap(raw: unknown): MapThemeId {
  return typeof raw === 'string' && VALID_MAPS.has(raw) ? (raw as MapThemeId) : 'stark_tower';
}

function sanitizePose(raw: unknown): AnimPose {
  return typeof raw === 'string' && VALID_POSES.has(raw) ? (raw as AnimPose) : 'idle';
}

function sanitizeTag(raw: unknown): string {
  const cleaned = String(raw ?? '').replace(/[^0-9]/g, '').slice(0, 4);
  return cleaned.length === 4 ? cleaned : String(Math.floor(1000 + Math.random() * 9000));
}

function sanitizeBannerColor(raw: unknown): string {
  return typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#facc15';
}

function sanitizeRoomUsername(raw: unknown): string {
  const cleaned = String(raw ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16);
  if (cleaned.length >= 3) return cleaned;
  return `Hero${Math.floor(100 + Math.random() * 899)}`;
}

function makeUniqueFallbackUsername(base: string, uid: string): string {
  const cleaned = base.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 11);
  const root = cleaned.length >= 3 ? cleaned : 'Hero';
  const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4) || '99';
  return `${root}_${suffix}`.slice(0, 16);
}

function serializeProfile(row: typeof profiles.$inferSelect) {
  const rp = Math.max(0, row.rp);
  return {
    uid: row.uid,
    username: row.username,
    usernameLower: row.usernameLower,
    tag: row.tag,
    avatarHero: sanitizeHero(row.avatarHero),
    title: row.title,
    bannerColor: row.bannerColor,
    rp,
    peakRp: Math.max(rp, row.peakRp),
    tier: getRankFromRp(rp).tier as RankTierId,
    wins: row.wins,
    matches: row.matches,
    kills: row.kills,
    deaths: row.deaths,
    damageDealt: row.damageDealt,
    winStreak: row.winStreak,
    bestStreak: row.bestStreak,
    favoriteHero: sanitizeHero(row.favoriteHero),
    season: row.season,
    isCloudSynced: true,
  };
}

function serializeRoom(row: typeof onlineRooms.$inferSelect) {
  return {
    roomCode: row.roomCode,
    hostUid: row.hostUid,
    mode: sanitizeMode(row.mode),
    teamSize: sanitizeTeamSize(row.teamSize),
    mapTheme: sanitizeMap(row.mapTheme),
    status: (VALID_ROOM_STATUSES.has(row.status) ? row.status : 'waiting') as
      | 'waiting'
      | 'playing'
      | 'finished',
    seed: row.seed,
    maxPlayers: row.maxPlayers,
    playerCount: row.playerCount,
  };
}

function serializeRoomPlayer(row: typeof roomPlayers.$inferSelect) {
  return {
    uid: row.uid,
    username: row.username,
    tag: row.tag,
    heroId: sanitizeHero(row.heroId),
    team: (row.team === 0 || row.team === 1 || row.team === 2 ? row.team : 1) as TeamId,
    rp: row.rp,
    ready: row.ready,
    isHost: row.isHost,
    x: row.x,
    y: row.y,
    vx: row.vx,
    vy: row.vy,
    aimAngle: row.aimAngle,
    facing: (row.facing === -1 ? -1 : 1) as 1 | -1,
    hp: row.hp,
    maxHp: row.maxHp,
    shieldHp: row.shieldHp,
    alive: row.alive,
    pose: sanitizePose(row.pose),
    kills: row.kills,
    deaths: row.deaths,
    primaryHeld: row.primaryHeld,
    sigSeq: row.sigSeq,
    ultSeq: row.ultSeq,
    dashSeq: row.dashSeq,
  };
}

function isPgUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: string; cause?: { code?: string } }).code ??
    (err as { cause?: { code?: string } }).cause?.code;
  return code === '23505';
}

function handleDbError(res: Response, label: string, err: unknown, status = 500): void {
  console.error(`${label}:`, err);
  res.status(status).json({ error: 'Database request failed. Please try again shortly.' });
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '128kb' }));

// Simple in-memory rate limiter for auth endpoints
const authRateMap = new Map<string, { count: number; resetAt: number }>();
function checkAuthRateLimit(req: Request, maxPerWindow = 25, windowMs = 60_000): boolean {
  const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
  const now = Date.now();
  const entry = authRateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    if (authRateMap.size > 5000) {
      for (const [k, v] of authRateMap) {
        if (now > v.resetAt) authRateMap.delete(k);
      }
    }
    authRateMap.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxPerWindow) return false;
  entry.count += 1;
  return true;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function createSessionForUid(uid: string): Promise<string> {
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(authSessions).values({ tokenHash, uid, expiresAt });
  return rawToken;
}

// =========================================================================
// Self-Contained PostgreSQL Accounts & Sessions (Zero Firebase!)
// =========================================================================

app.get('/api/auth/me', async (req: AuthRequest, res: Response) => {
  try {
    const extracted = extractRawToken(req);
    if (!extracted) {
      res.json({ user: null, profile: null });
      return;
    }
    const tokenHash = hashSessionToken(extracted.token);
    const rows = await db
      .select({
        uid: accounts.uid,
        emailLower: accounts.emailLower,
        loginNameLower: accounts.loginNameLower,
        isGuest: accounts.isGuest,
      })
      .from(authSessions)
      .innerJoin(accounts, eq(authSessions.uid, accounts.uid))
      .where(and(eq(authSessions.tokenHash, tokenHash), gt(authSessions.expiresAt, new Date())))
      .limit(1);

    const row = rows[0];
    if (!row) {
      clearSessionCookie(req, res);
      res.json({ user: null, profile: null });
      return;
    }

    const user = {
      uid: row.uid,
      email: row.emailLower ?? null,
      usernameLower: row.loginNameLower ?? null,
      isGuest: row.isGuest,
    };

    if (row.isGuest) {
      res.json({ user, profile: null });
      return;
    }

    const [profileRow] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.uid, row.uid))
      .limit(1);

    res.json({
      user,
      profile: profileRow ? serializeProfile(profileRow) : null,
    });
  } catch (err) {
    handleDbError(res, 'Auth session lookup failed', err);
  }
});

app.post('/api/auth/guest', async (req: Request, res: Response) => {
  if (!checkAuthRateLimit(req, 30, 60_000)) {
    res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    return;
  }
  try {
    const uid = `gst_${crypto.randomBytes(10).toString('hex')}`;
    await db.insert(accounts).values({
      uid,
      loginNameLower: null,
      emailLower: null,
      passwordHash: null,
      isGuest: true,
    });
    const rawToken = await createSessionForUid(uid);
    setSessionCookie(req, res, rawToken);
    res.status(201).json({
      token: rawToken,
      user: {
        uid,
        email: null,
        usernameLower: null,
        isGuest: true,
      },
    });
  } catch (err) {
    handleDbError(res, 'Guest sign-in failed', err);
  }
});

app.post('/api/auth/register', async (req: Request, res: Response) => {
  if (!checkAuthRateLimit(req, 15, 60_000)) {
    res.status(429).json({ error: 'Too many account attempts. Please wait a minute.' });
    return;
  }
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawUsername = typeof body.username === 'string' ? body.username : '';
    const rawPassword = typeof body.password === 'string' ? body.password : '';
    const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

    const validName = validateUsername(rawUsername);
    if (!validName.ok) {
      res.status(400).json({ error: validName.error || 'Enter a valid username (3–16 chars).' });
      return;
    }
    if (rawPassword.length < 6 || rawPassword.length > 128) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (rawEmail && (rawEmail.length > 160 || !EMAIL_RE.test(rawEmail))) {
      res.status(400).json({ error: 'Please enter a valid email address (or leave it blank).' });
      return;
    }

    const lowerName = validName.clean.toLowerCase();
    const existingName = await db
      .select({ uid: profiles.uid })
      .from(profiles)
      .where(eq(profiles.usernameLower, lowerName))
      .limit(1);
    if (existingName[0]) {
      res.status(409).json({ error: `"${validName.clean}" is already taken. Try another username.` });
      return;
    }

    if (rawEmail) {
      const existingEmail = await db
        .select({ uid: accounts.uid })
        .from(accounts)
        .where(eq(accounts.emailLower, rawEmail))
        .limit(1);
      if (existingEmail[0]) {
        res.status(409).json({ error: 'An account with that email already exists. Try logging in.' });
        return;
      }
    }

    const passwordHash = await hashPassword(rawPassword);
    const uid = `acc_${crypto.randomBytes(10).toString('hex')}`;
    const seed = (body.guestProfile ?? {}) as Record<string, unknown>;
    const rp = clampInt(seed.rp, 0, 999999, 0);
    const peakRp = Math.max(rp, clampInt(seed.peakRp, 0, 999999, rp));
    const wins = clampInt(seed.wins, 0, 100000, 0);
    const matches = Math.max(wins, clampInt(seed.matches, 0, 200000, wins));
    const winStreak = clampInt(seed.winStreak, 0, 10000, 0);
    const bestStreak = Math.max(winStreak, clampInt(seed.bestStreak, 0, 10000, winStreak));
    const hero = sanitizeHero(seed.avatarHero);

    const createdProfile = await db.transaction(async (tx) => {
      await tx.insert(accounts).values({
        uid,
        loginNameLower: lowerName,
        emailLower: rawEmail || null,
        passwordHash,
        isGuest: false,
      });
      const [profileRow] = await tx
        .insert(profiles)
        .values({
          uid,
          username: validName.clean,
          usernameLower: lowerName,
          tag: sanitizeTag(seed.tag),
          avatarHero: hero,
          title:
            typeof seed.title === 'string' && seed.title.trim().length >= 2
              ? seed.title.trim().slice(0, 28)
              : 'Rookie Brawler',
          bannerColor: sanitizeBannerColor(seed.bannerColor),
          rp,
          peakRp,
          tier: getRankFromRp(rp).tier,
          wins,
          matches,
          kills: clampInt(seed.kills, 0, 1000000, 0),
          deaths: clampInt(seed.deaths, 0, 1000000, 0),
          damageDealt: clampInt(seed.damageDealt, 0, 500000000, 0),
          winStreak,
          bestStreak,
          favoriteHero: sanitizeHero(seed.favoriteHero ?? hero),
          season: CURRENT_SEASON,
        })
        .returning();
      return profileRow;
    });

    const rawToken = await createSessionForUid(uid);
    setSessionCookie(req, res, rawToken);
    res.status(201).json({
      token: rawToken,
      user: {
        uid,
        email: rawEmail || null,
        usernameLower: lowerName,
        isGuest: false,
      },
      profile: serializeProfile(createdProfile),
    });
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      res.status(409).json({ error: 'That username or email is already registered.' });
      return;
    }
    handleDbError(res, 'Account registration failed', err);
  }
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  if (!checkAuthRateLimit(req, 15, 60_000)) {
    res.status(429).json({ error: 'Too many login attempts. Please wait a minute.' });
    return;
  }
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const identifier = typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
    const rawPassword = typeof body.password === 'string' ? body.password : '';

    if (!identifier || !rawPassword) {
      res.status(400).json({ error: 'Enter your username (or email) and password.' });
      return;
    }

    const found = await db
      .select()
      .from(accounts)
      .where(
        and(
          eq(accounts.isGuest, false),
          identifier.includes('@')
            ? eq(accounts.emailLower, identifier)
            : eq(accounts.loginNameLower, identifier)
        )
      )
      .limit(1);

    const acc = found[0];
    if (!acc || !acc.passwordHash) {
      res.status(401).json({ error: 'Incorrect username/email or password.' });
      return;
    }

    const ok = await verifyPassword(rawPassword, acc.passwordHash);
    if (!ok) {
      res.status(401).json({ error: 'Incorrect username/email or password.' });
      return;
    }

    const [profileRow] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.uid, acc.uid))
      .limit(1);
    if (!profileRow) {
      res.status(500).json({ error: 'Account profile missing. Please contact support.' });
      return;
    }

    const rawToken = await createSessionForUid(acc.uid);
    setSessionCookie(req, res, rawToken);
    res.json({
      token: rawToken,
      user: {
        uid: acc.uid,
        email: acc.emailLower ?? null,
        usernameLower: acc.loginNameLower ?? null,
        isGuest: false,
      },
      profile: serializeProfile(profileRow),
    });
  } catch (err) {
    handleDbError(res, 'Account login failed', err);
  }
});

app.post('/api/auth/logout', async (req: Request, res: Response) => {
  try {
    const extracted = extractRawToken(req);
    if (extracted) {
      const tokenHash = hashSessionToken(extracted.token);
      await db.delete(authSessions).where(eq(authSessions.tokenHash, tokenHash));
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  } catch (err) {
    clearSessionCookie(req, res);
    handleDbError(res, 'Logout failed', err);
  }
});

// =========================================================================
// Profiles, Identity, Search & Leaderboard (Registered Accounts)
// =========================================================================

app.post('/api/profile/sync', requireVerifiedAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const existing = await db.select().from(profiles).where(eq(profiles.uid, uid)).limit(1);
    if (existing[0]) {
      res.json({ profile: serializeProfile(existing[0]) });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const displayNameHint = typeof body.displayNameHint === 'string' ? body.displayNameHint : null;
    const seed = (body.guestProfile ?? {}) as Record<string, unknown>;

    const candidateCheck = validateUsername(typeof seed.username === 'string' ? seed.username : '');
    let chosenName = candidateCheck.ok
      ? candidateCheck.clean
      : makeUniqueFallbackUsername(displayNameHint || 'Ace', uid);

    const taken = await db
      .select({ uid: profiles.uid })
      .from(profiles)
      .where(eq(profiles.usernameLower, chosenName.toLowerCase()))
      .limit(1);
    if (taken[0] && taken[0].uid !== uid) {
      chosenName = makeUniqueFallbackUsername(chosenName, uid);
    }

    const rp = clampInt(seed.rp, 0, 999999, 0);
    const peakRp = Math.max(rp, clampInt(seed.peakRp, 0, 999999, rp));
    const wins = clampInt(seed.wins, 0, 100000, 0);
    const matches = Math.max(wins, clampInt(seed.matches, 0, 200000, wins));
    const winStreak = clampInt(seed.winStreak, 0, 10000, 0);
    const bestStreak = Math.max(winStreak, clampInt(seed.bestStreak, 0, 10000, winStreak));
    const hero = sanitizeHero(seed.avatarHero);

    const insertPayload = {
      uid,
      username: chosenName,
      usernameLower: chosenName.toLowerCase(),
      tag: sanitizeTag(seed.tag),
      avatarHero: hero,
      title: typeof seed.title === 'string' && seed.title.trim().length >= 2
        ? seed.title.trim().slice(0, 28)
        : 'Rookie Brawler',
      bannerColor: sanitizeBannerColor(seed.bannerColor),
      rp,
      peakRp,
      tier: getRankFromRp(rp).tier,
      wins,
      matches,
      kills: clampInt(seed.kills, 0, 1000000, 0),
      deaths: clampInt(seed.deaths, 0, 1000000, 0),
      damageDealt: clampInt(seed.damageDealt, 0, 500000000, 0),
      winStreak,
      bestStreak,
      favoriteHero: sanitizeHero(seed.favoriteHero ?? hero),
      season: CURRENT_SEASON,
    };

    try {
      const inserted = await db
        .insert(profiles)
        .values(insertPayload)
        .onConflictDoNothing({ target: profiles.uid })
        .returning();

      if (inserted[0]) {
        res.json({ profile: serializeProfile(inserted[0]) });
        return;
      }
    } catch (insertErr) {
      if (!isPgUniqueViolation(insertErr)) throw insertErr;
      // Handle rare concurrent username collision gracefully
      const uniqueFallback = makeUniqueFallbackUsername(
        'Ace',
        `${uid.slice(0, 2)}${Math.floor(10 + Math.random() * 89)}`
      );
      const retried = await db
        .insert(profiles)
        .values({
          ...insertPayload,
          username: uniqueFallback,
          usernameLower: uniqueFallback.toLowerCase(),
        })
        .onConflictDoNothing({ target: profiles.uid })
        .returning();
      if (retried[0]) {
        res.json({ profile: serializeProfile(retried[0]) });
        return;
      }
    }

    const fetched = await db.select().from(profiles).where(eq(profiles.uid, uid)).limit(1);
    if (!fetched[0]) {
      res.status(500).json({ error: 'Could not initialize player profile.' });
      return;
    }
    res.json({ profile: serializeProfile(fetched[0]) });
  } catch (err) {
    handleDbError(res, 'Profile sync failed', err);
  }
});

app.patch('/api/profile/identity', requireVerifiedAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const valid = validateUsername(typeof body.username === 'string' ? body.username : '');
    if (!valid.ok) {
      res.status(400).json({ error: valid.error || 'Invalid username.' });
      return;
    }

    const newLower = valid.clean.toLowerCase();
    const conflict = await db
      .select({ uid: profiles.uid })
      .from(profiles)
      .where(and(eq(profiles.usernameLower, newLower), ne(profiles.uid, uid)))
      .limit(1);
    if (conflict[0]) {
      res.status(409).json({ error: `"${valid.clean}" is already taken. Try another username.` });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(profiles)
        .set({
          username: valid.clean,
          usernameLower: newLower,
          avatarHero: sanitizeHero(body.avatarHero),
          title: typeof body.title === 'string' && body.title.trim().length >= 2
            ? body.title.trim().slice(0, 28)
            : 'Rookie Brawler',
          bannerColor: sanitizeBannerColor(body.bannerColor),
          updatedAt: new Date(),
        })
        .where(eq(profiles.uid, uid))
        .returning();

      if (row) {
        await tx
          .update(accounts)
          .set({ loginNameLower: newLower, updatedAt: new Date() })
          .where(eq(accounts.uid, uid));
      }
      return row;
    });

    if (!updated) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    res.json({ profile: serializeProfile(updated) });
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      res.status(409).json({ error: 'That username is already taken. Try another one.' });
      return;
    }
    handleDbError(res, 'Profile identity update failed', err);
  }
});

app.get('/api/leaderboard', requireVerifiedAuth, async (req: AuthRequest, res: Response) => {
  try {
    const meUid = req.user!.uid;
    const rows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.season, CURRENT_SEASON))
      .orderBy(desc(profiles.rp), desc(profiles.wins))
      .limit(25);

    res.json({
      entries: rows.map((row) => ({
        uid: row.uid,
        username: row.username,
        tag: row.tag,
        avatarHero: sanitizeHero(row.avatarHero),
        title: row.title,
        rp: Math.max(0, row.rp),
        tier: getRankFromRp(row.rp).tier as RankTierId,
        wins: row.wins,
        matches: row.matches,
        kills: row.kills,
        isMe: row.uid === meUid,
      })),
    });
  } catch (err) {
    handleDbError(res, 'Leaderboard query failed', err);
  }
});

app.get('/api/players/search', requireVerifiedAuth, async (req: AuthRequest, res: Response) => {
  try {
    const raw = String(req.query.username ?? '');
    const clean = raw.trim().split('#')[0].toLowerCase();
    if (clean.length < 3 || clean.length > 16 || !/^[a-z0-9_-]+$/.test(clean)) {
      res.json({ player: null });
      return;
    }
    const found = await db
      .select()
      .from(profiles)
      .where(eq(profiles.usernameLower, clean))
      .limit(1);
    res.json({ player: found[0] ? serializeProfile(found[0]) : null });
  } catch (err) {
    handleDbError(res, 'Player search failed', err);
  }
});

// =========================================================================
// Match History & Stats Persistence (Registered Accounts)
// =========================================================================

app.get('/api/matches', requireVerifiedAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const rows = await db
      .select()
      .from(matchRecords)
      .where(eq(matchRecords.ownerUid, uid))
      .orderBy(desc(matchRecords.createdAt))
      .limit(20);

    res.json({
      matches: rows.map((r) => ({
        id: String(r.id),
        mode: sanitizeMode(r.mode),
        teamSize: sanitizeTeamSize(r.teamSize),
        mapTheme: sanitizeMap(r.mapTheme),
        heroId: sanitizeHero(r.heroId),
        outcome: (VALID_OUTCOMES.has(r.outcome) ? r.outcome : 'defeat') as 'victory' | 'defeat',
        kills: r.kills,
        deaths: r.deaths,
        damageDealt: r.damageDealt,
        placement: r.placement,
        rpDelta: r.rpDelta,
        rpAfter: r.rpAfter,
        tierAfter: getRankFromRp(r.rpAfter).tier as RankTierId,
        lobbyRankLabel: r.lobbyRankLabel,
        createdAtMs: r.createdAt.getTime(),
      })),
    });
  } catch (err) {
    handleDbError(res, 'Load matches failed', err);
  }
});

app.post('/api/matches', requireVerifiedAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const profilePatch = (body.profile ?? {}) as Record<string, unknown>;
    const match = (body.match ?? {}) as Record<string, unknown>;

    const rp = clampInt(profilePatch.rp, 0, 999999, 0);
    const peakRp = Math.max(rp, clampInt(profilePatch.peakRp, 0, 999999, rp));
    const wins = clampInt(profilePatch.wins, 0, 100000, 0);
    const matches = Math.max(wins, clampInt(profilePatch.matches, 0, 200000, wins));
    const winStreak = clampInt(profilePatch.winStreak, 0, 10000, 0);
    const bestStreak = Math.max(winStreak, clampInt(profilePatch.bestStreak, 0, 10000, winStreak));
    const tierAfter = getRankFromRp(rp).tier;

    const inserted = await db.transaction(async (tx) => {
      await tx
        .update(profiles)
        .set({
          rp,
          peakRp,
          tier: tierAfter,
          wins,
          matches,
          kills: clampInt(profilePatch.kills, 0, 1000000, 0),
          deaths: clampInt(profilePatch.deaths, 0, 1000000, 0),
          damageDealt: clampInt(profilePatch.damageDealt, 0, 500000000, 0),
          winStreak,
          bestStreak,
          favoriteHero: sanitizeHero(profilePatch.favoriteHero),
          updatedAt: new Date(),
        })
        .where(eq(profiles.uid, uid));

      const [record] = await tx
        .insert(matchRecords)
        .values({
          ownerUid: uid,
          mode: sanitizeMode(match.mode),
          teamSize: sanitizeTeamSize(match.teamSize),
          mapTheme: sanitizeMap(match.mapTheme),
          heroId: sanitizeHero(match.heroId),
          outcome: VALID_OUTCOMES.has(String(match.outcome)) ? String(match.outcome) : 'defeat',
          kills: clampInt(match.kills, 0, 200, 0),
          deaths: clampInt(match.deaths, 0, 200, 0),
          damageDealt: clampInt(match.damageDealt, 0, 500000, 0),
          placement: clampInt(match.placement, 1, 12, 1),
          rpDelta: clampInt(match.rpDelta, -200, 400, 0),
          rpAfter: rp,
          tierAfter,
          lobbyRankLabel:
            typeof match.lobbyRankLabel === 'string' && match.lobbyRankLabel.trim()
              ? match.lobbyRankLabel.trim().slice(0, 24)
              : 'Bronze III',
        })
        .returning();

      return record;
    });

    res.status(201).json({
      match: {
        id: String(inserted.id),
        mode: sanitizeMode(inserted.mode),
        teamSize: sanitizeTeamSize(inserted.teamSize),
        mapTheme: sanitizeMap(inserted.mapTheme),
        heroId: sanitizeHero(inserted.heroId),
        outcome: (VALID_OUTCOMES.has(inserted.outcome) ? inserted.outcome : 'defeat') as
          | 'victory'
          | 'defeat',
        kills: inserted.kills,
        deaths: inserted.deaths,
        damageDealt: inserted.damageDealt,
        placement: inserted.placement,
        rpDelta: inserted.rpDelta,
        rpAfter: inserted.rpAfter,
        tierAfter: getRankFromRp(inserted.rpAfter).tier as RankTierId,
        lobbyRankLabel: inserted.lobbyRankLabel,
        createdAtMs: inserted.createdAt.getTime(),
      },
    });
  } catch (err) {
    handleDbError(res, 'Persist match failed', err);
  }
});

// =========================================================================
// Friends System (Registered Accounts)
// =========================================================================

app.get('/api/friends', requireVerifiedAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const rows = await db
      .select({
        friendUid: profiles.uid,
        username: profiles.username,
        tag: profiles.tag,
        avatarHero: profiles.avatarHero,
        rp: profiles.rp,
        status: friends.status,
      })
      .from(friends)
      .innerJoin(profiles, eq(friends.friendUid, profiles.uid))
      .where(eq(friends.ownerUid, uid))
      .orderBy(desc(friends.updatedAt))
      .limit(40);

    res.json({
      friends: rows.map((r) => ({
        friendUid: r.friendUid,
        username: r.username,
        tag: r.tag,
        avatarHero: sanitizeHero(r.avatarHero),
        rp: Math.max(0, r.rp),
        tier: getRankFromRp(r.rp).tier as RankTierId,
        status: (r.status === 'accepted' || r.status === 'pending_in' || r.status === 'pending_out'
          ? r.status
          : 'accepted') as 'accepted' | 'pending_out' | 'pending_in',
      })),
    });
  } catch (err) {
    handleDbError(res, 'Load friends failed', err);
  }
});

app.post('/api/friends/request', requireVerifiedAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim() : '';
    if (!targetUid || targetUid === uid) {
      res.status(400).json({ error: 'Invalid friend request target.' });
      return;
    }

    const [target] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.uid, targetUid))
      .limit(1);
    if (!target) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }

    await db.transaction(async (tx) => {
      await tx
        .insert(friends)
        .values({ ownerUid: uid, friendUid: targetUid, status: 'pending_out' })
        .onConflictDoUpdate({
          target: [friends.ownerUid, friends.friendUid],
          set: { status: 'pending_out', updatedAt: new Date() },
        });
      await tx
        .insert(friends)
        .values({ ownerUid: targetUid, friendUid: uid, status: 'pending_in' })
        .onConflictDoUpdate({
          target: [friends.ownerUid, friends.friendUid],
          set: { status: 'pending_in', updatedAt: new Date() },
        });
    });

    res.status(201).json({
      friend: {
        friendUid: target.uid,
        username: target.username,
        tag: target.tag,
        avatarHero: sanitizeHero(target.avatarHero),
        rp: Math.max(0, target.rp),
        tier: getRankFromRp(target.rp).tier as RankTierId,
        status: 'pending_out' as const,
      },
    });
  } catch (err) {
    handleDbError(res, 'Friend request failed', err);
  }
});

app.post(
  '/api/friends/:friendUid/accept',
  requireVerifiedAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const uid = req.user!.uid;
      const friendUid = String(req.params.friendUid ?? '').trim();
      if (!friendUid || friendUid === uid) {
        res.status(400).json({ error: 'Invalid friend ID.' });
        return;
      }

      const [pending] = await db
        .select()
        .from(friends)
        .where(
          and(
            eq(friends.ownerUid, uid),
            eq(friends.friendUid, friendUid),
            eq(friends.status, 'pending_in')
          )
        )
        .limit(1);

      if (!pending) {
        res.status(404).json({ error: 'No pending request found from this player.' });
        return;
      }

      await db.transaction(async (tx) => {
        await tx
          .update(friends)
          .set({ status: 'accepted', updatedAt: new Date() })
          .where(and(eq(friends.ownerUid, uid), eq(friends.friendUid, friendUid)));
        await tx
          .update(friends)
          .set({ status: 'accepted', updatedAt: new Date() })
          .where(and(eq(friends.ownerUid, friendUid), eq(friends.friendUid, uid)));
      });

      res.json({ ok: true });
    } catch (err) {
      handleDbError(res, 'Accept friend failed', err);
    }
  }
);

app.delete(
  '/api/friends/:friendUid',
  requireVerifiedAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const uid = req.user!.uid;
      const friendUid = String(req.params.friendUid ?? '').trim();
      if (!friendUid) {
        res.status(400).json({ error: 'Invalid friend ID.' });
        return;
      }

      await db
        .delete(friends)
        .where(
          or(
            and(eq(friends.ownerUid, uid), eq(friends.friendUid, friendUid)),
            and(eq(friends.ownerUid, friendUid), eq(friends.friendUid, uid))
          )
        );

      res.json({ ok: true });
    } catch (err) {
      handleDbError(res, 'Remove friend failed', err);
    }
  }
);

// =========================================================================
// Online Multiplayer Rooms, Voice & WebRTC Signaling (Account OR Guest!)
// =========================================================================

app.post('/api/rooms', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const mode = sanitizeMode(body.mode);
    const teamSize = sanitizeTeamSize(body.teamSize);
    const mapTheme = sanitizeMap(body.mapTheme);
    const heroId = sanitizeHero(body.heroId);
    const maxPlayers = Math.max(2, Math.min(6, getTargetPlayerCount(mode, teamSize)));
    const hero = getHero(heroId);
    const maxHp = Math.max(10, Math.round(hero.stats.hp));

    let roomCode = generateRoomCode();
    for (let attempt = 0; attempt < 4; attempt++) {
      const existing = await db
        .select({ roomCode: onlineRooms.roomCode })
        .from(onlineRooms)
        .where(eq(onlineRooms.roomCode, roomCode))
        .limit(1);
      if (!existing[0]) break;
      roomCode = generateRoomCode();
    }

    const seed = Math.floor(Math.random() * 900000) + 1000;
    const result = await db.transaction(async (tx) => {
      const [room] = await tx
        .insert(onlineRooms)
        .values({
          roomCode,
          hostUid: uid,
          mode,
          teamSize,
          mapTheme,
          status: 'waiting',
          seed,
          maxPlayers,
          playerCount: 1,
        })
        .returning();

      const [player] = await tx
        .insert(roomPlayers)
        .values({
          roomCode,
          uid,
          username: sanitizeRoomUsername(body.username),
          tag: sanitizeTag(body.tag),
          heroId,
          team: 1,
          rp: clampInt(body.rp, 0, 999999, 0),
          ready: true,
          isHost: true,
          x: 280,
          y: 620,
          vx: 0,
          vy: 0,
          aimAngle: 0,
          facing: 1,
          hp: maxHp,
          maxHp,
          shieldHp: 0,
          alive: true,
          pose: 'idle',
          kills: 0,
          deaths: 0,
          primaryHeld: false,
          sigSeq: 0,
          ultSeq: 0,
          dashSeq: 0,
        })
        .returning();

      return { room, player };
    });

    res.status(201).json({
      room: serializeRoom(result.room),
      players: [serializeRoomPlayer(result.player)],
    });
  } catch (err) {
    handleDbError(res, 'Create room failed', err);
  }
});

app.get('/api/rooms/:code', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const code = normalizeRoomCode(String(req.params.code ?? ''));
    if (code.length < 4) {
      res.status(400).json({ error: 'Invalid room code.' });
      return;
    }

    const [room] = await db
      .select()
      .from(onlineRooms)
      .where(eq(onlineRooms.roomCode, code))
      .limit(1);

    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }

    const afterSignalId = clampInt(req.query.afterSignalId, 0, Number.MAX_SAFE_INTEGER, 0);

    const [players, signals] = await Promise.all([
      db.select().from(roomPlayers).where(eq(roomPlayers.roomCode, code)).limit(6),
      db
        .select()
        .from(rtcSignals)
        .where(
          and(
            eq(rtcSignals.roomCode, code),
            eq(rtcSignals.toUid, uid),
            gt(rtcSignals.id, afterSignalId)
          )
        )
        .orderBy(asc(rtcSignals.id))
        .limit(30),
    ]);

    res.json({
      room: serializeRoom(room),
      players: players.map(serializeRoomPlayer),
      signals: signals.map((s) => ({
        id: s.id,
        fromUid: s.fromUid,
        toUid: s.toUid,
        kind: (VALID_SIGNAL_KINDS.has(s.kind) ? s.kind : 'ice') as 'offer' | 'answer' | 'ice',
        payload: s.payload,
      })),
    });
  } catch (err) {
    handleDbError(res, 'Fetch room failed', err);
  }
});

app.post('/api/rooms/:code/join', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const code = normalizeRoomCode(String(req.params.code ?? ''));
    if (code.length < 4) {
      res.status(400).json({ error: 'Enter a valid 4–6 character room code.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const heroId = sanitizeHero(body.heroId);
    const hero = getHero(heroId);
    const maxHp = Math.max(10, Math.round(hero.stats.hp));

    const outcome = await db.transaction(async (tx) => {
      const [room] = await tx
        .select()
        .from(onlineRooms)
        .where(eq(onlineRooms.roomCode, code))
        .limit(1);

      if (!room) {
        return { error: `Room "${code}" was not found. Double-check the code with your host.`, status: 404 as const };
      }
      if (room.status === 'finished') {
        return { error: `Room ${code} has already ended.`, status: 409 as const };
      }

      const existingPlayers = await tx
        .select()
        .from(roomPlayers)
        .where(eq(roomPlayers.roomCode, code))
        .limit(6);

      const alreadyIn = existingPlayers.find((p) => p.uid === uid);
      if (!alreadyIn && existingPlayers.length >= Math.min(6, room.maxPlayers || 6)) {
        return {
          error: `Room ${code} is full (${existingPlayers.length}/${room.maxPlayers}).`,
          status: 409 as const,
        };
      }

      const blueCount = existingPlayers.filter((p) => p.team === 1 && p.uid !== uid).length;
      const redCount = existingPlayers.filter((p) => p.team === 2 && p.uid !== uid).length;
      const usesTeams = room.mode === 'tdm' || room.mode === 'boss' || room.teamSize !== 'solo';
      const assignedTeam: TeamId =
        (alreadyIn?.team as TeamId | undefined) ??
        (room.mode === 'boss' ? 1 : usesTeams ? (redCount <= blueCount ? 2 : 1) : 0);

      await tx
        .insert(roomPlayers)
        .values({
          roomCode: code,
          uid,
          username: sanitizeRoomUsername(body.username),
          tag: sanitizeTag(body.tag),
          heroId,
          team: assignedTeam,
          rp: clampInt(body.rp, 0, 999999, 0),
          ready: true,
          isHost: room.hostUid === uid,
          x: assignedTeam === 2 ? 1900 : 280,
          y: 620,
          vx: 0,
          vy: 0,
          aimAngle: assignedTeam === 2 ? Math.PI : 0,
          facing: assignedTeam === 2 ? -1 : 1,
          hp: maxHp,
          maxHp,
          shieldHp: 0,
          alive: true,
          pose: 'idle',
          kills: 0,
          deaths: 0,
          primaryHeld: false,
          sigSeq: 0,
          ultSeq: 0,
          dashSeq: 0,
        })
        .onConflictDoUpdate({
          target: [roomPlayers.roomCode, roomPlayers.uid],
          set: {
            username: sanitizeRoomUsername(body.username),
            tag: sanitizeTag(body.tag),
            heroId,
            rp: clampInt(body.rp, 0, 999999, 0),
            ready: true,
            hp: maxHp,
            maxHp,
            updatedAt: new Date(),
          },
        });

      const updatedPlayers = await tx
        .select()
        .from(roomPlayers)
        .where(eq(roomPlayers.roomCode, code))
        .limit(6);

      const [updatedRoom] = await tx
        .update(onlineRooms)
        .set({
          playerCount: clampInt(updatedPlayers.length, 1, 6, 1),
          updatedAt: new Date(),
        })
        .where(eq(onlineRooms.roomCode, code))
        .returning();

      return { room: updatedRoom, players: updatedPlayers, status: 200 as const };
    });

    if ('error' in outcome) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    res.json({
      room: serializeRoom(outcome.room),
      players: outcome.players.map(serializeRoomPlayer),
    });
  } catch (err) {
    handleDbError(res, 'Join room failed', err);
  }
});

app.patch('/api/rooms/:code', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const code = normalizeRoomCode(String(req.params.code ?? ''));
    const [room] = await db
      .select()
      .from(onlineRooms)
      .where(eq(onlineRooms.roomCode, code))
      .limit(1);

    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    if (room.hostUid !== uid) {
      res.status(403).json({ error: 'Only the host can update room settings.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const mode = body.mode !== undefined ? sanitizeMode(body.mode) : sanitizeMode(room.mode);
    const teamSize =
      body.teamSize !== undefined ? sanitizeTeamSize(body.teamSize) : sanitizeTeamSize(room.teamSize);
    const mapTheme =
      body.mapTheme !== undefined ? sanitizeMap(body.mapTheme) : sanitizeMap(room.mapTheme);
    const status =
      typeof body.status === 'string' && VALID_ROOM_STATUSES.has(body.status)
        ? body.status
        : room.status;
    const seed =
      body.seed !== undefined ? clampInt(body.seed, 1, 9999999, room.seed) : room.seed;
    const maxPlayers = Math.max(2, Math.min(6, getTargetPlayerCount(mode, teamSize)));

    const [updated] = await db
      .update(onlineRooms)
      .set({
        mode,
        teamSize,
        mapTheme,
        status,
        seed,
        maxPlayers,
        updatedAt: new Date(),
      })
      .where(eq(onlineRooms.roomCode, code))
      .returning();

    res.json({ room: serializeRoom(updated) });
  } catch (err) {
    handleDbError(res, 'Update room failed', err);
  }
});

app.patch('/api/rooms/:code/player', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const code = normalizeRoomCode(String(req.params.code ?? ''));
    const body = (req.body ?? {}) as Record<string, unknown>;

    const patch: Partial<typeof roomPlayers.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (body.heroId !== undefined) {
      const heroId = sanitizeHero(body.heroId);
      const maxHp = Math.max(10, Math.round(getHero(heroId).stats.hp));
      patch.heroId = heroId;
      patch.hp = maxHp;
      patch.maxHp = maxHp;
    }
    if (body.team !== undefined) {
      patch.team = clampInt(body.team, 0, 2, 1);
    }
    if (body.ready !== undefined) {
      patch.ready = Boolean(body.ready);
    }
    if (body.x !== undefined) patch.x = clampNum(body.x, -400, 3800, 280);
    if (body.y !== undefined) patch.y = clampNum(body.y, -400, 2800, 620);
    if (body.vx !== undefined) patch.vx = clampNum(body.vx, -2400, 2400, 0);
    if (body.vy !== undefined) patch.vy = clampNum(body.vy, -2400, 2400, 0);
    if (body.aimAngle !== undefined) patch.aimAngle = clampNum(body.aimAngle, -6.5, 6.5, 0);
    if (body.facing !== undefined) patch.facing = body.facing === -1 ? -1 : 1;
    if (body.hp !== undefined) patch.hp = clampInt(body.hp, 0, 5000, 100);
    if (body.maxHp !== undefined) patch.maxHp = clampInt(body.maxHp, 1, 5000, 120);
    if (body.shieldHp !== undefined) patch.shieldHp = clampInt(body.shieldHp, 0, 2000, 0);
    if (body.alive !== undefined) patch.alive = Boolean(body.alive);
    if (body.pose !== undefined) patch.pose = sanitizePose(body.pose);
    if (body.kills !== undefined) patch.kills = clampInt(body.kills, 0, 500, 0);
    if (body.deaths !== undefined) patch.deaths = clampInt(body.deaths, 0, 500, 0);
    if (body.primaryHeld !== undefined) patch.primaryHeld = Boolean(body.primaryHeld);
    if (body.sigSeq !== undefined) patch.sigSeq = clampInt(body.sigSeq, 0, 999999, 0);
    if (body.ultSeq !== undefined) patch.ultSeq = clampInt(body.ultSeq, 0, 999999, 0);
    if (body.dashSeq !== undefined) patch.dashSeq = clampInt(body.dashSeq, 0, 999999, 0);

    const [updated] = await db
      .update(roomPlayers)
      .set(patch)
      .where(and(eq(roomPlayers.roomCode, code), eq(roomPlayers.uid, uid)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Player slot not found in room.' });
      return;
    }

    res.json({ player: serializeRoomPlayer(updated) });
  } catch (err) {
    handleDbError(res, 'Update room player failed', err);
  }
});

app.post('/api/rooms/:code/signals', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const code = normalizeRoomCode(String(req.params.code ?? ''));
    const body = (req.body ?? {}) as Record<string, unknown>;
    const toUid = typeof body.toUid === 'string' ? body.toUid.trim() : '';
    const kind = typeof body.kind === 'string' ? body.kind : '';
    const payload = typeof body.payload === 'string' ? body.payload : '';

    if (!toUid || !VALID_SIGNAL_KINDS.has(kind) || !payload || payload.length > 12000) {
      res.status(400).json({ error: 'Invalid signaling payload.' });
      return;
    }

    const [membership] = await db
      .select({ uid: roomPlayers.uid })
      .from(roomPlayers)
      .where(and(eq(roomPlayers.roomCode, code), eq(roomPlayers.uid, uid)))
      .limit(1);
    if (!membership) {
      res.status(403).json({ error: 'Join the room before sending WebRTC signals.' });
      return;
    }

    const [inserted] = await db
      .insert(rtcSignals)
      .values({
        roomCode: code,
        fromUid: uid,
        toUid,
        kind,
        payload,
      })
      .returning({ id: rtcSignals.id });

    res.status(201).json({ id: inserted.id });
  } catch (err) {
    handleDbError(res, 'Send signal failed', err);
  }
});

app.delete(
  '/api/rooms/:code/signals/:id',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const uid = req.user!.uid;
      const code = normalizeRoomCode(String(req.params.code ?? ''));
      const signalId = clampInt(req.params.id, 1, Number.MAX_SAFE_INTEGER, 0);
      if (!signalId) {
        res.status(400).json({ error: 'Invalid signal ID.' });
        return;
      }

      await db
        .delete(rtcSignals)
        .where(
          and(
            eq(rtcSignals.id, signalId),
            eq(rtcSignals.roomCode, code),
            eq(rtcSignals.toUid, uid)
          )
        );
      res.json({ ok: true });
    } catch (err) {
      handleDbError(res, 'Delete signal failed', err);
    }
  }
);

app.post('/api/rooms/:code/leave', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const code = normalizeRoomCode(String(req.params.code ?? ''));

    await db.transaction(async (tx) => {
      const [room] = await tx
        .select()
        .from(onlineRooms)
        .where(eq(onlineRooms.roomCode, code))
        .limit(1);

      if (!room) return;

      if (room.hostUid === uid) {
        // Host left: cascade deletes players & signals cleanly
        await tx.delete(onlineRooms).where(eq(onlineRooms.roomCode, code));
        return;
      }

      await tx
        .delete(roomPlayers)
        .where(and(eq(roomPlayers.roomCode, code), eq(roomPlayers.uid, uid)));

      const remaining = await tx
        .select({ uid: roomPlayers.uid })
        .from(roomPlayers)
        .where(eq(roomPlayers.roomCode, code))
        .limit(6);

      if (remaining.length === 0) {
        await tx.delete(onlineRooms).where(eq(onlineRooms.roomCode, code));
      } else {
        await tx
          .update(onlineRooms)
          .set({ playerCount: remaining.length, updatedAt: new Date() })
          .where(eq(onlineRooms.roomCode, code));
      }
    });

    res.json({ ok: true });
  } catch (err) {
    handleDbError(res, 'Leave room failed', err);
  }
});

// Return JSON 404 for unknown API endpoints
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.' });
});

async function startServer(): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Battle-World server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Battle-World server:', err);
  process.exit(1);
});
