import { Platform } from 'react-native';
import type Innertube from 'youtubei.js';

import {
  buildLocalSuggestions,
  parseInnerTubeMusicSearch,
  parseInnerTubeSuggestions,
  type SearchSuggestionResponse,
} from '@/services/innertube-parser';
import { getNativePoTokenProvider } from '@/services/poTokenService';
import { isBotBlockedError } from '@/services/poTokenShared';

export type {
  SearchSuggestionItem,
  SearchSuggestionResponse,
  SuggestionKind,
} from '@/services/innertube-parser';

export type SearchMode = 'suggest' | 'search';

const CACHE_LIMIT = 60;
const searchCache = new Map<string, SearchSuggestionResponse>();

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

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T | null> {
  try {
    return await Promise.race([
      promise,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
  } catch {
    return null;
  }
}

async function runEnrichedNativeSearch(
  yt: Innertube,
  trimmed: string,
  mode: SearchMode,
  signal?: AbortSignal
): Promise<SearchSuggestionResponse> {
  if (mode === 'suggest') {
    const sections = await yt.music.getSearchSuggestions(trimmed);
    return parseInnerTubeSuggestions(trimmed, sections);
  }

  const [allRes, songRes, suggestRes] = await Promise.all([
    yt.music.search(trimmed),
    yt.music.search(trimmed, { type: 'song' }).catch(() => null),
    yt.music.getSearchSuggestions(trimmed).catch(() => null),
  ]);

  if (signal?.aborted) {
    return buildLocalSuggestions(trimmed);
  }

  const querySuggestions = suggestRes
    ? parseInnerTubeSuggestions(trimmed, suggestRes).querySuggestions
    : undefined;

  const initialParsed = parseInnerTubeMusicSearch(trimmed, allRes, {
    songSearch: songRes,
    querySuggestions,
  });

  const topSongVideoId = initialParsed.items.find(
    (item) => item.kind === 'song' && item.track?.youtubeVideoId
  )?.track?.youtubeVideoId;

  if (!topSongVideoId || signal?.aborted) {
    return initialParsed;
  }

  const upNextPanel = await withTimeout(
    yt.music.getUpNext(topSongVideoId, true),
    3500
  );

  if (!upNextPanel || signal?.aborted) {
    return initialParsed;
  }

  return parseInnerTubeMusicSearch(trimmed, allRes, {
    songSearch: songRes,
    upNext: upNextPanel,
    querySuggestions,
  });
}

export async function searchSuggestions(
  rawQuery: string,
  signal?: AbortSignal,
  mode: SearchMode = 'suggest'
): Promise<SearchSuggestionResponse> {
  const trimmed = rawQuery.trim();
  const normalizedKey = `${mode}:${trimmed.toLowerCase()}`;
  if (!trimmed) {
    return { querySuggestions: [], items: [], similarItems: [], source: 'local' };
  }

  const cached = searchCache.get(normalizedKey);
  if (cached) {
    return cached;
  }

  try {
    let response: SearchSuggestionResponse;

    if (Platform.OS === 'web') {
      const endpoint = `/api/innertube?q=${encodeURIComponent(trimmed)}&mode=${mode}`;
      const res = await fetch(endpoint, { signal });
      if (!res.ok) {
        return buildLocalSuggestions(trimmed);
      }
      response = (await res.json()) as SearchSuggestionResponse;
    } else {
      const yt = await getNativeInnertube();
      if (signal?.aborted) {
        return buildLocalSuggestions(trimmed);
      }

      try {
        response = await runEnrichedNativeSearch(yt, trimmed, mode, signal);
        if (
          response.querySuggestions.length === 0 &&
          response.items.length === 0 &&
          !signal?.aborted
        ) {
          const applied = await applyNativeSearchPo(yt, false);
          if (applied && !signal?.aborted) {
            response = await runEnrichedNativeSearch(yt, trimmed, mode, signal);
          }
        }
      } catch (err) {
        if (isBotBlockedError(err) && !signal?.aborted) {
          const applied = await applyNativeSearchPo(yt, true);
          if (applied && !signal?.aborted) {
            response = await runEnrichedNativeSearch(yt, trimmed, mode, signal);
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }
    }

    if (signal?.aborted) {
      return buildLocalSuggestions(trimmed);
    }

    if (response.querySuggestions.length === 0 && response.items.length === 0) {
      return buildLocalSuggestions(trimmed);
    }

    if (searchCache.size >= CACHE_LIMIT) {
      const oldestKey = searchCache.keys().next().value;
      if (oldestKey) searchCache.delete(oldestKey);
    }
    searchCache.set(normalizedKey, response);

    return response;
  } catch {
    return buildLocalSuggestions(trimmed);
  }
}
