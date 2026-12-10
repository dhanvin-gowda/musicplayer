import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

import { getSupabaseClient } from '@/services/supabaseClient';
import { syncAppUserRecord } from '@/services/userLibraryService';

export const ROOM_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const ROOM_CODE_REGEX = /^\d{6}$/;

export interface RoomRecord {
  id: string;
  code: string;
  hostUserId: string;
  createdAt: string;
  expiresAt: string;
}

function getApiBaseUrl(): string {
  if (Platform.OS === 'web') return '';
  return (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');
}

function generateNativeSixDigitCode(): string {
  const maxUint32 = 0x100000000;
  const limit = maxUint32 - (maxUint32 % 1_000_000);

  while (true) {
    const bytes = Crypto.getRandomBytes(4);
    const value =
      ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
    if (value < limit) {
      return String(value % 1_000_000).padStart(6, '0');
    }
  }
}

/**
 * Creates a room with a 6-digit code valid for 6 hours and stores it in Supabase.
 */
export async function createRoom(
  userId: string,
  jwtToken?: string | null
): Promise<RoomRecord> {
  const cleanUserId = userId.trim();
  if (!cleanUserId) {
    throw new Error('You must be signed in to create a room.');
  }

  const apiBase = getApiBaseUrl();
  if (Platform.OS === 'web' || apiBase) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (jwtToken) {
      headers.Authorization = `Bearer ${jwtToken}`;
    }

    const res = await fetch(`${apiBase}/api/room`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ userId: cleanUserId }),
    });

    const body = (await res.json().catch(() => null)) as
      | (RoomRecord & { error?: string })
      | null;

    if (!res.ok || !body?.code) {
      throw new Error(body?.error || 'Failed to create room.');
    }

    return {
      id: body.id,
      code: body.code,
      hostUserId: body.hostUserId,
      createdAt: body.createdAt,
      expiresAt: body.expiresAt,
    };
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAtIso = new Date(nowMs + ROOM_TTL_MS).toISOString();

  await syncAppUserRecord(cleanUserId);
  await supabase.from('rooms').delete().lte('expires_at', nowIso);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const id = Crypto.randomUUID();
    const code = generateNativeSixDigitCode();

    const { data: existing } = await supabase
      .from('rooms')
      .select('id')
      .eq('code', code)
      .gt('expires_at', nowIso)
      .limit(1);

    if (Array.isArray(existing) && existing.length > 0) {
      continue;
    }

    const { data, error } = await supabase
      .from('rooms')
      .insert({
        id,
        code,
        host_user_id: cleanUserId,
        created_at: nowIso,
        expires_at: expiresAtIso,
      })
      .select('id, code, host_user_id, created_at, expires_at')
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to create room in Supabase.');
    }

    return {
      id: data.id,
      code: data.code,
      hostUserId: data.host_user_id,
      createdAt: data.created_at,
      expiresAt: data.expires_at,
    };
  }

  throw new Error('Unable to generate a unique 6-digit room code.');
}

/**
 * Validates a 6-digit room code against active (non-expired) rooms in Supabase.
 */
export async function joinRoomByCode(rawCode: string): Promise<RoomRecord> {
  const code = rawCode.trim();
  if (!ROOM_CODE_REGEX.test(code)) {
    throw new Error('Please enter all 6 digits of the room code.');
  }

  const apiBase = getApiBaseUrl();
  if (Platform.OS === 'web' || apiBase) {
    const res = await fetch(
      `${apiBase}/api/room?code=${encodeURIComponent(code)}`,
      { method: 'GET' }
    );

    const body = (await res.json().catch(() => null)) as {
      valid?: boolean;
      room?: RoomRecord;
      error?: string;
    } | null;

    if (!res.ok || !body?.valid || !body.room) {
      throw new Error(body?.error || 'Invalid or expired 6-digit room code.');
    }

    return body.room;
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('rooms')
    .select('id, code, host_user_id, created_at, expires_at')
    .eq('code', code)
    .gt('expires_at', nowIso)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    throw new Error('Invalid or expired 6-digit room code.');
  }

  return {
    id: data.id,
    code: data.code,
    hostUserId: data.host_user_id,
    createdAt: data.created_at,
    expiresAt: data.expires_at,
  };
}
