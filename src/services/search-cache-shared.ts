import { awaitWithAbort } from '@/services/asyncHelpers';
import {
  normalizeSearchText,
  type SearchFilter,
  type SearchSuggestionItem,
  type SearchSuggestionResponse,
} from '@/services/innertube-parser';

const CACHE_LIMIT = 120;
const CACHE_TTL_MS = 10 * 60 * 1000;

interface CachedEntry {
  response: SearchSuggestionResponse;
  expiresAtMs: number;
}

const typeaheadCache = new Map<string, CachedEntry>();
const searchPageCache = new Map<string, CachedEntry>();
const inFlightRequests = new Map<string, Promise<SearchSuggestionResponse>>();

function readCache(
  store: Map<string, CachedEntry>,
  key: string
): SearchSuggestionResponse | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.expiresAtMs <= Date.now()) {
    store.delete(key);
    return null;
  }
  return entry.response;
}

function writeCache(
  store: Map<string, CachedEntry>,
  key: string,
  response: SearchSuggestionResponse
): void {
  if (response.source !== 'innertube') return;
  if (response.querySuggestions.length === 0 && response.items.length === 0) return;

  if (store.size >= CACHE_LIMIT) {
    const oldest = store.keys().next().value;
    if (oldest) store.delete(oldest);
  }
  store.set(key, {
    response,
    expiresAtMs: Date.now() + CACHE_TTL_MS,
  });
}

export function getCachedTypeahead(query: string): SearchSuggestionResponse | null {
  return readCache(typeaheadCache, query.trim().toLowerCase());
}

export function setCachedTypeahead(
  query: string,
  response: SearchSuggestionResponse
): void {
  writeCache(typeaheadCache, query.trim().toLowerCase(), response);
}

export function getCachedSearchPage(
  query: string,
  filter: SearchFilter
): SearchSuggestionResponse | null {
  return readCache(searchPageCache, `${filter}:${query.trim().toLowerCase()}`);
}

export function setCachedSearchPage(
  query: string,
  filter: SearchFilter,
  response: SearchSuggestionResponse
): void {
  writeCache(
    searchPageCache,
    `${filter}:${query.trim().toLowerCase()}`,
    response
  );
}

/**
 * Finds playable song rows already cached from Search Page requests that match
 * the user's current typeahead query so users can play tracks directly from dropdowns.
 */
export function findMatchingCachedPlayableRows(
  rawQuery: string,
  existingItems: SearchSuggestionItem[] = [],
  limit = 4
): SearchSuggestionItem[] {
  const normQuery = normalizeSearchText(rawQuery);
  if (normQuery.length < 2) return [];

  const seenIds = new Set<string>();
  for (const item of existingItems) {
    if (item.track?.youtubeVideoId) {
      seenIds.add(item.track.youtubeVideoId);
    }
    seenIds.add(item.id);
  }

  const matches: SearchSuggestionItem[] = [];
  const exactKey = `all:${rawQuery.trim().toLowerCase()}`;
  const exactPage = readCache(searchPageCache, exactKey);

  const collectFrom = (items: SearchSuggestionItem[]) => {
    for (const item of items) {
      if (!item.track) continue;
      const vid = item.track.youtubeVideoId;
      if (seenIds.has(item.id) || (vid && seenIds.has(vid))) continue;

      const haystack = normalizeSearchText(
        `${item.title} ${item.track.artist} ${item.track.album}`
      );
      if (haystack.includes(normQuery)) {
        seenIds.add(item.id);
        if (vid) seenIds.add(vid);
        matches.push(item);
        if (matches.length >= limit) return;
      }
    }
  };

  if (exactPage) {
    collectFrom(exactPage.items);
  }

  if (matches.length < limit) {
    const songsPage = readCache(
      searchPageCache,
      `songs:${rawQuery.trim().toLowerCase()}`
    );
    if (songsPage) collectFrom(songsPage.items);
  }

  if (matches.length < limit) {
    for (const entry of searchPageCache.values()) {
      if (entry.expiresAtMs <= Date.now()) continue;
      collectFrom(entry.response.items);
      if (matches.length >= limit) break;
    }
  }

  return matches;
}

export function mergeTypeaheadWithSearchRows(
  rawQuery: string,
  response: SearchSuggestionResponse
): SearchSuggestionResponse {
  const cachedMatches = findMatchingCachedPlayableRows(rawQuery, response.items, 4);
  if (cachedMatches.length === 0) {
    return response;
  }

  const mergedItems = [...response.items, ...cachedMatches].slice(0, 8);
  return {
    ...response,
    topResult: response.topResult ?? mergedItems[0],
    items: mergedItems,
  };
}

export async function runSharedInFlightSearch(
  key: string,
  loader: () => Promise<SearchSuggestionResponse>,
  signal?: AbortSignal
): Promise<SearchSuggestionResponse> {
  let sharedPromise = inFlightRequests.get(key);
  if (!sharedPromise) {
    sharedPromise = loader().finally(() => {
      inFlightRequests.delete(key);
    });
    inFlightRequests.set(key, sharedPromise);
  }

  return awaitWithAbort(sharedPromise, signal);
}
