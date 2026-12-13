import type Innertube from 'youtubei.js';
import type { YTMusic } from 'youtubei.js';

import {
  parseInnerTubeMusicSearch,
  parseInnerTubeSearchContinuation,
  parseInnerTubeSuggestions,
  type SearchFilter,
  type SearchSuggestionResponse,
} from '@/services/innertube-parser';

type YTMusicSearchContinuation = Awaited<ReturnType<YTMusic.Search['getContinuation']>>;
type ContinuationHandle = YTMusic.Search | YTMusicSearchContinuation;

interface StoredContinuation {
  handle: ContinuationHandle;
  query: string;
  filter: SearchFilter;
  expiresAtMs: number;
}

const CONTINUATION_TTL_MS = 15 * 60 * 1000;
const CONTINUATION_LIMIT = 100;

/**
 * Normalizes a raw query-param filter string into a supported InnerTube search filter.
 */
export function normalizeSearchFilter(raw?: string | null): SearchFilter {
  if (
    raw === 'songs' ||
    raw === 'albums' ||
    raw === 'artists' ||
    raw === 'playlists'
  ) {
    return raw;
  }
  return 'all';
}

function toYoutubeSearchType(
  filter: SearchFilter
): 'song' | 'album' | 'artist' | 'playlist' | undefined {
  switch (filter) {
    case 'songs':
      return 'song';
    case 'albums':
      return 'album';
    case 'artists':
      return 'artist';
    case 'playlists':
      return 'playlist';
    default:
      return undefined;
  }
}

function isSearchHandle(handle: ContinuationHandle): handle is YTMusic.Search {
  return 'songs' in handle || 'getMore' in handle;
}

function canLoadMore(handle: ContinuationHandle): boolean {
  if (handle.has_continuation) return true;
  if (isSearchHandle(handle)) {
    return Boolean(handle.songs?.endpoint);
  }
  return false;
}

/**
 * Shared YouTube Music InnerTube search and pagination engine used by both
 * the Web server API route (`/api/innertube`) and native iOS/Android clients.
 */
export class InnerTubeSearchEngine {
  private continuationSeq = 0;
  private continuations = new Map<string, StoredContinuation>();

  private pruneExpiredContinuations(nowMs: number): void {
    for (const [token, entry] of this.continuations.entries()) {
      if (entry.expiresAtMs <= nowMs) {
        this.continuations.delete(token);
      }
    }
  }

  private storeContinuation(
    handle: ContinuationHandle,
    query: string,
    filter: SearchFilter
  ): string | null {
    if (!canLoadMore(handle)) return null;

    const nowMs = Date.now();
    this.pruneExpiredContinuations(nowMs);

    if (this.continuations.size >= CONTINUATION_LIMIT) {
      const oldest = this.continuations.keys().next().value;
      if (oldest) this.continuations.delete(oldest);
    }

    this.continuationSeq += 1;
    const token = `ytc-${this.continuationSeq}-${nowMs.toString(36)}`;
    this.continuations.set(token, {
      handle,
      query,
      filter,
      expiresAtMs: nowMs + CONTINUATION_TTL_MS,
    });
    return token;
  }

  /**
   * Fetches fast autocomplete query suggestions and quick-match entities.
   */
  async runSuggest(
    yt: Innertube,
    query: string
  ): Promise<SearchSuggestionResponse> {
    const sections = await yt.music.getSearchSuggestions(query);
    return parseInnerTubeSuggestions(query, sections);
  }

  /**
   * Runs a single filter-scoped YouTube Music search preserving provider ordering.
   */
  async runSearch(
    yt: Innertube,
    query: string,
    filter: SearchFilter
  ): Promise<SearchSuggestionResponse> {
    const ytType = toYoutubeSearchType(filter);
    const searchRes = ytType
      ? await yt.music.search(query, { type: ytType })
      : await yt.music.search(query);

    const continuationToken = this.storeContinuation(searchRes, query, filter);

    return parseInnerTubeMusicSearch(query, searchRes, {
      filter,
      preserveProviderOrder: true,
      continuationToken,
      hasMore: Boolean(continuationToken),
    });
  }

  /**
   * Loads the next search page for a stored continuation token.
   * Filtered searches advance via `getContinuation()`, while unfiltered `'all'`
   * searches expand the Songs shelf via `getMore(handle.songs)`.
   */
  async runContinuation(
    continuationToken: string
  ): Promise<SearchSuggestionResponse | null> {
    const entry = this.continuations.get(continuationToken);
    if (!entry) return null;

    if (entry.expiresAtMs <= Date.now()) {
      this.continuations.delete(continuationToken);
      return null;
    }

    let nextHandle: ContinuationHandle;
    if (entry.handle.has_continuation) {
      nextHandle = await entry.handle.getContinuation();
    } else if (isSearchHandle(entry.handle) && entry.handle.songs?.endpoint) {
      nextHandle = await entry.handle.getMore(entry.handle.songs);
    } else {
      this.continuations.delete(continuationToken);
      return null;
    }

    // Consume the previous token only after the continuation fetch succeeds so transient errors remain retryable.
    this.continuations.delete(continuationToken);

    const nextToken = this.storeContinuation(
      nextHandle,
      entry.query,
      entry.filter
    );

    if (isSearchHandle(nextHandle)) {
      return parseInnerTubeMusicSearch(entry.query, nextHandle, {
        filter: entry.filter,
        preserveProviderOrder: true,
        continuationToken: nextToken,
        hasMore: Boolean(nextToken),
      });
    }

    return parseInnerTubeSearchContinuation(nextHandle, {
      filter: entry.filter,
      continuationToken: nextToken,
      hasMore: Boolean(nextToken),
    });
  }
}
