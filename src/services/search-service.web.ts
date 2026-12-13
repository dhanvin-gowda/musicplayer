import {
  buildLocalSuggestions,
  type SearchFilter,
  type SearchSuggestionResponse,
} from '@/services/innertube-parser';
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

export function warmSearchEngine(): void {
  if (typeof window !== 'undefined') {
    void fetch('/api/innertube?warm=1').catch(() => {});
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
        const endpoint = `/api/innertube?q=${encodeURIComponent(trimmed)}&mode=suggest`;
        const res = await fetch(endpoint);
        if (!res.ok) {
          return buildLocalSuggestions(trimmed);
        }
        const payload = (await res.json()) as SearchSuggestionResponse;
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
          const endpoint = `/api/innertube?continuation=${encodeURIComponent(continuationToken)}`;
          const res = await fetch(endpoint);
          if (!res.ok) {
            return {
              querySuggestions: [],
              items: [],
              hasMore: false,
              continuationToken: null,
              source: 'innertube',
            };
          }
          return (await res.json()) as SearchSuggestionResponse;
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
        const endpoint = `/api/innertube?q=${encodeURIComponent(trimmed)}&mode=search&filter=${filter}`;
        const res = await fetch(endpoint);
        if (!res.ok) {
          return buildLocalSuggestions(trimmed);
        }
        const payload = (await res.json()) as SearchSuggestionResponse;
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
