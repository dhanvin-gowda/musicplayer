import { randomUUID, randomBytes } from 'crypto';
import { createClient } from '@supabase/supabase-js';

import { verifySevenDayJwt } from '@/app/api/auth+api';

export const ROOM_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const ROOM_CODE_REGEX = /^\d{6}$/;

function getServerSupabaseClient() {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.EXPO_PUBLIC_SUPABASE_URL ||
    ''
  ).trim();
  const key = (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    ''
  ).trim();

  if (!url || !key) return null;
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

/**
 * Generates a cryptographically uniform 6-digit numeric code using Node crypto.randomBytes.
 */
export function generateSixDigitCode(): string {
  const maxUint32 = 0x100000000;
  const limit = maxUint32 - (maxUint32 % 1_000_000);
  while (true) {
    const value = randomBytes(4).readUInt32BE(0);
    if (value < limit) {
      return String(value % 1_000_000).padStart(6, '0');
    }
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json().catch(() => null)) as {
      userId?: string;
    } | null;

    let hostUserId = body?.userId?.trim() ?? '';

    const authHeader = request.headers.get('authorization') ?? '';
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    if (bearerMatch?.[1]) {
      const verified = await verifySevenDayJwt(bearerMatch[1].trim());
      if (verified?.sub) {
        hostUserId = verified.sub;
      }
    }

    if (!hostUserId) {
      return Response.json(
        { error: 'User ID is required to create a room.' },
        { status: 400 }
      );
    }

    const supabase = getServerSupabaseClient();
    if (!supabase) {
      return Response.json(
        { error: 'Supabase is not configured on the server.' },
        { status: 500 }
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiresAtIso = new Date(nowMs + ROOM_TTL_MS).toISOString();

    await supabase
      .from('app_users')
      .upsert({ id: hostUserId, last_seen_at: nowIso }, { onConflict: 'id' });

    // Clean up expired rooms before issuing a new code
    await supabase.from('rooms').delete().lte('expires_at', nowIso);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const id = randomUUID();
      const code = generateSixDigitCode();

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
          host_user_id: hostUserId,
          created_at: nowIso,
          expires_at: expiresAtIso,
        })
        .select('id, code, host_user_id, created_at, expires_at')
        .single();

      if (error || !data) {
        return Response.json(
          {
            error:
              error?.message ||
              'Failed to store room code in Supabase. Run 003_rooms.sql migration first.',
          },
          { status: 500 }
        );
      }

      return Response.json({
        id: data.id,
        code: data.code,
        hostUserId: data.host_user_id,
        createdAt: data.created_at,
        expiresAt: data.expires_at,
      });
    }

    return Response.json(
      { error: 'Unable to allocate a unique 6-digit room code. Try again.' },
      { status: 503 }
    );
  } catch {
    return Response.json(
      { error: 'Failed to create room.' },
      { status: 500 }
    );
  }
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const code = url.searchParams.get('code')?.trim() ?? '';

  if (!ROOM_CODE_REGEX.test(code)) {
    return Response.json(
      { valid: false, error: 'Please enter a valid 6-digit room code.' },
      { status: 400 }
    );
  }

  const supabase = getServerSupabaseClient();
  if (!supabase) {
    return Response.json(
      { valid: false, error: 'Supabase is not configured on the server.' },
      { status: 500 }
    );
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
    return Response.json(
      { valid: false, error: error.message },
      { status: 500 }
    );
  }

  if (!data) {
    return Response.json(
      { valid: false, error: 'Invalid or expired 6-digit room code.' },
      { status: 404 }
    );
  }

  return Response.json({
    valid: true,
    room: {
      id: data.id,
      code: data.code,
      hostUserId: data.host_user_id,
      createdAt: data.created_at,
      expiresAt: data.expires_at,
    },
  });
}
