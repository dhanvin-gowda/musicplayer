import type { Helpers, YTMusic, YTNodes } from 'youtubei.js';

import {
  MOCK_COLLECTIONS,
  MOCK_TRACKS,
  type CoverConfig,
  type SpotifyTrack,
} from '@/data/mock-spotify';

export type SuggestionKind = 'song' | 'artist' | 'album' | 'playlist';
export type SearchFilter = 'all' | 'songs' | 'albums' | 'artists' | 'playlists';

export interface SearchSuggestionItem {
  id: string;
  kind: SuggestionKind;
  title: string;
  subtitle: string;
  cover: CoverConfig;
  explicit?: boolean;
  track?: SpotifyTrack;
  collectionId?: string;
}

export interface SearchSuggestionResponse {
  querySuggestions: string[];
  topResult?: SearchSuggestionItem;
  items: SearchSuggestionItem[];
  similarItems?: SearchSuggestionItem[];
  filter?: SearchFilter;
  continuationToken?: string | null;
  hasMore?: boolean;
  source: 'innertube' | 'local';
}

const ACCENT_PALETTES: readonly (readonly [string, string, string])[] = [
  ['#5B247A', '#1B4965', '#4A2B7A'],
  ['#B23A48', '#2B193D', '#8C2D3C'],
  ['#D95D39', '#581845', '#A84228'],
  ['#1D3557', '#0B132B', '#1E3F66'],
  ['#2D6A4F', '#081C15', '#255942'],
  ['#C9184A', '#590D22', '#9E143B'],
  ['#3A0CA3', '#1A0B3B', '#3A0CA3'],
  ['#0EA5E9', '#082F49', '#0284C7'],
];

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function formatDurationSec(totalSec?: number): { label: string; sec: number } {
  const safe = totalSec && totalSec > 0 ? Math.round(totalSec) : 200;
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return {
    label: `${mins}:${rem < 10 ? '0' : ''}${rem}`,
    sec: safe,
  };
}

export function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\b(feat\.?|ft\.?|featuring)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeSearchText(value: string): string[] {
  return normalizeSearchText(value)
    .split(' ')
    .filter((token) => token.length > 0);
}

export function buildPaletteCover(
  seed: string,
  variant: CoverConfig['variant'],
  imageUrl?: string,
  label?: string
): CoverConfig {
  const palette = ACCENT_PALETTES[hashString(seed) % ACCENT_PALETTES.length];
  return {
    colors: [palette[0], palette[1]],
    accentColor: palette[2],
    variant,
    imageUrl: imageUrl || undefined,
    label,
    iconName: variant === 'artist' ? 'sparkles' : 'musical-notes',
  };
}

function pickThumbnailUrl(
  thumbnails?: { url?: string; width?: number }[]
): string | undefined {
  if (!thumbnails || thumbnails.length === 0) return undefined;
  const sorted = [...thumbnails].sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
  return sorted[0]?.url || thumbnails[thumbnails.length - 1]?.url;
}

function hasExplicitBadge(badges?: Helpers.ObservedArray<Helpers.YTNode>): boolean {
  if (!badges) return false;
  return badges.some((badge) => {
    const b = badge as unknown as { icon_type?: string; label?: string };
    return (
      b.icon_type === 'MUSIC_EXPLICIT_BADGE' ||
      b.label?.toLowerCase().includes('explicit')
    );
  });
}

