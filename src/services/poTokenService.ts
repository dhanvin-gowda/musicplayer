import { getChallenge } from 'bgutils-js/botguard';
import { buildURL, getHeaders } from 'bgutils-js/utils';
import { createColdStartToken } from 'bgutils-js/webpo';
import Constants from 'expo-constants';
import type Innertube from 'youtubei.js';

import { fetchWithTimeout, withTimeout } from '@/services/asyncHelpers';
import { poTokenBridge } from '@/services/poTokenBridge';
import {
  fetchExternalPoToken,
  MINTER_TTL_MS,
  POT_CACHE_TTL_MS,
  YT_WEB_REQUEST_KEY,
  type PoTokenProvider,
  type PoTokenResult,
} from '@/services/poTokenShared';

const POT_NETWORK_TIMEOUT_MS = 6000;
const boundedFetch = (input: RequestInfo | URL, init?: RequestInit) =>
  fetchWithTimeout(input, init, POT_NETWORK_TIMEOUT_MS);

interface NativeMinterState {
  visitorData: string;
  expiresAtMs: number;
}

const CONTENT_CACHE_LIMIT = 80;
const contentTokenCache = new Map<string, PoTokenResult>();

let minterState: NativeMinterState | null = null;
let sessionTokenCache: PoTokenResult | null = null;
let initMinterPromise: Promise<NativeMinterState | null> | null = null;

function getNativeEnvOverrides(): {
  poToken?: string;
  visitorData?: string;
  providerUrl?: string;
} {
  const extra = Constants.expoConfig?.extra as
    | { potProviderUrl?: string }
    | undefined;
  return {
    poToken: process.env.EXPO_PUBLIC_YOUTUBE_PO_TOKEN?.trim() || undefined,
    visitorData: process.env.EXPO_PUBLIC_YOUTUBE_VISITOR_DATA?.trim() || undefined,
    providerUrl:
      extra?.potProviderUrl?.trim() ||
      process.env.EXPO_PUBLIC_POT_PROVIDER_URL?.trim() ||
      undefined,
  };
}

