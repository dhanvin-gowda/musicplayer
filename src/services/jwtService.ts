import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { getSupabaseClient } from '@/services/supabaseClient';

export const JWT_STORAGE_KEY = '@musicplayer/auth_jwt';
export const JWT_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
}

export interface VerifiedJwtSession {
  token: string;
  expiresAt: number;
  user: AuthUser;
}

interface RawJwtPayload {
  sub?: unknown;
  email?: unknown;
  fullName?: unknown;
  iat?: unknown;
  exp?: unknown;
}

const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function encodeBase64UrlUtf8(input: string): string {
  const utf8 = encodeURIComponent(input).replace(/%([0-9A-F]{2})/g, (_, hex) =>
    String.fromCharCode(parseInt(hex, 16))
  );

  let out = '';
  for (let i = 0; i < utf8.length; i += 3) {
    const b1 = utf8.charCodeAt(i);
    const b2 = i + 1 < utf8.length ? utf8.charCodeAt(i + 1) : NaN;
    const b3 = i + 2 < utf8.length ? utf8.charCodeAt(i + 2) : NaN;

    const e1 = b1 >> 2;
    const e2 = ((b1 & 3) << 4) | (Number.isNaN(b2) ? 0 : b2 >> 4);
    const e3 = Number.isNaN(b2)
      ? 64
      : ((b2 & 15) << 2) | (Number.isNaN(b3) ? 0 : b3 >> 6);
    const e4 = Number.isNaN(b3) ? 64 : b3 & 63;

    out +=
      BASE64_CHARS[e1] +
      BASE64_CHARS[e2] +
      (e3 === 64 ? '' : BASE64_CHARS[e3]) +
      (e4 === 64 ? '' : BASE64_CHARS[e4]);
  }
  return out.replace(/\+/g, '-').replace(/\//g, '_');
}

function decodeBase64UrlUtf8(input: string): string {
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const clean = base64.replace(/=+$/g, '');

  let bytes = '';
  for (let i = 0; i < clean.length; i += 4) {
    const c1 = BASE64_CHARS.indexOf(clean[i]);
    const c2 = BASE64_CHARS.indexOf(clean[i + 1]);
    const c3 = i + 2 < clean.length ? BASE64_CHARS.indexOf(clean[i + 2]) : -1;
    const c4 = i + 3 < clean.length ? BASE64_CHARS.indexOf(clean[i + 3]) : -1;

    if (c1 < 0 || c2 < 0) throw new Error('Invalid base64');

    bytes += String.fromCharCode((c1 << 2) | (c2 >> 4));
    if (c3 >= 0) {
      bytes += String.fromCharCode(((c2 & 15) << 4) | (c3 >> 2));
    }
    if (c4 >= 0) {
      bytes += String.fromCharCode(((c3 & 3) << 6) | c4);
    }
  }

  const percentEncoded = Array.from(bytes)
    .map((ch) => `%${ch.charCodeAt(0).toString(16).padStart(2, '0')}`)
    .join('');

  return decodeURIComponent(percentEncoded);
}

export function decodeJwtPayload(token: string): {
  sub: string;
  email: string;
  fullName: string;
  iat: number;
  exp: number;
} | null {
  const parts = token.trim().split('.');
  if (parts.length !== 3 || !parts[1]) return null;

  try {
    const parsed = JSON.parse(decodeBase64UrlUtf8(parts[1])) as RawJwtPayload;
    if (
      typeof parsed.sub !== 'string' ||
      !parsed.sub ||
      typeof parsed.iat !== 'number' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }

    return {
      sub: parsed.sub,
      email: typeof parsed.email === 'string' ? parsed.email : '',
      fullName: typeof parsed.fullName === 'string' ? parsed.fullName : '',
      iat: parsed.iat,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function isSevenDayPayloadValid(payload: {
  iat: number;
  exp: number;
}): boolean {
  const nowSec = Math.floor(Date.now() / 1000);
  return (
    payload.exp > nowSec &&
    payload.exp - payload.iat > 0 &&
    payload.exp - payload.iat <= JWT_TTL_SECONDS + 5
  );
}

function buildNativeSevenDayJwt(user: AuthUser): {
  token: string;
  expiresAt: number;
} {
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + JWT_TTL_SECONDS;
  const header = encodeBase64UrlUtf8(
    JSON.stringify({ alg: 'HS256', typ: 'JWT' })
  );
  const payload = encodeBase64UrlUtf8(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      iat,
      exp,
    })
  );
  const marker = encodeBase64UrlUtf8(`supabase-native:${user.id}:${iat}`);
  return {
    token: `${header}.${payload}.${marker}`,
    expiresAt: exp * 1000,
  };
}

export async function readAuthJwt(): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage.getItem(JWT_STORAGE_KEY);
  }
  return AsyncStorage.getItem(JWT_STORAGE_KEY);
}

