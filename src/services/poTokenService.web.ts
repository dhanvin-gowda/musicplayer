import type Innertube from 'youtubei.js';

import {
  POT_CACHE_TTL_MS,
  type PoTokenProvider,
  type PoTokenResult,
} from '@/services/poTokenShared';

export function getNativePoTokenProvider(
  _getInnertube?: () => Promise<Innertube>
): PoTokenProvider {
  return {
    async getSessionTokens(forceRefresh = false): Promise<PoTokenResult | null> {
      try {
        const res = await fetch(
          `/api/innertube-pot${forceRefresh ? '?force=1' : ''}`
        );
        if (!res.ok) return null;
        const data = (await res.json()) as {
          ok?: boolean;
          visitorData?: string;
          poToken?: string;
          expiresAtMs?: number;
          source?: PoTokenResult['source'];
        };
        if (!data.ok || !data.poToken) return null;
        return {
          visitorData: data.visitorData,
          poToken: data.poToken,
          expiresAtMs: data.expiresAtMs ?? Date.now() + POT_CACHE_TTL_MS,
          source: data.source ?? 'botguard',
        };
      } catch {
        return null;
      }
    },

    async getContentToken(
      videoId: string,
      forceRefresh = false
    ): Promise<PoTokenResult | null> {
      try {
        const res = await fetch(
          `/api/innertube-pot?videoId=${encodeURIComponent(videoId)}${forceRefresh ? '&force=1' : ''}`
        );
        if (!res.ok) return null;
        const data = (await res.json()) as {
          ok?: boolean;
          visitorData?: string;
          poToken?: string;
          expiresAtMs?: number;
          source?: PoTokenResult['source'];
        };
        if (!data.ok || !data.poToken) return null;
        return {
          visitorData: data.visitorData,
          poToken: data.poToken,
          expiresAtMs: data.expiresAtMs ?? Date.now() + POT_CACHE_TTL_MS,
          source: data.source ?? 'botguard',
        };
      } catch {
        return null;
      }
    },

    invalidate(): void {
      // Server route owns cache on Web
    },
  };
}