async function resolveNativeVisitorData(yt: Innertube): Promise<string> {
  const existing = yt.session?.context?.client?.visitorData;
  if (typeof existing === 'string' && existing.trim().length > 0) {
    return existing.trim();
  }

  try {
    const res = await boundedFetch(
      `https://www.youtube.com/youtubei/v1/visitor_id?key=${encodeURIComponent(yt.session.api_key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ context: yt.session.context }),
      }
    );
    if (res.ok) {
      const json = (await res.json()) as { responseContext?: { visitorData?: string } };
      const vd = json.responseContext?.visitorData?.trim();
      if (vd) {
        if (yt.session?.context?.client) {
          yt.session.context.client.visitorData = vd;
        }
        return vd;
      }
    }
  } catch {
    // Fall back to getBasicInfo visitorData check
  }

  try {
    await withTimeout(yt.getBasicInfo('dQw4w9WgXcQ', { client: 'WEB' }), POT_NETWORK_TIMEOUT_MS);
    const fetched = yt.session?.context?.client?.visitorData;
    if (typeof fetched === 'string' && fetched.trim().length > 0) {
      return fetched.trim();
    }
  } catch {
    // Ignore visitor fetch failure
  }

  return '';
}

async function initNativeBotGuardMinter(
  getInnertube: () => Promise<Innertube>
): Promise<NativeMinterState | null> {
  try {
    const yt = await getInnertube();
    const visitorData = await resolveNativeVisitorData(yt);

    let program: string | undefined;
    let globalName: string | undefined;
    let interpreterJavascript: string | undefined;
    const useYouTubeAPI = false;

    try {
      const waa = await withTimeout(
        getChallenge({
          requestKey: YT_WEB_REQUEST_KEY,
          fetchFunction: boundedFetch,
          useYouTubeAPI: false,
        }),
        POT_NETWORK_TIMEOUT_MS
      );
      if (waa) {
        program = waa.program;
        globalName = waa.globalName;
        interpreterJavascript =
          waa.interpreterJavascript?.privateDoNotAccessOrElseSafeScriptWrappedValue;

        if (
          !interpreterJavascript &&
          waa.interpreterUrl?.privateDoNotAccessOrElseTrustedResourceUrlWrappedValue
        ) {
          const rawUrl =
            waa.interpreterUrl.privateDoNotAccessOrElseTrustedResourceUrlWrappedValue;
          const fullUrl = rawUrl.startsWith('http') ? rawUrl : `https:${rawUrl}`;
          const jsRes = await boundedFetch(fullUrl);
          if (jsRes.ok) {
            interpreterJavascript = await jsRes.text();
          }
        }
      }
    } catch {
      // Fallback to InnerTube attestation challenge below
    }

    if (!program || !globalName || !interpreterJavascript) {
      try {
        const challengeRes = await withTimeout(
          yt.getAttestationChallenge('ENGAGEMENT_TYPE_UNBOUND'),
          POT_NETWORK_TIMEOUT_MS
        );
        const bg = challengeRes?.bg_challenge;
        if (bg?.program && bg?.global_name) {
          program = bg.program;
          globalName = bg.global_name;
          const scriptUrl =
            bg.interpreter_url
              ?.private_do_not_access_or_else_trusted_resource_url_wrapped_value;

          if (scriptUrl) {
            const fullUrl = scriptUrl.startsWith('http')
              ? scriptUrl
              : `https:${scriptUrl}`;
            const jsRes = await boundedFetch(fullUrl);
            if (jsRes.ok) {
              interpreterJavascript = await jsRes.text();
            }
          }
        }
      } catch {
        // Unable to fetch challenge
      }
    }

    if (!program || !globalName || !interpreterJavascript) {
      return null;
    }

    const botguardResponse = await poTokenBridge.initBotGuardAndSnapshot({
      program,
      globalName,
      interpreterJavascript,
    });
    if (!botguardResponse) return null;

    const integrityRes = await boundedFetch(
      buildURL('GenerateIT', useYouTubeAPI),
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify([YT_WEB_REQUEST_KEY, botguardResponse]),
      }
    );
    if (!integrityRes.ok) return null;

    const integrityJson = (await integrityRes.json()) as [
      string?,
      number?,
      number?,
      string?,
    ];
    const integrityToken = integrityJson[0];
    const estimatedTtlSecs = integrityJson[1];
    if (!integrityToken) return null;

    const ready = await poTokenBridge.initMinter(integrityToken);
    if (!ready) return null;

    const ttlMs =
      estimatedTtlSecs && estimatedTtlSecs > 120
        ? Math.min(MINTER_TTL_MS, (estimatedTtlSecs - 60) * 1000)
        : MINTER_TTL_MS;

    return {
      visitorData,
      expiresAtMs: Date.now() + ttlMs,
    };
  } catch {
    return null;
  }
}

async function ensureNativeMinter(
  getInnertube: () => Promise<Innertube>,
  forceRefresh = false
): Promise<NativeMinterState | null> {
  if (!forceRefresh && minterState && minterState.expiresAtMs > Date.now()) {
    return minterState;
  }

  if (forceRefresh) {
    minterState = null;
    sessionTokenCache = null;
    initMinterPromise = null;
  }

  if (!initMinterPromise) {
    initMinterPromise = initNativeBotGuardMinter(getInnertube)
      .then((state) => {
        minterState = state;
        initMinterPromise = null;
        return state;
      })
      .catch(() => {
        initMinterPromise = null;
        return null;
      });
  }

  return initMinterPromise;
}

function cacheContent(videoId: string, result: PoTokenResult): void {
  if (contentTokenCache.size >= CONTENT_CACHE_LIMIT) {
    const oldest = contentTokenCache.keys().next().value;
    if (oldest) contentTokenCache.delete(oldest);
  }
  contentTokenCache.set(videoId, result);
}

export function getNativePoTokenProvider(
  getInnertube: () => Promise<Innertube>
): PoTokenProvider {
  return {
    async getSessionTokens(forceRefresh = false): Promise<PoTokenResult | null> {
      const overrides = getNativeEnvOverrides();
      if (overrides.poToken && !forceRefresh) {
        return {
          poToken: overrides.poToken,
          visitorData: overrides.visitorData,
          expiresAtMs: Date.now() + POT_CACHE_TTL_MS,
          source: 'env',
        };
      }

      if (
        !forceRefresh &&
        sessionTokenCache &&
        sessionTokenCache.expiresAtMs > Date.now()
      ) {
        return sessionTokenCache;
      }

      const yt = await getInnertube().catch(() => null);
      const fallbackVisitor =
        overrides.visitorData || yt?.session?.context?.client?.visitorData || '';

      if (overrides.providerUrl && fallbackVisitor) {
        const external = await fetchExternalPoToken(
          overrides.providerUrl,
          fallbackVisitor,
          fallbackVisitor
        );
        if (external) {
          const res: PoTokenResult = {
            visitorData: fallbackVisitor,
            poToken: external,
            expiresAtMs: Date.now() + POT_CACHE_TTL_MS,
            source: 'external',
          };
          sessionTokenCache = res;
          return res;
        }
      }

      const state = await ensureNativeMinter(getInnertube, forceRefresh);
      const binding = state?.visitorData || fallbackVisitor;
      if (state && binding) {
        try {
          const poToken = await poTokenBridge.mint(binding);
          if (poToken) {
            const res: PoTokenResult = {
              visitorData: binding,
              poToken,
              expiresAtMs: Date.now() + POT_CACHE_TTL_MS,
              source: 'botguard',
            };
            sessionTokenCache = res;
            return res;
          }
        } catch {
          // Fall back to cold start token below
        }
      }

      if (binding) {
        return {
          visitorData: binding,
          poToken: createColdStartToken(binding),
          expiresAtMs: Date.now() + 5 * 60 * 1000,
          source: 'cold-start',
        };
      }

      return null;
    },

    async getContentToken(
      videoId: string,
      forceRefresh = false
    ): Promise<PoTokenResult | null> {
      const cleanId = videoId.trim();
      if (!cleanId) return null;

      const overrides = getNativeEnvOverrides();
      if (overrides.poToken && !forceRefresh) {
        return {
          poToken: overrides.poToken,
          visitorData: overrides.visitorData,
          expiresAtMs: Date.now() + POT_CACHE_TTL_MS,
          source: 'env',
        };
      }

      if (!forceRefresh) {
        const cached = contentTokenCache.get(cleanId);
        if (cached && cached.expiresAtMs > Date.now()) {
          return cached;
        }
      } else {
        contentTokenCache.delete(cleanId);
      }

      const yt = await getInnertube().catch(() => null);
      const fallbackVisitor =
        overrides.visitorData || yt?.session?.context?.client?.visitorData;

      if (overrides.providerUrl) {
        const external = await fetchExternalPoToken(
          overrides.providerUrl,
          cleanId,
          fallbackVisitor
        );
        if (external) {
          const res: PoTokenResult = {
            visitorData: fallbackVisitor,
            poToken: external,
            expiresAtMs: Date.now() + POT_CACHE_TTL_MS,
            source: 'external',
          };
          cacheContent(cleanId, res);
          return res;
        }
      }

      const state = await ensureNativeMinter(getInnertube, forceRefresh);
      if (state) {
        try {
          const poToken = await poTokenBridge.mint(cleanId);
          if (poToken) {
            const res: PoTokenResult = {
              visitorData: state.visitorData || fallbackVisitor,
              poToken,
              expiresAtMs: Date.now() + POT_CACHE_TTL_MS,
              source: 'botguard',
            };
            cacheContent(cleanId, res);
            return res;
          }
        } catch {
          // Fall back to cold start token below
        }
      }

      return {
        visitorData: fallbackVisitor,
        poToken: createColdStartToken(cleanId),
        expiresAtMs: Date.now() + 5 * 60 * 1000,
        source: 'cold-start',
      };
    },

    invalidate(videoId?: string): void {
      if (videoId) {
        contentTokenCache.delete(videoId.trim());
      } else {
        contentTokenCache.clear();
        minterState = null;
        sessionTokenCache = null;
      }
    },
  };
}
