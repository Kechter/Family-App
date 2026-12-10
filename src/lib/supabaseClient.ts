import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const FAMILY_APP_SUPABASE_URL = 'https://yoenyfrwlilcbhklfucr.supabase.co';
export const FAMILY_APP_SUPABASE_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlvZW55ZnJ3bGlsY2Joa2xmdWNyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ4MzQyMTIsImV4cCI6MjExMDQxMDIxMn0.tDvUZda0OTjkS5DHvaodhLTgYBaxXtZTkHi3EFZCL3Y';

let sharedClient: SupabaseClient | null = null;

export function getSupabaseConfig(): { url: string; key: string } {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
  const envKey = (
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ??
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
  )?.trim();

  return {
    url: envUrl || FAMILY_APP_SUPABASE_URL,
    key: envKey || FAMILY_APP_SUPABASE_KEY,
  };
}

export function isSupabaseConfigured(): boolean {
  const { url, key } = getSupabaseConfig();
  return Boolean(url && typeof url === 'string' && url.startsWith('http') && key);
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!sharedClient) {
    const { url, key } = getSupabaseConfig();
    sharedClient = createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return sharedClient;
}

export function createEphemeralSupabaseClient(): SupabaseClient {
  const { url, key } = getSupabaseConfig();
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