export function computeItemSimilarityScore(
  rawQuery: string,
  item: SearchSuggestionItem,
  options?: { isTopCard?: boolean; initialRank?: number }
): number {
  const normQuery = normalizeSearchText(rawQuery);
  const queryTokens = tokenizeSearchText(rawQuery);
  if (!normQuery || queryTokens.length === 0) return 0;

  const normTitle = normalizeSearchText(item.title);
  const artistRaw =
    item.track?.artist ||
    item.subtitle.replace(/^(Song|Video|Album|Playlist|Artist)\s*•\s*/i, '');
  const normArtist = normalizeSearchText(artistRaw);
  const combined = `${normTitle} ${normArtist}`.trim();
  const titleTokens = new Set(tokenizeSearchText(item.title));
  const combinedTokens = new Set(tokenizeSearchText(combined));

  let score = 0;

  if (normTitle === normQuery) {
    score += 140;
  } else if (normArtist === normQuery) {
    score += 115;
  } else if (normTitle.startsWith(normQuery)) {
    score += 85;
  } else if (normArtist.startsWith(normQuery)) {
    score += 68;
  } else if (normTitle.includes(normQuery)) {
    score += 62;
  } else if (combined.includes(normQuery)) {
    score += 54;
  }

  let combinedHits = 0;
  let titleHits = 0;
  for (const token of queryTokens) {
    if (combinedTokens.has(token)) combinedHits += 1;
    if (titleTokens.has(token)) titleHits += 1;
  }

  const combinedRecall = combinedHits / queryTokens.length;
  const titleRecall = titleHits / queryTokens.length;
  const titlePrecision = titleTokens.size > 0 ? titleHits / titleTokens.size : 0;

  score += combinedRecall * 52;
  score += titleRecall * 28;
  score += titlePrecision * 18;

  if (item.track?.youtubeVideoId || item.track?.audioUrl) {
    score += 14;
  }
  if (item.kind === 'song') {
    score += 8;
  }
  if (options?.isTopCard) {
    score += 24;
  }
  if (typeof options?.initialRank === 'number') {
    score += Math.max(0, 12 - options.initialRank * 0.4);
  }

  return score;
}

function buildItemDedupeKey(item: SearchSuggestionItem): string {
  if (item.track?.youtubeVideoId) {
    return `vid:${item.track.youtubeVideoId}`;
  }
  const normTitle = normalizeSearchText(item.title);
  const artistPart = normalizeSearchText(
    item.track?.artist ||
    item.subtitle.replace(/^(Song|Video|Album|Playlist|Artist)\s*•\s*/i, '')
  );
  return `${item.kind}:${normTitle}::${artistPart}`;
}

export function rankSearchItems(
  rawQuery: string,
  candidates: Array<{ item: SearchSuggestionItem; isTopCard?: boolean }>
): SearchSuggestionItem[] {
  const bestByKey = new Map<
    string,
    { item: SearchSuggestionItem; score: number; order: number }
  >();

  candidates.forEach((entry, idx) => {
    const { item, isTopCard } = entry;
    const key = buildItemDedupeKey(item);
    const score = computeItemSimilarityScore(rawQuery, item, {
      isTopCard,
      initialRank: idx,
    });

    const existing = bestByKey.get(key);
    if (!existing || score > existing.score) {
      bestByKey.set(key, {
        item,
        score,
        order: existing ? Math.min(existing.order, idx) : idx,
      });
    }
  });

  return Array.from(bestByKey.values())
    .sort((a, b) => {
      if (Math.abs(b.score - a.score) > 0.01) {
        return b.score - a.score;
      }
      return a.order - b.order;
    })
    .map((entry) => entry.item);
}

