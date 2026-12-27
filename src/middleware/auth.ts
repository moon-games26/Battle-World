import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

async function verifyRequestToken(req: AuthRequest): Promise<DecodedIdToken | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return null;
  }
  return adminAuth.verifyIdToken(token);
}

/**
 * Accepts both verified Google sign-in and anonymous Guest sessions (for multiplayer rooms).
 */
export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const decoded = await verifyRequestToken(req);
    if (!decoded) {
      res.status(401).json({ error: 'Unauthorized: Missing token' });
      return;
    }
    req.user = decoded;
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

/**
 * Requires a non-anonymous verified account (for persistent profiles, friends, matches, and leaderboard).
 */
export const requireVerifiedAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const decoded = await verifyRequestToken(req);
    if (!decoded) {
      res.status(401).json({ error: 'Unauthorized: Missing token' });
      return;
    }
    const isAnon = decoded.firebase?.sign_in_provider === 'anonymous';
    if (isAnon || decoded.email_verified !== true) {
      res.status(403).json({ error: 'Sign in with a verified Google account to use cloud saves.' });
      return;
    }
    req.user = decoded;
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};
