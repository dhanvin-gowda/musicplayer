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

export async function searchSuggestions(
  rawQuery: string,
  signal?: AbortSignal,
  mode: SearchMode = 'suggest'
): Promise<SearchSuggestionResponse> {
  const trimmed = rawQuery.trim();
  const normalizedKey = `${mode}:${trimmed.toLowerCase()}`;
  if (!trimmed) {
    return { querySuggestions: [], items: [], source: 'local' };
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

      const executeQuery = async (): Promise<SearchSuggestionResponse> => {
        if (mode === 'search') {
          const searchRes = await yt.music.search(trimmed);
          return parseInnerTubeMusicSearch(trimmed, searchRes);
        }
        const sections = await yt.music.getSearchSuggestions(trimmed);
        return parseInnerTubeSuggestions(trimmed, sections);
      };

      try {
        response = await executeQuery();
        if (
          response.querySuggestions.length === 0 &&
          response.items.length === 0 &&
          !signal?.aborted
        ) {
          const applied = await applyNativeSearchPo(yt, false);
          if (applied && !signal?.aborted) {
            response = await executeQuery();
          }
        }
      } catch (err) {
        if (isBotBlockedError(err) && !signal?.aborted) {
          const applied = await applyNativeSearchPo(yt, true);
          if (applied && !signal?.aborted) {
            response = await executeQuery();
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