function mapResponsiveListItem(
  item: YTNodes.MusicResponsiveListItem,
  idx: number
): SearchSuggestionItem | null {
  const itemType = item.item_type;
  const rawTitle =
    item.title?.trim() ||
    item.name?.trim() ||
    item.flex_columns?.[0]?.title?.toString().trim();

  if (!rawTitle) return null;

  const thumbUrl = pickThumbnailUrl(item.thumbnails);
  const explicit = hasExplicitBadge(item.badges);

  if (itemType === 'artist' || itemType === 'library_artist') {
    const subText = item.subscribers ? `Artist • ${item.subscribers}` : 'Artist';
    return {
      id: `ytm-artist-${item.id ?? `${idx}-${rawTitle}`}`,
      kind: 'artist',
      title: rawTitle,
      subtitle: subText,
      cover: buildPaletteCover(
        rawTitle,
        'artist',
        thumbUrl,
        rawTitle.slice(0, 2).toUpperCase()
      ),
    };
  }

  if (itemType === 'album') {
    const artistNames =
      item.artists?.map((a) => a.name).filter(Boolean).join(', ') ||
      item.author?.name ||
      'Album';
    return {
      id: `ytm-album-${item.id ?? `${idx}-${rawTitle}`}`,
      kind: 'album',
      title: rawTitle,
      subtitle: `Album • ${artistNames}`,
      explicit,
      cover: buildPaletteCover(`${rawTitle}-${artistNames}`, 'album', thumbUrl),
    };
  }

  if (itemType === 'playlist') {
    const authorName =
      item.author?.name ||
      item.authors?.map((a) => a.name).filter(Boolean).join(', ') ||
      'YouTube Music';
    return {
      id: `ytm-playlist-${item.id ?? `${idx}-${rawTitle}`}`,
      kind: 'playlist',
      title: rawTitle,
      subtitle: `Playlist • ${authorName}`,
      cover: buildPaletteCover(`${rawTitle}-${authorName}`, 'mix', thumbUrl),
    };
  }

  // Song / Video / fallback music track
  const artists =
    item.artists?.map((a) => a.name).filter(Boolean).join(', ') ||
    item.authors?.map((a) => a.name).filter(Boolean).join(', ') ||
    item.author?.name ||
    item.subtitle?.toString().split('•')[0]?.trim() ||
    'Artist';

  const albumName = item.album?.name || 'Single';
  const duration = formatDurationSec(item.duration?.seconds);
  const cover = buildPaletteCover(`${rawTitle}-${artists}`, 'album', thumbUrl);

  const videoId =
    item.id ||
    (item.endpoint?.payload?.videoId as string | undefined) ||
    undefined;

  const track: SpotifyTrack = {
    id: `ytm-${videoId ?? `${idx}-${rawTitle}`}`,
    title: rawTitle,
    artist: artists,
    album: albumName,
    durationLabel: item.duration?.text || duration.label,
    durationSec: duration.sec,
    youtubeVideoId: videoId,
    explicit,
    cover,
    lyricsPreview: [
      `${rawTitle} — ${artists}`,
      `Release: ${albumName}`,
      'InnerTube track metadata.',
    ],
  };

  return {
    id: track.id,
    kind: 'song',
    title: rawTitle,
    subtitle: `${itemType === 'video' ? 'Video' : 'Song'} • ${artists}`,
    explicit,
    cover,
    track,
  };
}

function isSearchSuggestionNode(node: Helpers.YTNode): node is YTNodes.SearchSuggestion {
  return node.type === 'SearchSuggestion' || 'suggestion' in node;
}

function isResponsiveListItemNode(
  node: Helpers.YTNode
): node is YTNodes.MusicResponsiveListItem {
  return node.type === 'MusicResponsiveListItem' || 'flex_columns' in node;
}

function isMusicShelfNode(node: Helpers.YTNode): node is YTNodes.MusicShelf {
  return node.type === 'MusicShelf';
}

function isMusicCardShelfNode(node: Helpers.YTNode): node is YTNodes.MusicCardShelf {
  return node.type === 'MusicCardShelf';
}

function mapPlaylistPanelVideo(
  node: YTNodes.PlaylistPanelVideo,
  idx: number
): SearchSuggestionItem | null {
  const videoId = node.video_id?.trim();
  const title = node.title?.toString().trim();
  if (!videoId || !title) return null;

  const artist =
    node.artists?.map((a) => a.name).filter(Boolean).join(', ') ||
    node.author?.trim() ||
    'Artist';
  const albumName = node.album?.name?.trim() || 'Radio';
  const thumbUrl = pickThumbnailUrl(node.thumbnail);
  const explicit = hasExplicitBadge(node.badges);
  const duration = formatDurationSec(node.duration?.seconds);
  const cover = buildPaletteCover(`${title}-${artist}`, 'album', thumbUrl);

  const track: SpotifyTrack = {
    id: `ytm-sim-${videoId}`,
    title,
    artist,
    album: albumName,
    durationLabel: node.duration?.text || duration.label,
    durationSec: duration.sec,
    youtubeVideoId: videoId,
    explicit,
    cover,
    lyricsPreview: [
      `${title} — ${artist}`,
      `Similar Mix: ${albumName}`,
      'InnerTube related music radio.',
    ],
  };

  return {
    id: `ytm-sim-${videoId}-${idx}`,
    kind: 'song',
    title,
    subtitle: `Similar • ${artist}`,
    explicit,
    cover,
    track,
  };
}

