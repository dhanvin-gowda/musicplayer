import {
  buildLocalSuggestions,
  type SearchSuggestionResponse,
} from '@/services/innertube-parser';

export type {
  SearchSuggestionItem,
  SearchSuggestionResponse,
  SuggestionKind,
} from '@/services/innertube-parser';

export type SearchMode = 'suggest' | 'search';

const CACHE_LIMIT = 60;
const searchCache = new Map<string, SearchSuggestionResponse>();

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
    const endpoint = `/api/innertube?q=${encodeURIComponent(trimmed)}&mode=${mode}`;
    const res = await fetch(endpoint, { signal });
    if (!res.ok || signal?.aborted) {
      return buildLocalSuggestions(trimmed);
    }

    const response = (await res.json()) as SearchSuggestionResponse;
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
