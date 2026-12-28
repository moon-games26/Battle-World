import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type BackendMode = 'supabase' | 'local';

// Literal static reads are required so Vite replaces import.meta.env.* at build time (e.g. on Vercel).
const rawUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
const rawAnonKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY ??
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  ''
).trim();

function validateSupabaseUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const isSupabaseConfigured: boolean =
  Boolean(rawAnonKey) && validateSupabaseUrl(rawUrl);

export const backendMode: BackendMode = isSupabaseConfigured ? 'supabase' : 'local';

export function getSupabaseConfigIssue(): string | null {
  if (isSupabaseConfigured) return null;
  if (!rawUrl && !rawAnonKey) {
    return 'Running in Local Mode (localStorage). Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to connect Supabase for cross-device online play.';
  }
  if (!rawUrl || !validateSupabaseUrl(rawUrl)) {
    return 'Running in Local Mode: VITE_SUPABASE_URL is missing or invalid.';
  }
  return 'Running in Local Mode: VITE_SUPABASE_ANON_KEY is missing.';
}

let cachedClient: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!isSupabaseConfigured) {
    throw new Error(
      getSupabaseConfigIssue() ??
        'Supabase is not configured. Running in Local Mode.'
    );
  }
  if (!cachedClient) {
    cachedClient = createClient(rawUrl, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 20,
        },
      },
    });
  }
  return cachedClient;
}

export function tryGetSupabase(): SupabaseClient | null {
  return isSupabaseConfigured ? getSupabase() : null;
}