export function parseInnerTubeUpNext(
  panel: YTNodes.PlaylistPanel | null | undefined,
  existingItems: SearchSuggestionItem[]
): SearchSuggestionItem[] {
  if (!panel?.contents) return [];

  const seenVideoIds = new Set<string>();
  const seenKeys = new Set<string>();

  for (const existing of existingItems) {
    if (existing.track?.youtubeVideoId) {
      seenVideoIds.add(existing.track.youtubeVideoId);
    }
    seenKeys.add(
      `${normalizeSearchText(existing.title)}::${normalizeSearchText(
        existing.track?.artist || existing.subtitle
      )}`
    );
  }

  const similar: SearchSuggestionItem[] = [];

  panel.contents.forEach((node, idx) => {
    let targetVideo: YTNodes.PlaylistPanelVideo | null = null;

    if (node.type === 'PlaylistPanelVideoWrapper') {
      const wrapper = node as unknown as YTNodes.PlaylistPanelVideoWrapper;
      targetVideo = wrapper.primary ?? null;
    } else if (node.type === 'PlaylistPanelVideo' || 'video_id' in node) {
      targetVideo = node as unknown as YTNodes.PlaylistPanelVideo;
    }

    if (!targetVideo) return;

    const mapped = mapPlaylistPanelVideo(targetVideo, idx);
    const vid = mapped?.track?.youtubeVideoId;
    if (!mapped || !vid) return;

    const titleArtistKey = `${normalizeSearchText(mapped.title)}::${normalizeSearchText(
      mapped.track?.artist || ''
    )}`;

    if (seenVideoIds.has(vid) || seenKeys.has(titleArtistKey)) {
      return;
    }

    seenVideoIds.add(vid);
    seenKeys.add(titleArtistKey);
    similar.push(mapped);
  });

  return similar.slice(0, 20);
}

export function parseInnerTubeSuggestions(
  rawQuery: string,
  sections: Helpers.ObservedArray<YTNodes.SearchSuggestionsSection>
): SearchSuggestionResponse {
  const querySuggestions: string[] = [];
  const rawItems: Array<{ item: SearchSuggestionItem }> = [];
  const seenQueries = new Set<string>();
  const qLower = rawQuery.trim().toLowerCase();

  sections.forEach((section) => {
    section.contents?.forEach((node, idx) => {
      if (isSearchSuggestionNode(node)) {
        const text =
          node.endpoint?.payload?.query?.trim() ||
          node.suggestion?.toString().trim() ||
          '';
        const key = text.toLowerCase();
        if (text && key !== qLower && !seenQueries.has(key)) {
          seenQueries.add(key);
          querySuggestions.push(text);
        }
        return;
      }

      if (isResponsiveListItemNode(node)) {
        const mapped = mapResponsiveListItem(node, idx);
        if (mapped) {
          rawItems.push({ item: mapped });
        }
      }
    });
  });

  const ranked = rankSearchItems(rawQuery, rawItems);

  return {
    querySuggestions: querySuggestions.slice(0, 6),
    topResult: ranked[0],
    items: ranked,
    source: 'innertube',
  };
}

