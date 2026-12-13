import {
  BotGuardClient,
  getChallenge,
} from 'bgutils-js/botguard';
import {
  buildURL,
  getHeaders,
} from 'bgutils-js/utils';
import type {
  IntegrityTokenData,
  WebPoSignalOutput,
} from 'bgutils-js/shared-types';
import {
  createColdStartToken,
  WebPoMinter,
} from 'bgutils-js/webpo';
import type Innertube from 'youtubei.js';

import { fetchWithTimeout, withTimeout } from '@/services/asyncHelpers';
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

interface MinterSession {
  visitorData: string;
  minter: WebPoMinter;
  expiresAtMs: number;
}

const CONTENT_CACHE_LIMIT = 100;
const contentTokenCache = new Map<string, PoTokenResult>();

let cachedSession: MinterSession | null = null;
let cachedSessionToken: PoTokenResult | null = null;
let initPromise: Promise<MinterSession | null> | null = null;

function loadJsdomConstructor(): (new (html: string, options?: Record<string, unknown>) => {
  window: Record<string, unknown> & {
    document: unknown;
    navigator: unknown;
  };
}) | null {
  try {
    const proc = globalThis.process as unknown as {
      getBuiltinModule?: (id: string) => {
        createRequire?: (filename: string) => (id: string) => { JSDOM?: unknown };
      } | undefined;
      cwd?: () => string;
    };
    const nodeModule = proc?.getBuiltinModule?.('node:module');
    const req = nodeModule?.createRequire?.(
      `${proc?.cwd?.() ?? '.'}/package.json`
    );
    const loaded = req?.('jsdom');
    if (typeof loaded?.JSDOM === 'function') {
      return loaded.JSDOM as ReturnType<typeof loadJsdomConstructor>;
    }
  } catch {
    // Fall back to lightweight global shim if JSDOM is unavailable
  }
  return null;
}

function ensureServerDom(): void {
  const g = globalThis as Record<string, unknown>;
  if (g.window && g.document) {
    return;
  }

  const JsdomCtor = loadJsdomConstructor();
  if (!JsdomCtor) {
    return;
  }

  const dom = new JsdomCtor('<!doctype html><html><body></body></html>', {
    url: 'https://www.youtube.com/',
    pretendToBeVisual: true,
  });

  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
  });

  if (!g.navigator) {
    Object.defineProperty(globalThis, 'navigator', {
      value: dom.window.navigator,
      configurable: true,
    });
  }
}

async function resolveVisitorData(yt: Innertube): Promise<string> {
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
    // Ignore visitorData lookup error
  }

  return '';
}

