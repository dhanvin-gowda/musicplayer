import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

let cachedClient: SupabaseClient | null = null;
let cachedConfigKey = '';

const safeAuthStorage = {
  getItem: async (key: string): Promise<string | null> => {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined' || !window.localStorage) {
        return null;
      }
      return window.localStorage.getItem(key);
    }
    return AsyncStorage.getItem(key);
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined' || !window.localStorage) {
        return;
      }
      window.localStorage.setItem(key, value);
      return;
    }
    await AsyncStorage.setItem(key, value);
  },
  removeItem: async (key: string): Promise<void> => {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined' || !window.localStorage) {
        return;
      }
      window.localStorage.removeItem(key);
      return;
    }
    await AsyncStorage.removeItem(key);
  },
};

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
  const isBrowser = Platform.OS === 'web' && typeof window !== 'undefined';

  cachedClient = createClient(url, publishableKey, {
    auth: {
      storage: safeAuthStorage,
      persistSession: Platform.OS !== 'web' || isBrowser,
      autoRefreshToken: Platform.OS !== 'web' || isBrowser,
      detectSessionInUrl: isBrowser,
    },
  });

  return cachedClient;
}
