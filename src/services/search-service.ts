import { Platform } from 'react-native';
import type Innertube from 'youtubei.js';

import {
  buildLocalSuggestions,
  type SearchFilter,
  type SearchSuggestionResponse,
} from '@/services/innertube-parser';
import { InnerTubeSearchEngine } from '@/services/innertube-search-shared';
import { getNativePoTokenProvider } from '@/services/poTokenService';
import { isBotBlockedError } from '@/services/poTokenShared';
import {
  getCachedSearchPage,
  getCachedTypeahead,
  mergeTypeaheadWithSearchRows,
  runSharedInFlightSearch,
  setCachedSearchPage,
  setCachedTypeahead,
} from '@/services/search-cache-shared';

export type {
  SearchFilter,
  SearchSuggestionItem,
  SearchSuggestionResponse,
  SuggestionKind,
} from '@/services/innertube-parser';

export type SearchMode = 'suggest' | 'search';

const searchEngine = new InnerTubeSearchEngine();
let nativeInnertubePromise: Promise<Innertube> | null = null;

async function getNativeInnertube(): Promise<Innertube> {
  if (!nativeInnertubePromise) {
    nativeInnertubePromise = import('youtubei.js')
      .then((mod) => {
        mod.Log.setLevel(mod.Log.Level.ERROR);
        return mod.default.create({
          lang: 'en',
          location: 'US',
          retrieve_player: false,
          retrieve_innertube_config: false,
          generate_session_locally: true,
          enable_session_cache: false,
        });
      })
      .catch((err) => {
        nativeInnertubePromise = null;
        throw err;
      });
  }
  return nativeInnertubePromise;
}

export function warmSearchEngine(): void {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      void fetch('/api/innertube?warm=1').catch(() => {});
    }
    return;
  }
  void getNativeInnertube().catch(() => {});
}

const nativeSearchPoProvider = getNativePoTokenProvider(getNativeInnertube);

async function applyNativeSearchPo(
  yt: Innertube,
  forceRefresh = false
): Promise<boolean> {
  const tokens = await nativeSearchPoProvider.getSessionTokens(forceRefresh);
  if (!tokens?.poToken) return false;
  if (tokens.visitorData && yt.session?.context?.client) {
    yt.session.context.client.visitorData = tokens.visitorData;
  }
  if (yt.session) {
    yt.session.po_token = tokens.poToken;
  }
  return true;
}

async function runNativeWithPoRetry(
  executor: (yt: Innertube) => Promise<SearchSuggestionResponse>,
  signal?: AbortSignal
): Promise<SearchSuggestionResponse> {
  const yt = await getNativeInnertube();
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  try {
    const res = await executor(yt);
    if (
      res.querySuggestions.length === 0 &&
      res.items.length === 0 &&
      !signal?.aborted
    ) {
      const applied = await applyNativeSearchPo(yt, false);
      if (applied && !signal?.aborted) {
        return await executor(yt);
      }
    }
    return res;
  } catch (err) {
    if (isBotBlockedError(err) && !signal?.aborted) {
      const applied = await applyNativeSearchPo(yt, true);
      if (applied && !signal?.aborted) {
        return await executor(yt);
      }
    }
    throw err;
  }
}

export async function searchTypeahead(
  rawQuery: string,
  signal?: AbortSignal
): Promise<SearchSuggestionResponse> {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return { querySuggestions: [], items: [], similarItems: [], source: 'local' };
  }

  const cached = getCachedTypeahead(trimmed);
  if (cached) {
    return mergeTypeaheadWithSearchRows(trimmed, cached);
  }

  try {
    const response = await runSharedInFlightSearch(
      `suggest:${trimmed.toLowerCase()}`,
      async () => {
        if (Platform.OS === 'web') {
          const res = await fetch(
            `/api/innertube?q=${encodeURIComponent(trimmed)}&mode=suggest`
          );
          if (!res.ok) return buildLocalSuggestions(trimmed);
          const payload = (await res.json()) as SearchSuggestionResponse;
          setCachedTypeahead(trimmed, payload);
          return payload;
        }

        const payload = await runNativeWithPoRetry(
          (yt) => searchEngine.runSuggest(yt, trimmed),
          signal
        );
        setCachedTypeahead(trimmed, payload);
        return payload;
      },
      signal
    );

    if (signal?.aborted) {
      return buildLocalSuggestions(trimmed);
    }

    if (response.querySuggestions.length === 0 && response.items.length === 0) {
      return mergeTypeaheadWithSearchRows(trimmed, buildLocalSuggestions(trimmed));
    }

    return mergeTypeaheadWithSearchRows(trimmed, response);
  } catch {
    return mergeTypeaheadWithSearchRows(trimmed, buildLocalSuggestions(trimmed));
  }
}

export async function searchPage(
  rawQuery: string,
  filter: SearchFilter = 'all',
  signal?: AbortSignal,
  continuationToken?: string
): Promise<SearchSuggestionResponse> {
  const trimmed = rawQuery.trim();
  if (!trimmed && !continuationToken) {
    return {
      querySuggestions: [],
      items: [],
      similarItems: [],
      filter,
      hasMore: false,
      continuationToken: null,
      source: 'local',
    };
  }

  if (continuationToken) {
    try {
      return await runSharedInFlightSearch(
        `cont:${continuationToken}`,
        async () => {
          if (Platform.OS === 'web') {
            const res = await fetch(
              `/api/innertube?continuation=${encodeURIComponent(continuationToken)}`
            );
            if (!res.ok) {
              return { querySuggestions: [], items: [], hasMore: false, source: 'innertube' };
            }
            return (await res.json()) as SearchSuggestionResponse;
          }

          const next = await searchEngine.runContinuation(continuationToken);
          return (
            next ?? {
              querySuggestions: [],
              items: [],
              hasMore: false,
              continuationToken: null,
              source: 'innertube',
            }
          );
        },
        signal
      );
    } catch {
      return {
        querySuggestions: [],
        items: [],
        hasMore: false,
        continuationToken: null,
        source: 'innertube',
      };
    }
  }

  const cached = getCachedSearchPage(trimmed, filter);
  if (cached) {
    return cached;
  }

  try {
    const response = await runSharedInFlightSearch(
      `search:${filter}:${trimmed.toLowerCase()}`,
      async () => {
        if (Platform.OS === 'web') {
          const res = await fetch(
            `/api/innertube?q=${encodeURIComponent(trimmed)}&mode=search&filter=${filter}`
          );
          if (!res.ok) return buildLocalSuggestions(trimmed);
          const payload = (await res.json()) as SearchSuggestionResponse;
          setCachedSearchPage(trimmed, filter, payload);
          return payload;
        }

        const payload = await runNativeWithPoRetry(
          (yt) => searchEngine.runSearch(yt, trimmed, filter),
          signal
        );
        setCachedSearchPage(trimmed, filter, payload);
        return payload;
      },
      signal
    );

    if (signal?.aborted) {
      return buildLocalSuggestions(trimmed);
    }

    if (response.querySuggestions.length === 0 && response.items.length === 0) {
      return buildLocalSuggestions(trimmed);
    }

    return response;
  } catch {
    return buildLocalSuggestions(trimmed);
  }
}

export async function searchSuggestions(
  rawQuery: string,
  signal?: AbortSignal,
  mode: SearchMode = 'suggest',
  filter: SearchFilter = 'all'
): Promise<SearchSuggestionResponse> {
  if (mode === 'suggest') {
    return searchTypeahead(rawQuery, signal);
  }
  return searchPage(rawQuery, filter, signal);
}