async function createServerMinter(
  getInnertube: () => Promise<Innertube>
): Promise<MinterSession | null> {
  try {
    ensureServerDom();
    const yt = await getInnertube();
    const visitorData = await resolveVisitorData(yt);

    let program: string | undefined;
    let globalName: string | undefined;
    let interpreterJavascript: string | undefined;
    const useYouTubeAPI = false;

    try {
      const waaChallenge = await withTimeout(
        getChallenge({
          requestKey: YT_WEB_REQUEST_KEY,
          fetchFunction: boundedFetch,
          useYouTubeAPI: false,
        }),
        POT_NETWORK_TIMEOUT_MS
      );
      if (waaChallenge) {
        program = waaChallenge.program;
        globalName = waaChallenge.globalName;
        interpreterJavascript =
          waaChallenge.interpreterJavascript
            ?.privateDoNotAccessOrElseSafeScriptWrappedValue;

        if (
          !interpreterJavascript &&
          waaChallenge.interpreterUrl
            ?.privateDoNotAccessOrElseTrustedResourceUrlWrappedValue
        ) {
          const rawUrl =
            waaChallenge.interpreterUrl
              .privateDoNotAccessOrElseTrustedResourceUrlWrappedValue;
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

    new Function(interpreterJavascript)();

    const bgClient = await BotGuardClient.create({
      globalObject: globalThis,
      globalName,
      program,
    });

    const webPoSignalOutput: WebPoSignalOutput = [];
    const botguardResponse = await bgClient.snapshot({ webPoSignalOutput });

    const integrityRes = await boundedFetch(
      buildURL('GenerateIT', useYouTubeAPI),
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify([YT_WEB_REQUEST_KEY, botguardResponse]),
      }
    );

    if (!integrityRes.ok) {
      return null;
    }

    const integrityJson = (await integrityRes.json()) as [
      string?,
      number?,
      number?,
      string?,
    ];
    const integrityData: IntegrityTokenData = {
      integrityToken: integrityJson[0],
      estimatedTtlSecs: integrityJson[1],
      mintRefreshThreshold: integrityJson[2],
      websafeFallbackToken: integrityJson[3],
    };

    const minter = await WebPoMinter.create(integrityData, webPoSignalOutput);
    const ttlMs =
      integrityData.estimatedTtlSecs && integrityData.estimatedTtlSecs > 120
        ? Math.min(MINTER_TTL_MS, (integrityData.estimatedTtlSecs - 60) * 1000)
        : MINTER_TTL_MS;

    return {
      visitorData,
      minter,
      expiresAtMs: Date.now() + ttlMs,
    };
  } catch {
    return null;
  }
}

async function getOrCreateSession(
  getInnertube: () => Promise<Innertube>,
  forceRefresh = false
): Promise<MinterSession | null> {
  if (!forceRefresh && cachedSession && cachedSession.expiresAtMs > Date.now()) {
    return cachedSession;
  }

  if (forceRefresh) {
    cachedSession = null;
    cachedSessionToken = null;
    initPromise = null;
  }

  if (!initPromise) {
    initPromise = createServerMinter(getInnertube)
      .then((session) => {
        cachedSession = session;
        initPromise = null;
        return session;
      })
      .catch(() => {
        initPromise = null;
        return null;
      });
  }

  return initPromise;
}

function getEnvStaticTokens(): PoTokenResult | null {
  const poToken =
    process.env.YOUTUBE_PO_TOKEN?.trim() ||
    process.env.EXPO_PUBLIC_YOUTUBE_PO_TOKEN?.trim();
  if (!poToken) return null;

  const visitorData =
    process.env.YOUTUBE_VISITOR_DATA?.trim() ||
    process.env.EXPO_PUBLIC_YOUTUBE_VISITOR_DATA?.trim();

  return {
    poToken,
    visitorData,
    expiresAtMs: Date.now() + POT_CACHE_TTL_MS,
    source: 'env',
  };
}

function cacheContentToken(videoId: string, result: PoTokenResult): void {
  if (contentTokenCache.size >= CONTENT_CACHE_LIMIT) {
    const oldest = contentTokenCache.keys().next().value;
    if (oldest) contentTokenCache.delete(oldest);
  }
  contentTokenCache.set(videoId, result);
}

export function getServerPoTokenProvider(
  getInnertube: () => Promise<Innertube>
): PoTokenProvider {
  return {
    async getSessionTokens(forceRefresh = false): Promise<PoTokenResult | null> {
      const staticEnv = getEnvStaticTokens();
      if (staticEnv && !forceRefresh) return staticEnv;

      if (
        !forceRefresh &&
        cachedSessionToken &&
        cachedSessionToken.expiresAtMs > Date.now()
      ) {
        return cachedSessionToken;
      }

      const yt = await getInnertube().catch(() => null);
      const fallbackVisitor = yt?.session?.context?.client?.visitorData ?? '';

      const externalUrl =
        process.env.POT_PROVIDER_URL?.trim() ||
        process.env.EXPO_PUBLIC_POT_PROVIDER_URL?.trim();
      if (externalUrl && fallbackVisitor) {
        const externalToken = await fetchExternalPoToken(
          externalUrl,
          fallbackVisitor,
          fallbackVisitor
        );
        if (externalToken) {
          const result: PoTokenResult = {
            visitorData: fallbackVisitor,
            poToken: externalToken,
            expiresAtMs: Date.now() + POT_CACHE_TTL_MS,
            source: 'external',
          };
          cachedSessionToken = result;
          return result;
        }
      }

      const session = await getOrCreateSession(getInnertube, forceRefresh);
      const binding = session?.visitorData || fallbackVisitor;
      if (session && binding) {
        try {
          const poToken = await session.minter.mintAsWebsafeString(binding);
          const result: PoTokenResult = {
            visitorData: binding,
            poToken,
            expiresAtMs: Date.now() + POT_CACHE_TTL_MS,
            source: 'botguard',
          };
          cachedSessionToken = result;
          return result;
        } catch {
          // Fall through to cold start token if minter callback fails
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

      const staticEnv = getEnvStaticTokens();
      if (staticEnv && !forceRefresh) return staticEnv;

      if (!forceRefresh) {
        const cached = contentTokenCache.get(cleanId);
        if (cached && cached.expiresAtMs > Date.now()) {
          return cached;
        }
      } else {
        contentTokenCache.delete(cleanId);
      }

      const externalUrl =
        process.env.POT_PROVIDER_URL?.trim() ||
        process.env.EXPO_PUBLIC_POT_PROVIDER_URL?.trim();
      const yt = await getInnertube().catch(() => null);
      const fallbackVisitor = yt?.session?.context?.client?.visitorData;

      if (externalUrl) {
        const externalToken = await fetchExternalPoToken(
          externalUrl,
          cleanId,
          fallbackVisitor
        );
        if (externalToken) {
          const result: PoTokenResult = {
            visitorData: fallbackVisitor,
            poToken: externalToken,
            expiresAtMs: Date.now() + POT_CACHE_TTL_MS,
            source: 'external',
          };
          cacheContentToken(cleanId, result);
          return result;
        }
      }

      const session = await getOrCreateSession(getInnertube, forceRefresh);
      if (session) {
        try {
          const poToken = await session.minter.mintAsWebsafeString(cleanId);
          const result: PoTokenResult = {
            visitorData: session.visitorData || fallbackVisitor,
            poToken,
            expiresAtMs: Date.now() + POT_CACHE_TTL_MS,
            source: 'botguard',
          };
          cacheContentToken(cleanId, result);
          return result;
        } catch {
          // Fall through to cold start token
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
        cachedSession = null;
        cachedSessionToken = null;
      }
    },
  };
}
