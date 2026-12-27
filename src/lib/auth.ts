import type { PlayerProfile } from '../game/profileStore';

export interface AuthUser {
  uid: string;
  email: string | null;
  usernameLower: string | null;
  isGuest: boolean;
}

type AuthListener = (user: AuthUser | null) => void;

// Kept strictly in JS memory (never written to localStorage/sessionStorage).
// Persistence across page reloads over HTTPS uses the server's HttpOnly cookie.
let memoryToken: string | null = null;
let currentUser: AuthUser | null = null;
const listeners = new Set<AuthListener>();

function emitAuth(): void {
  for (const fn of listeners) {
    fn(currentUser);
  }
}

export function getCurrentUser(): AuthUser | null {
  return currentUser;
}

export function subscribeAuth(listener: AuthListener): () => void {
  listeners.add(listener);
  listener(currentUser);
  return () => {
    listeners.delete(listener);
  };
}

function buildHeaders(initHeaders?: HeadersInit): Headers {
  const headers = new Headers(initHeaders);
  headers.set('X-Requested-With', 'BattleWorld');
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  return headers;
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  return fetch(input, {
    ...init,
    credentials: 'include',
    headers: buildHeaders(init.headers),
  });
}

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    if (typeof data?.error === 'string' && data.error.trim()) return data.error;
  } catch {
    // Ignore non-JSON body
  }
  return fallback;
}

export async function fetchSession(): Promise<{
  user: AuthUser | null;
  profile: PlayerProfile | null;
}> {
  try {
    const res = await authFetch('/api/auth/me', { method: 'GET' });
    if (!res.ok) {
      currentUser = null;
      memoryToken = null;
      emitAuth();
      return { user: null, profile: null };
    }
    const data = (await res.json()) as {
      user: AuthUser | null;
      profile: PlayerProfile | null;
    };
    currentUser = data.user ?? null;
    emitAuth();
    return { user: currentUser, profile: data.profile ?? null };
  } catch {
    return { user: currentUser, profile: null };
  }
}

export async function signInAsGuest(nickname: string): Promise<AuthUser> {
  const res = await authFetch('/api/auth/guest', {
    method: 'POST',
    body: JSON.stringify({ nickname }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Could not start guest session. Please try again.'));
  }
  const data = (await res.json()) as { token: string; user: AuthUser };
  memoryToken = data.token;
  currentUser = data.user;
  emitAuth();
  return data.user;
}

export async function registerAccount(params: {
  username: string;
  password: string;
  email?: string;
  guestProfile?: PlayerProfile;
}): Promise<{ user: AuthUser; profile: PlayerProfile }> {
  const res = await authFetch('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Could not create account. Please try again.'));
  }
  const data = (await res.json()) as {
    token: string;
    user: AuthUser;
    profile: PlayerProfile;
  };
  memoryToken = data.token;
  currentUser = data.user;
  emitAuth();
  return { user: data.user, profile: data.profile };
}

export async function loginAccount(params: {
  identifier: string;
  password: string;
}): Promise<{ user: AuthUser; profile: PlayerProfile }> {
  const res = await authFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Invalid username/email or password.'));
  }
  const data = (await res.json()) as {
    token: string;
    user: AuthUser;
    profile: PlayerProfile;
  };
  memoryToken = data.token;
  currentUser = data.user;
  emitAuth();
  return { user: data.user, profile: data.profile };
}

export async function signOutAccount(): Promise<void> {
  try {
    await authFetch('/api/auth/logout', { method: 'POST' });
  } catch {
    // Always clear client session state cleanly
  }
  memoryToken = null;
  currentUser = null;
  emitAuth();
}
