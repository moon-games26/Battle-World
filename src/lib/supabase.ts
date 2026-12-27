import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function readEnv(key: string): string {
  const val = import.meta.env?.[key];
  return typeof val === 'string' ? val.trim() : '';
}

const rawUrl = readEnv('VITE_SUPABASE_URL').replace(/\/+$/, '');
const rawAnonKey =
  readEnv('VITE_SUPABASE_ANON_KEY') || readEnv('VITE_SUPABASE_PUBLISHABLE_KEY');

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

export function getSupabaseConfigIssue(): string | null {
  if (isSupabaseConfigured) return null;
  if (!rawUrl && !rawAnonKey) {
    return 'Supabase is not connected yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Vercel → Settings → Environment Variables, then redeploy.';
  }
  if (!rawUrl || !validateSupabaseUrl(rawUrl)) {
    return 'VITE_SUPABASE_URL is missing or invalid. Copy the Project URL from Supabase → Settings → API.';
  }
  return 'VITE_SUPABASE_ANON_KEY is missing. Copy the public anon/publishable key from Supabase → Settings → API.';
}

let cachedClient: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!isSupabaseConfigured) {
    throw new Error(
      getSupabaseConfigIssue() ??
        'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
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
