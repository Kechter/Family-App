import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseRuntimeConfig } from '../types/models';

const RUNTIME_CONFIG_KEY = 'flashnotes_supabase_config_v1';

// Built-in Family-App Supabase project so FlashNotes shares the exact same auth session
const DEFAULT_FAMILY_APP_SUPABASE_URL = 'https://yoenyfrwlilcbhklfucr.supabase.co';
const DEFAULT_FAMILY_APP_SUPABASE_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlvZW55ZnJ3bGlsY2Joa2xmdWNyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ4MzQyMTIsImV4cCI6MjExMDQxMDIxMn0.tDvUZda0OTjkS5DHvaodhLTgYBaxXtZTkHi3EFZCL3Y';

let cachedClient: SupabaseClient | null = null;
let cachedSignature = '';

export function getEnvSupabaseConfig(): SupabaseRuntimeConfig {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
  const envKey = (
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ??
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
  )?.trim();

  return {
    url: envUrl || DEFAULT_FAMILY_APP_SUPABASE_URL,
    publishableKey: envKey || DEFAULT_FAMILY_APP_SUPABASE_KEY,
  };
}

export function getRuntimeSupabaseConfig(): SupabaseRuntimeConfig {
  if (typeof window === 'undefined') {
    return getEnvSupabaseConfig();
  }
  try {
    const raw = window.localStorage.getItem(RUNTIME_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SupabaseRuntimeConfig>;
      if (parsed.url && parsed.publishableKey) {
        return {
          url: parsed.url.trim(),
          publishableKey: parsed.publishableKey.trim(),
        };
      }
    }
  } catch {
    // Ignore malformed local config
  }
  return getEnvSupabaseConfig();
}

export function saveRuntimeSupabaseConfig(config: SupabaseRuntimeConfig): void {
  if (typeof window === 'undefined') return;
  const cleaned: SupabaseRuntimeConfig = {
    url: config.url.trim(),
    publishableKey: config.publishableKey.trim(),
  };
  if (!cleaned.url || !cleaned.publishableKey) {
    window.localStorage.removeItem(RUNTIME_CONFIG_KEY);
  } else {
    window.localStorage.setItem(RUNTIME_CONFIG_KEY, JSON.stringify(cleaned));
  }
  cachedClient = null;
  cachedSignature = '';
}

export function clearRuntimeSupabaseConfig(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(RUNTIME_CONFIG_KEY);
  cachedClient = null;
  cachedSignature = '';
}

export function isSupabaseConfigured(): boolean {
  const cfg = getRuntimeSupabaseConfig();
  return Boolean(
    cfg.url &&
      cfg.publishableKey &&
      !cfg.url.includes('DEIN-PROJEKT') &&
      cfg.url.startsWith('http'),
  );
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  const cfg = getRuntimeSupabaseConfig();
  const signature = `${cfg.url}|${cfg.publishableKey}`;
  if (cachedClient && cachedSignature === signature) {
    return cachedClient;
  }
  cachedClient = createClient(cfg.url, cfg.publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  cachedSignature = signature;
  return cachedClient;
}
