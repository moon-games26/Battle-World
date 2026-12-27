import type { NextFunction, Request, Response } from 'express';
import crypto from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { accounts, authSessions } from '../db/schema.ts';

export const SESSION_COOKIE_NAME = 'bw_sid';
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

export interface SessionUser {
  uid: string;
  email: string | null;
  usernameLower: string | null;
  isGuest: boolean;
}

export interface AuthRequest extends Request {
  user?: SessionUser;
  authSource?: 'bearer' | 'cookie';
  sessionTokenHash?: string;
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve) => {
    const parts = storedHash.split(':');
    if (parts.length !== 2) {
      resolve(false);
      return;
    }
    const [salt, keyHex] = parts;
    if (!salt || !keyHex || keyHex.length !== 128) {
      resolve(false);
      return;
    }
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) {
        resolve(false);
        return;
      }
      try {
        const expected = Buffer.from(keyHex, 'hex');
        if (expected.length !== derivedKey.length) {
          resolve(false);
          return;
        }
        resolve(crypto.timingSafeEqual(expected, derivedKey));
      } catch {
        resolve(false);
      }
    });
  });
}

function parseCookieHeader(header: string | undefined, name: string): string | null {
  if (!header) return null;
  const parts = header.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      const val = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(val);
      } catch {
        return val;
      }
    }
  }
  return null;
}

export function extractRawToken(req: Request): { token: string; source: 'bearer' | 'cookie' } | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token.length >= 16) return { token, source: 'bearer' };
  }
  const cookieToken = parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);
  if (cookieToken && cookieToken.length >= 16) {
    return { token: cookieToken, source: 'cookie' };
  }
  return null;
}

function isCookieMutationAllowed(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers['x-requested-with'] === 'BattleWorld') return true;
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host;
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

export function isHttpsRequest(req: Request): boolean {
  const forwarded = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure || forwarded === 'https';
}

export function setSessionCookie(req: Request, res: Response, rawToken: string): void {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const encoded = encodeURIComponent(rawToken);
  if (isHttpsRequest(req)) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encoded}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encoded}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; SameSite=Strict`
    );
  }
}

export function clearSessionCookie(req: Request, res: Response): void {
  if (isHttpsRequest(req)) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict`
    );
  }
}

async function resolveSession(req: AuthRequest): Promise<SessionUser | null> {
  const extracted = extractRawToken(req);
  if (!extracted) return null;

  if (extracted.source === 'cookie' && !isCookieMutationAllowed(req)) {
    return null;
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
  if (!row) return null;

  req.authSource = extracted.source;
  req.sessionTokenHash = tokenHash;
  return {
    uid: row.uid,
    email: row.emailLower ?? null,
    usernameLower: row.loginNameLower ?? null,
    isGuest: row.isGuest,
  };
}

/**
 * Accepts both permanent accounts and instant Guest sessions (for multiplayer rooms & voice chat).
 */
export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const user = await resolveSession(req);
    if (!user) {
      res.status(401).json({ error: 'Please tap Play as Guest or sign in first.' });
      return;
    }
    req.user = user;
    next();
  } catch (error) {
    console.error('Error verifying session:', error);
    res.status(500).json({ error: 'Authentication check failed. Please retry.' });
  }
};

/**
 * Requires a registered permanent account (for persistent profiles, friends, matches, and leaderboard).
 */
export const requireVerifiedAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const user = await resolveSession(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in or create a free account first.' });
      return;
    }
    if (user.isGuest) {
      res.status(403).json({ error: 'Create a free Battle-World account to sync cloud saves and friends.' });
      return;
    }
    req.user = user;
    next();
  } catch (error) {
    console.error('Error verifying account session:', error);
    res.status(500).json({ error: 'Authentication check failed. Please retry.' });
  }
};