function extractCandidatesFromSearch(
  search: YTMusic.Search | null | undefined,
  boostTopCard: boolean
): Array<{ item: SearchSuggestionItem; isTopCard?: boolean }> {
  if (!search) return [];
  const candidates: Array<{ item: SearchSuggestionItem; isTopCard?: boolean }> = [];

  search.contents?.forEach((section, sIdx) => {
    if (isMusicCardShelfNode(section)) {
      const cardTitle = section.title?.toString().trim();
      const cardSub = section.subtitle?.toString().trim() || 'Top result';
      const thumbUrl = pickThumbnailUrl(section.thumbnail?.contents);
      const isArtist = cardSub.toLowerCase().startsWith('artist');
      const isAlbum = cardSub.toLowerCase().startsWith('album');
      const isPlaylist = cardSub.toLowerCase().startsWith('playlist');
      const explicit = hasExplicitBadge(section.subtitle_badges);

      if (cardTitle) {
        const kind: SuggestionKind = isArtist
          ? 'artist'
          : isAlbum
            ? 'album'
            : isPlaylist
              ? 'playlist'
              : 'song';

        const videoId = section.on_tap?.payload?.videoId as string | undefined;
        const cover = buildPaletteCover(
          cardTitle,
          isArtist ? 'artist' : 'album',
          thumbUrl,
          isArtist ? cardTitle.slice(0, 2).toUpperCase() : undefined
        );

        candidates.push({
          isTopCard: boostTopCard,
          item: {
            id: `ytm-top-${videoId ?? `${sIdx}-${cardTitle}`}`,
            kind,
            title: cardTitle,
            subtitle: cardSub,
            explicit,
            cover,
            track:
              kind === 'song'
                ? {
                  id: `ytm-${videoId ?? `${sIdx}-${cardTitle}`}`,
                  title: cardTitle,
                  artist: cardSub.replace(/^(Song|Video)\s*•\s*/i, ''),
                  album: 'Top Result',
                  durationLabel: '3:20',
                  durationSec: 200,
                  youtubeVideoId: videoId,
                  explicit,
                  cover,
                  lyricsPreview: [`${cardTitle}`, cardSub],
                }
                : undefined,
          },
        });
      }

      section.contents?.forEach((inner, idx) => {
        if (isResponsiveListItemNode(inner)) {
          const mapped = mapResponsiveListItem(inner, idx);
          if (mapped) candidates.push({ item: mapped });
        }
      });
      return;
    }

    if (isMusicShelfNode(section)) {
      section.contents?.forEach((node, idx) => {
        if (isResponsiveListItemNode(node)) {
          const mapped = mapResponsiveListItem(node, idx);
          if (mapped) candidates.push({ item: mapped });
        }
      });
    }
  });

  search.artists?.contents?.slice(0, 3).forEach((node, idx) => {
    const mapped = mapResponsiveListItem(node, idx);
    if (mapped) candidates.push({ item: mapped });
  });
  search.songs?.contents?.slice(0, 15).forEach((node, idx) => {
    const mapped = mapResponsiveListItem(node, idx);
    if (mapped) candidates.push({ item: mapped });
  });
  search.albums?.contents?.slice(0, 3).forEach((node, idx) => {
    const mapped = mapResponsiveListItem(node, idx);
    if (mapped) candidates.push({ item: mapped });
  });

  return candidates;
}

