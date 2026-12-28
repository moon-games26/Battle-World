import type { AuthUser } from './auth';

interface LocalAccountRecord {
  uid: string;
  email: string;
  username: string;
  usernameLower: string;
  salt: string;
  passwordHash: string;
  createdAtMs: number;
}

interface LocalSessionRecord {
  user: AuthUser;
  updatedAtMs: number;
}

const STORAGE_ACCOUNTS = 'bw_local_accounts_v1';
const STORAGE_SESSION = 'bw_local_session_v1';

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function randomHex(bytes: number): string {
  const arr = new Uint8Array(bytes);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Minimal deterministic fallback for non-secure preview contexts without SubtleCrypto
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

export function localGetSession(): AuthUser | null {
  const rec = readJson<LocalSessionRecord | null>(STORAGE_SESSION, null);
  return rec?.user ?? null;
}

export function localSaveSession(user: AuthUser | null): void {
  if (typeof window === 'undefined') return;
  if (!user) {
    try {
      window.localStorage.removeItem(STORAGE_SESSION);
    } catch {
      // Ignore
    }
    return;
  }
  writeJson(STORAGE_SESSION, { user, updatedAtMs: Date.now() } satisfies LocalSessionRecord);
}

export function localSignInGuest(nickname: string): AuthUser {
  const existing = localGetSession();
  const cleanName = nickname.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'GuestHero';
  if (existing && existing.isGuest) {
    const updated: AuthUser = {
      ...existing,
      usernameLower: cleanName.toLowerCase(),
      displayNameHint: cleanName,
    };
    localSaveSession(updated);
    return updated;
  }
  const user: AuthUser = {
    uid: `local_guest_${randomHex(6)}`,
    email: null,
    usernameLower: cleanName.toLowerCase(),
    displayNameHint: cleanName,
    isGuest: true,
  };
  localSaveSession(user);
  return user;
}

export async function localRegisterAccount(params: {
  username: string;
  email: string;
  password: string;
}): Promise<AuthUser> {
  const accounts = readJson<LocalAccountRecord[]>(STORAGE_ACCOUNTS, []);
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = params.username.trim();
  const lowerName = cleanName.toLowerCase();

  if (accounts.some((a) => a.email === cleanEmail)) {
    throw new Error('An account with this email already exists locally. Switch to Log In.');
  }
  if (accounts.some((a) => a.usernameLower === lowerName)) {
    throw new Error('That username is already taken locally. Choose another.');
  }

  const salt = randomHex(8);
  const passwordHash = await hashPassword(params.password, salt);
  const record: LocalAccountRecord = {
    uid: `local_user_${randomHex(8)}`,
    email: cleanEmail,
    username: cleanName,
    usernameLower: lowerName,
    salt,
    passwordHash,
    createdAtMs: Date.now(),
  };
  writeJson(STORAGE_ACCOUNTS, [record, ...accounts].slice(0, 50));

  const user: AuthUser = {
    uid: record.uid,
    email: record.email,
    usernameLower: record.usernameLower,
    displayNameHint: record.username,
    isGuest: false,
  };
  localSaveSession(user);
  return user;
}

export async function localLoginAccount(params: {
  email: string;
  password: string;
}): Promise<AuthUser> {
  const accounts = readJson<LocalAccountRecord[]>(STORAGE_ACCOUNTS, []);
  const cleanEmail = params.email.trim().toLowerCase();
  const record = accounts.find((a) => a.email === cleanEmail);
  if (!record) {
    throw new Error('No local account found for that email. Register first or connect Supabase.');
  }
  const hash = await hashPassword(params.password, record.salt);
  if (hash !== record.passwordHash) {
    throw new Error('Incorrect email or password.');
  }
  const user: AuthUser = {
    uid: record.uid,
    email: record.email,
    usernameLower: record.usernameLower,
    displayNameHint: record.username,
    isGuest: false,
  };
  localSaveSession(user);
  return user;
}

export function localSignOut(): void {
  localSaveSession(null);
}
