export const YT_WEB_REQUEST_KEY = 'O43z0dpjhgX20SCx4KAo';
export const POT_CACHE_TTL_MS = 45 * 60 * 1000;
export const MINTER_TTL_MS = 11 * 60 * 60 * 1000;

export type PoTokenSource = 'botguard' | 'external' | 'env' | 'cold-start';

export interface PoTokenResult {
  visitorData?: string;
  poToken: string;
  expiresAtMs: number;
  source: PoTokenSource;
}

export interface PoTokenProvider {
  getSessionTokens: (forceRefresh?: boolean) => Promise<PoTokenResult | null>;
  getContentToken: (
    videoId: string,
    forceRefresh?: boolean
  ) => Promise<PoTokenResult | null>;
  invalidate: (videoId?: string) => void;
}

export function isBotBlockedPlayability(
  status?: string,
  reason?: string
): boolean {
  const normStatus = (status ?? '').toUpperCase();
  if (
    normStatus === 'LOGIN_REQUIRED' ||
    normStatus === 'UNPLAYABLE' ||
    normStatus === 'ERROR'
  ) {
    return true;
  }

  const normReason = (reason ?? '').toLowerCase();
  if (
    normReason.includes('not a bot') ||
    normReason.includes('confirm you') ||
    normReason.includes('sign in') ||
    normReason.includes('po token') ||
    normReason.includes('unusual traffic')
  ) {
    return true;
  }

  return false;
}

export function isBotBlockedError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    msg.includes('403') ||
    msg.includes('429') ||
    msg.includes('login_required') ||
    msg.includes('not a bot') ||
    msg.includes('sign in') ||
    msg.includes('po token') ||
    msg.includes('botguard') ||
    msg.includes('attestation')
  );
}

/**
 * Ensures non-SABR googlevideo.com stream URLs carry the `pot` query parameter
 * required for media playback when PO attestation is active.
 */
export function attachPoTokenToStreamUrl(
  rawUrl: string,
  poToken?: string
): string {
  if (!rawUrl || !poToken) return rawUrl;

  try {
    const parsed = new URL(rawUrl);
    if (parsed.searchParams.get('sabr') === '1') {
      return rawUrl;
    }
    if (!parsed.searchParams.get('pot')) {
      parsed.searchParams.set('pot', poToken);
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export async function fetchExternalPoToken(
  providerBaseUrl: string,
  contentBinding: string,
  visitorData?: string,
  signal?: AbortSignal
): Promise<string | null> {
  const cleanBase = providerBaseUrl.replace(/\/+$/, '');
  if (!cleanBase || !contentBinding) return null;

  try {
    const res = await fetch(`${cleanBase}/get_pot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content_binding: contentBinding,
        visitor_data: visitorData,
      }),
      signal,
    });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      po_token?: string;
      poToken?: string;
      token?: string;
    };
    const token = data.po_token ?? data.poToken ?? data.token;
    return typeof token === 'string' && token.trim().length > 0
      ? token.trim()
      : null;
  } catch {
    return null;
  }
}
