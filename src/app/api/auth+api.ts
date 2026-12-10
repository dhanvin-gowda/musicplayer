import { createClient } from '@supabase/supabase-js';

export const JWT_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

export interface AuthJwtPayload {
  sub: string;
  email: string;
  fullName: string;
  iat: number;
  exp: number;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const binary = atob(normalized + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function strToBase64Url(input: string): string {
  return bytesToBase64Url(textEncoder.encode(input));
}

function base64UrlToStr(input: string): string {
  return textDecoder.decode(base64UrlToBytes(input));
}

async function getHmacKey(usage: ('sign' | 'verify')[]): Promise<CryptoKey> {
  const configured = process.env.JWT_SECRET?.trim();
  let secretBytes: Uint8Array;

  if (configured) {
    secretBytes = textEncoder.encode(configured);
  } else {
    const fallbackSeed =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
      process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
      'musicplayer-local-dev-secret';

    const digest = await globalThis.crypto.subtle.digest(
      'SHA-256',
      textEncoder.encode(`musicplayer-jwt-v1::${fallbackSeed}`)
    );
    secretBytes = new Uint8Array(digest);
  }

  return globalThis.crypto.subtle.importKey(
    'raw',
    secretBytes.buffer as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    usage
  );
}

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

export async function signSevenDayJwt(user: {
  id: string;
  email: string;
  fullName: string;
}): Promise<{ token: string; payload: AuthJwtPayload }> {
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + JWT_TTL_SECONDS;
  const payload: AuthJwtPayload = {
    sub: user.id,
    email: user.email,
    fullName: user.fullName,
    iat,
    exp,
  };

  const encodedHeader = strToBase64Url(
    JSON.stringify({ alg: 'HS256', typ: 'JWT' })
  );
  const encodedPayload = strToBase64Url(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const key = await getHmacKey(['sign']);
  const sigBuffer = await globalThis.crypto.subtle.sign(
    'HMAC',
    key,
    textEncoder.encode(signingInput)
  );

  return {
    token: `${signingInput}.${bytesToBase64Url(new Uint8Array(sigBuffer))}`,
    payload,
  };
}

export async function verifySevenDayJwt(
  token: string
): Promise<AuthJwtPayload | null> {
  const parts = token.trim().split('.');
  if (parts.length !== 3) return null;

  const [encodedHeader, encodedPayload, encodedSig] = parts;
  if (!encodedHeader || !encodedPayload || !encodedSig) return null;

  try {
    const header = JSON.parse(base64UrlToStr(encodedHeader)) as {
      alg?: string;
      typ?: string;
    };
    if (header.alg !== 'HS256' || header.typ !== 'JWT') {
      return null;
    }

    const key = await getHmacKey(['verify']);
    const sigBytes = base64UrlToBytes(encodedSig);
    const validSig = await globalThis.crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes.buffer as ArrayBuffer,
      textEncoder.encode(`${encodedHeader}.${encodedPayload}`)
    );

    if (!validSig) {
      return null;
    }

    const payload = JSON.parse(
      base64UrlToStr(encodedPayload)
    ) as Partial<AuthJwtPayload>;

    if (
      typeof payload.sub !== 'string' ||
      !payload.sub ||
      typeof payload.iat !== 'number' ||
      typeof payload.exp !== 'number'
    ) {
      return null;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.exp <= nowSec || payload.exp - payload.iat > JWT_TTL_SECONDS + 5) {
      return null;
    }

    return {
      sub: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : '',
      fullName: typeof payload.fullName === 'string' ? payload.fullName : '',
      iat: payload.iat,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json().catch(() => null)) as {
      supabaseAccessToken?: string;
    } | null;

    const accessToken = body?.supabaseAccessToken?.trim();
    if (!accessToken) {
      return Response.json(
        { error: 'Missing Supabase access token.' },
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

    const { data, error } = await supabase.auth.getUser(accessToken);
    if (error || !data.user) {
      return Response.json(
        { error: error?.message || 'Unable to verify Supabase user session.' },
        { status: 401 }
      );
    }

    const fullName =
      typeof data.user.user_metadata?.full_name === 'string'
        ? data.user.user_metadata.full_name
        : '';

    const { token, payload } = await signSevenDayJwt({
      id: data.user.id,
      email: data.user.email ?? '',
      fullName,
    });

    return Response.json({
      token,
      expiresAt: payload.exp * 1000,
      user: {
        id: payload.sub,
        email: payload.email,
        fullName: payload.fullName,
      },
    });
  } catch {
    return Response.json(
      { error: 'Failed to issue authentication JWT.' },
      { status: 500 }
    );
  }
}

export async function GET(request: Request): Promise<Response> {
  const authHeader = request.headers.get('authorization') ?? '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim() ?? '';

  if (!token) {
    return Response.json(
      { valid: false, error: 'Missing Bearer token.' },
      { status: 401 }
    );
  }

  const payload = await verifySevenDayJwt(token);
  if (!payload) {
    return Response.json(
      { valid: false, error: 'JWT token is invalid or expired.' },
      { status: 401 }
    );
  }

  return Response.json({
    valid: true,
    expiresAt: payload.exp * 1000,
    user: {
      id: payload.sub,
      email: payload.email,
      fullName: payload.fullName,
    },
  });
}