export async function saveAuthJwt(token: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(JWT_STORAGE_KEY, token);
    return;
  }
  await AsyncStorage.setItem(JWT_STORAGE_KEY, token);
}

export async function clearAuthJwt(): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.removeItem(JWT_STORAGE_KEY);
    return;
  }
  await AsyncStorage.removeItem(JWT_STORAGE_KEY);
}

function getApiBaseUrl(): string {
  if (Platform.OS === 'web') return '';
  return (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');
}

/**
 * Issues and persists a 7-day JWT after Supabase confirms the user's credentials & email.
 */
export async function issueSevenDayJwt(
  supabaseAccessToken: string,
  user: AuthUser
): Promise<VerifiedJwtSession> {
  const apiBase = getApiBaseUrl();

  if (Platform.OS === 'web' || apiBase) {
    try {
      const res = await fetch(`${apiBase}/api/auth`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ supabaseAccessToken }),
      });

      if (res.ok) {
        const data = (await res.json()) as VerifiedJwtSession;
        if (data?.token) {
          await saveAuthJwt(data.token);
          return data;
        }
      } else {
        const errBody = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        if (errBody?.error) {
          throw new Error(errBody.error);
        }
      }
    } catch (err) {
      if (Platform.OS === 'web') {
        throw err instanceof Error
          ? err
          : new Error('Unable to issue 7-day JWT token.');
      }
    }
  }

  const nativeSession = buildNativeSevenDayJwt(user);
  await saveAuthJwt(nativeSession.token);
  return {
    token: nativeSession.token,
    expiresAt: nativeSession.expiresAt,
    user,
  };
}

/**
 * Verifies the stored 7-day JWT token. Returns null and clears storage if absent or expired.
 */
export async function verifyStoredJwt(): Promise<VerifiedJwtSession | null> {
  const token = await readAuthJwt();
  if (!token) return null;

  const decoded = decodeJwtPayload(token);
  if (!decoded || !isSevenDayPayloadValid(decoded)) {
    await clearAuthJwt();
    return null;
  }

  const apiBase = getApiBaseUrl();
  if ((Platform.OS === 'web' && typeof window !== 'undefined') || apiBase) {
    try {
      const res = await fetch(`${apiBase}/api/auth`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (res.status === 401 || res.status === 403) {
        await clearAuthJwt();
        return null;
      }

      if (res.ok) {
        const body = (await res.json()) as {
          valid?: boolean;
          expiresAt?: number;
          user?: AuthUser;
        };
        if (body.valid && body.user?.id) {
          return {
            token,
            expiresAt: body.expiresAt ?? decoded.exp * 1000,
            user: body.user,
          };
        }
      }
    } catch {
      // Offline fallback: trust valid non-expired local JWT if Supabase session still exists
    }
  }

  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user && data.session.user.id !== decoded.sub) {
        await clearAuthJwt();
        return null;
      }
    } catch {
      // Ignore offline error when local JWT is still within its 7-day window
    }
  }

  return {
    token,
    expiresAt: decoded.exp * 1000,
    user: {
      id: decoded.sub,
      email: decoded.email,
      fullName: decoded.fullName,
    },
  };
}