function deduplicateOrderedItems(items: SearchSuggestionItem[]): SearchSuggestionItem[] {
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const ordered: SearchSuggestionItem[] = [];

  for (const item of items) {
    const vid = item.track?.youtubeVideoId;
    if (vid) {
      if (seenIds.has(vid)) continue;
      seenIds.add(vid);
    }

    const dedupeKey = `${item.kind}:${normalizeSearchText(item.title)}:${normalizeSearchText(
      item.track?.artist || item.subtitle
    )}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);
    ordered.push(item);
  }

  return ordered;
}

export function parseInnerTubeMusicSearch(
  rawQuery: string,
  search: YTMusic.Search,
  options?: {
    songSearch?: YTMusic.Search | null;
    upNext?: YTNodes.PlaylistPanel | null;
    querySuggestions?: string[];
    filter?: SearchFilter;
    preserveProviderOrder?: boolean;
    continuationToken?: string | null;
    hasMore?: boolean;
  }
): SearchSuggestionResponse {
  const preserveOrder = options?.preserveProviderOrder ?? true;
  const candidates = [
    ...extractCandidatesFromSearch(search, true),
    ...extractCandidatesFromSearch(options?.songSearch, false),
  ];

  const orderedItems = preserveOrder
    ? deduplicateOrderedItems(candidates.map((c) => c.item)).slice(0, 30)
    : rankSearchItems(rawQuery, candidates).slice(0, 20);
  const topResult = orderedItems[0];
  const similarItems = options?.upNext
    ? parseInnerTubeUpNext(options.upNext, orderedItems)
    : [];

  const qLower = rawQuery.trim().toLowerCase();
  const autoSuggestions = Array.from(
    new Set(
      orderedItems
        .map((i) => i.title)
        .filter((t) => t.toLowerCase() !== qLower && t.toLowerCase().includes(qLower))
    )
  ).slice(0, 4);

  return {
    querySuggestions:
      options?.querySuggestions && options.querySuggestions.length > 0
        ? options.querySuggestions.slice(0, 6)
        : autoSuggestions,
    topResult,
    items: orderedItems,
    similarItems,
    filter: options?.filter ?? 'all',
    continuationToken: options?.continuationToken ?? null,
    hasMore: Boolean(options?.hasMore),
    source: 'innertube',
  };
}

type YTMusicSearchContinuation = Awaited<ReturnType<YTMusic.Search['getContinuation']>>;

export function parseInnerTubeSearchContinuation(
  continuation: YTMusicSearchContinuation,
  options?: {
    filter?: SearchFilter;
    continuationToken?: string | null;
    hasMore?: boolean;
  }
): SearchSuggestionResponse {
  const rawItems: SearchSuggestionItem[] = [];
  continuation.contents?.contents?.forEach((node: Helpers.YTNode, idx: number) => {
    if (isResponsiveListItemNode(node)) {
      const mapped = mapResponsiveListItem(node, idx);
      if (mapped) rawItems.push(mapped);
    }
  });

  const orderedItems = deduplicateOrderedItems(rawItems);
  return {
    querySuggestions: [],
    items: orderedItems,
    similarItems: [],
    filter: options?.filter ?? 'all',
    continuationToken: options?.continuationToken ?? null,
    hasMore: Boolean(options?.hasMore),
    source: 'innertube',
  };
}

export function buildLocalSuggestions(rawQuery: string): SearchSuggestionResponse {
  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) {
    return { querySuggestions: [], items: [], similarItems: [], source: 'local' };
  }

  const matchingCollections: Array<{ item: SearchSuggestionItem }> = Object.values(
    MOCK_COLLECTIONS
  )
    .filter(
      (c) =>
        c.title.toLowerCase().includes(trimmed) ||
        c.subtitle.toLowerCase().includes(trimmed)
    )
    .map((col) => ({
      item: {
        id: `col-${col.id}`,
        kind: col.kind === 'artist' ? 'artist' : col.kind === 'album' ? 'album' : 'playlist',
        title: col.title,
        subtitle: col.subtitle,
        cover: col.cover,
        collectionId: col.id,
      },
    }));

  const matchingTracks: Array<{ item: SearchSuggestionItem }> = MOCK_TRACKS.filter(
    (t) =>
      t.title.toLowerCase().includes(trimmed) ||
      t.artist.toLowerCase().includes(trimmed) ||
      t.album.toLowerCase().includes(trimmed)
  ).map((track) => ({
    item: {
      id: `local-${track.id}`,
      kind: 'song',
      title: track.title,
      subtitle: `Song • ${track.artist}`,
      cover: track.cover,
      explicit: track.explicit,
      track,
    },
  }));

  const ranked = rankSearchItems(rawQuery, [...matchingTracks, ...matchingCollections]);
  const matchedIds = new Set(
    ranked.map((r) => r.track?.id).filter((id): id is string => Boolean(id))
  );

  const similarItems: SearchSuggestionItem[] = MOCK_TRACKS.filter(
    (t) => !matchedIds.has(t.id)
  )
    .slice(0, 8)
    .map((track) => ({
      id: `local-sim-${track.id}`,
      kind: 'song',
      title: track.title,
      subtitle: `Similar • ${track.artist}`,
      cover: track.cover,
      explicit: track.explicit,
      track,
    }));

  const seen = new Set<string>();
  const querySuggestions: string[] = [];

  for (const item of ranked) {
    const candidate = item.title.trim();
    const key = candidate.toLowerCase();
    if (key && key !== trimmed && !seen.has(key)) {
      seen.add(key);
      querySuggestions.push(candidate);
    }
    if (querySuggestions.length >= 4) break;
  }

  return {
    querySuggestions,
    topResult: ranked[0],
    items: ranked,
    similarItems,
    source: 'local',
  };
}
