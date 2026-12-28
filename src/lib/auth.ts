import type { User } from '@supabase/supabase-js';
import {
  localGetSession,
  localLoginAccount,
  localRegisterAccount,
  localSignInGuest,
  localSignOut,
} from './localBackend';
import { getSupabase, getSupabaseConfigIssue, isSupabaseConfigured, tryGetSupabase } from './supabase';

export interface AuthUser {
  uid: string;
  email: string | null;
  usernameLower: string | null;
  displayNameHint: string | null;
  isGuest: boolean;
}

type AuthListener = (user: AuthUser | null) => void;

let currentUser: AuthUser | null = null;
let authSubscriptionStarted = false;
const listeners = new Set<AuthListener>();

function emitAuth(): void {
  for (const fn of listeners) {
    fn(currentUser);
  }
}

function mapSupabaseUser(user: User | null): AuthUser | null {
  if (!user) return null;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const rawName = typeof meta.username === 'string' ? meta.username.trim() : '';
  const isGuest = Boolean(
    user.is_anonymous ||
      (user.app_metadata as Record<string, unknown> | undefined)?.provider === 'anonymous'
  );
  return {
    uid: user.id,
    email: user.email ?? null,
    usernameLower: rawName ? rawName.toLowerCase() : null,
    displayNameHint: rawName || null,
    isGuest,
  };
}

export function formatSupabaseAuthError(err: unknown, fallback: string): string {
  const msg =
    err instanceof Error
      ? err.message
      : typeof (err as { message?: unknown })?.message === 'string'
        ? String((err as { message: string }).message)
        : '';
  const lower = msg.toLowerCase();

  if (!isSupabaseConfigured) {
    return getSupabaseConfigIssue() ?? fallback;
  }
  if (lower.includes('anonymous') && lower.includes('disabled')) {
    return 'Guest login is turned off in Supabase. Enable Anonymous sign-ins in Supabase Dashboard → Authentication → Providers.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email address first (check your inbox), or turn off "Confirm email" in Supabase Authentication settings.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'An account with this email already exists. Switch to Log In instead.';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Double-check and try again.';
  }
  if (lower.includes('password should be at least') || lower.includes('weak password')) {
    return 'Password must be at least 6 characters.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts right now. Please wait a minute and try again.';
  }
  if (lower.includes('invalid email') || lower.includes('unable to validate email')) {
    return 'Please enter a valid email address.';
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror')) {
    return 'Could not reach Supabase. Verify your internet connection and VITE_SUPABASE_URL.';
  }
  return msg.trim() || fallback;
}

export function ensureAuthListener(): void {
  if (authSubscriptionStarted) return;
  const supabase = tryGetSupabase();
  if (!supabase) return;
  authSubscriptionStarted = true;
  supabase.auth.onAuthStateChange((_event, session) => {
    currentUser = mapSupabaseUser(session?.user ?? null);
    emitAuth();
  });
}

export function getCurrentUser(): AuthUser | null {
  return currentUser;
}

export function subscribeAuth(listener: AuthListener): () => void {
  ensureAuthListener();
  listeners.add(listener);
  listener(currentUser);
  return () => {
    listeners.delete(listener);
  };
}

export async function fetchSessionUser(): Promise<AuthUser | null> {
  const supabase = tryGetSupabase();
  if (!supabase) {
    currentUser = localGetSession();
    emitAuth();
    return currentUser;
  }
  ensureAuthListener();
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      currentUser = null;
      emitAuth();
      return null;
    }
    currentUser = mapSupabaseUser(data.session?.user ?? null);
    emitAuth();
    return currentUser;
  } catch {
    currentUser = null;
    emitAuth();
    return null;
  }
}

export async function signInAsGuest(nickname: string): Promise<AuthUser> {
  if (!isSupabaseConfigured) {
    const guest = localSignInGuest(nickname);
    currentUser = guest;
    emitAuth();
    return guest;
  }
  const supabase = getSupabase();
  ensureAuthListener();
  const cleanName = nickname.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'GuestHero';

  // Reuse existing anonymous session if already active
  const { data: sessionData } = await supabase.auth.getSession();
  const existing = mapSupabaseUser(sessionData.session?.user ?? null);
  if (existing && existing.isGuest) {
    currentUser = existing;
    emitAuth();
    return existing;
  }

  const { data, error } = await supabase.auth.signInAnonymously({
    options: {
      data: { username: cleanName },
    },
  });
  if (error || !data.user) {
    throw new Error(
      formatSupabaseAuthError(error, 'Could not start guest session. Please try again.')
    );
  }
  const mapped = mapSupabaseUser(data.user);
  if (!mapped) {
    throw new Error('Could not start guest session. Please try again.');
  }
  currentUser = mapped;
  emitAuth();
  return mapped;
}

export async function registerAccount(params: {
  username: string;
  email: string;
  password: string;
}): Promise<{ user: AuthUser; needsEmailConfirm: boolean }> {
  if (!isSupabaseConfigured) {
    const localUser = await localRegisterAccount(params);
    currentUser = localUser;
    emitAuth();
    return { user: localUser, needsEmailConfirm: false };
  }
  const supabase = getSupabase();
  ensureAuthListener();

  const cleanName = params.username.trim();
  const cleanEmail = params.email.trim().toLowerCase();

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password: params.password,
    options: {
      data: { username: cleanName },
    },
  });
  if (error || !data.user) {
    throw new Error(
      formatSupabaseAuthError(error, 'Could not create account. Please try again.')
    );
  }

  // If Supabase requires email confirmation, no session JWT is issued yet.
  if (!data.session) {
    return {
      user: {
        uid: data.user.id,
        email: data.user.email ?? cleanEmail,
        usernameLower: cleanName.toLowerCase(),
        displayNameHint: cleanName,
        isGuest: false,
      },
      needsEmailConfirm: true,
    };
  }

  const mapped = mapSupabaseUser(data.user);
  if (!mapped) {
    throw new Error('Could not create account. Please try again.');
  }
  currentUser = mapped;
  emitAuth();
  return { user: mapped, needsEmailConfirm: false };
}

export async function loginAccount(params: {
  email: string;
  password: string;
}): Promise<AuthUser> {
  if (!isSupabaseConfigured) {
    const localUser = await localLoginAccount(params);
    currentUser = localUser;
    emitAuth();
    return localUser;
  }
  const supabase = getSupabase();
  ensureAuthListener();

  const cleanEmail = params.email.trim().toLowerCase();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password: params.password,
  });
  if (error || !data.user) {
    throw new Error(
      formatSupabaseAuthError(error, 'Incorrect email or password.')
    );
  }
  const mapped = mapSupabaseUser(data.user);
  if (!mapped) {
    throw new Error('Could not sign in right now. Please try again.');
  }
  currentUser = mapped;
  emitAuth();
  return mapped;
}

export async function signOutAccount(): Promise<void> {
  const supabase = tryGetSupabase();
  if (supabase) {
    try {
      await supabase.auth.signOut();
    } catch {
      // Always clear local session state cleanly
    }
  } else {
    localSignOut();
  }
  currentUser = null;
  emitAuth();
}
