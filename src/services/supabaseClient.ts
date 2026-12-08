import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import Constants from 'expo-constants';

let cachedClient: SupabaseClient | null = null;
let cachedConfigKey = '';

function readSupabaseConfig(): { url: string; publishableKey: string } {
  const extra = Constants.expoConfig?.extra as
    | { supabaseUrl?: string; supabasePublishableKey?: string }
    | undefined;

  const url = (
    extra?.supabaseUrl ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.EXPO_PUBLIC_SUPABASE_URL ||
    ''
  ).trim();

  const publishableKey = (
    extra?.supabasePublishableKey ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    ''
  ).trim();

  return { url, publishableKey };
}

export function getSupabaseClient(): SupabaseClient | null {
  const { url, publishableKey } = readSupabaseConfig();
  if (!url || !publishableKey) {
    return null;
  }

  const key = `${url}::${publishableKey}`;
  if (cachedClient && cachedConfigKey === key) {
    return cachedClient;
  }

  cachedConfigKey = key;
  cachedClient = createClient(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return cachedClient;
}
