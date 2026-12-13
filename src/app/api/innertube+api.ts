import type Innertube from 'youtubei.js';

import {
  buildLocalSuggestions,
  type SearchFilter,
  type SearchSuggestionResponse,
} from '@/services/innertube-parser';
import {
  InnerTubeSearchEngine,
  normalizeSearchFilter,
} from '@/services/innertube-search-shared';
import { isBotBlockedError } from '@/services/poTokenShared';
import { getServerPoTokenProvider } from '@/services/serverPoToken';

interface CachedSearchEntry {
  response: SearchSuggestionResponse;
  expiresAtMs: number;
}

const SERVER_CACHE_TTL_MS = 10 * 60 * 1000;
const SERVER_CACHE_LIMIT = 150;

const serverSearchCache = new Map<string, CachedSearchEntry>();
const inFlightServerSearches = new Map<string, Promise<SearchSuggestionResponse>>();
const searchEngine = new InnerTubeSearchEngine();

let serverInnertubePromise: Promise<Innertube> | null = null;

function getServerInnertube(): Promise<Innertube> {
  if (!serverInnertubePromise) {
    // Guard Metro's import.meta.url shim when executing in Expo Server API routes
    const g = globalThis as Record<string, unknown>;
    if (!g.__ExpoImportMetaRegistry) {
      g.__ExpoImportMetaRegistry = { url: '' };
    }

    serverInnertubePromise = import('youtubei.js')
      .then((mod) => {
        mod.Log.setLevel(mod.Log.Level.ERROR);
        return mod.Innertube.create({
          lang: 'en',
          location: 'US',
          retrieve_player: false,
          retrieve_innertube_config: false,
          generate_session_locally: true,
          enable_session_cache: false,
        });
      })
      .catch((err) => {
        serverInnertubePromise = null;
        throw err;
      });
  }
  return serverInnertubePromise;
}

// Warmed explicitly via GET /api/innertube?warm=1 or on first search request

const serverPoProvider = getServerPoTokenProvider(getServerInnertube);

async function applyServerSessionPo(
  yt: Innertube,
  forceRefresh = false
): Promise<boolean> {
  const tokens = await serverPoProvider.getSessionTokens(forceRefresh);
  if (!tokens?.poToken) return false;
  if (tokens.visitorData && yt.session?.context?.client) {
    yt.session.context.client.visitorData = tokens.visitorData;
  }
  if (yt.session) {
    yt.session.po_token = tokens.poToken;
  }
  return true;
}

function getCachedSearch(key: string): SearchSuggestionResponse | null {
  const entry = serverSearchCache.get(key);
  if (!entry) return null;
  if (entry.expiresAtMs <= Date.now()) {
    serverSearchCache.delete(key);
    return null;
  }
  return entry.response;
}

function setCachedSearch(key: string, response: SearchSuggestionResponse): void {
  if (response.source !== 'innertube') return;
  if (response.querySuggestions.length === 0 && response.items.length === 0) return;

  if (serverSearchCache.size >= SERVER_CACHE_LIMIT) {
    const oldest = serverSearchCache.keys().next().value;
    if (oldest) serverSearchCache.delete(oldest);
  }
  serverSearchCache.set(key, {
    response,
    expiresAtMs: Date.now() + SERVER_CACHE_TTL_MS,
  });
}

async function executeServerSearch(
  query: string,
  mode: 'suggest' | 'search',
  filter: SearchFilter
): Promise<SearchSuggestionResponse> {
  const yt = await getServerInnertube();

  const runOnce = () =>
    mode === 'suggest'
      ? searchEngine.runSuggest(yt, query)
      : searchEngine.runSearch(yt, query, filter);

  try {
    const parsed = await runOnce();
    if (parsed.querySuggestions.length === 0 && parsed.items.length === 0) {
      const applied = await applyServerSessionPo(yt, false);
      if (applied) {
        return await runOnce();
      }
    }
    return parsed;
  } catch (err) {
    if (isBotBlockedError(err)) {
      const applied = await applyServerSessionPo(yt, true);
      if (applied) {
        return await runOnce();
      }
    }
    throw err;
  }
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (url.searchParams.get('warm') === '1') {
    void getServerInnertube().catch(() => {});
    return Response.json({ ok: true });
  }
  const continuation = url.searchParams.get('continuation')?.trim() ?? '';

  if (continuation) {
    try {
      const next = await searchEngine.runContinuation(continuation);
      if (!next) {
        return Response.json({
          querySuggestions: [],
          items: [],
          hasMore: false,
          continuationToken: null,
          source: 'innertube',
        });
      }
      return Response.json(next);
    } catch {
      return Response.json({
        querySuggestions: [],
        items: [],
        hasMore: false,
        continuationToken: null,
        source: 'innertube',
      });
    }
  }

  const query = url.searchParams.get('q')?.trim() ?? '';
  const mode = url.searchParams.get('mode') === 'search' ? 'search' : 'suggest';
  const filter = normalizeSearchFilter(url.searchParams.get('filter'));

  if (!query) {
    return Response.json({
      querySuggestions: [],
      items: [],
      similarItems: [],
      filter,
      hasMore: false,
      continuationToken: null,
      source: 'local',
    });
  }

  const cacheKey = `${mode}:${filter}:${query.toLowerCase()}`;
  const cached = getCachedSearch(cacheKey);
  if (cached) {
    return Response.json(cached);
  }

  let pending = inFlightServerSearches.get(cacheKey);
  if (!pending) {
    pending = executeServerSearch(query, mode, filter)
      .then((res) => {
        setCachedSearch(cacheKey, res);
        return res;
      })
      .finally(() => {
        inFlightServerSearches.delete(cacheKey);
      });
    inFlightServerSearches.set(cacheKey, pending);
  }

  try {
    const parsed = await pending;
    return Response.json(parsed);
  } catch {
    return Response.json(buildLocalSuggestions(query));
  }
}
