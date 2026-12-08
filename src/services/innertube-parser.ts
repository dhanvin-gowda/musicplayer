import type { Helpers, YTNodes, YTMusic } from 'youtubei.js';

import {
  MOCK_COLLECTIONS,
  MOCK_TRACKS,
  type CoverConfig,
  type SpotifyTrack,
} from '@/data/mock-spotify';

export type SuggestionKind = 'song' | 'artist' | 'album' | 'playlist';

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
  items: SearchSuggestionItem[];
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

export function parseInnerTubeSuggestions(
  rawQuery: string,
  sections: Helpers.ObservedArray<YTNodes.SearchSuggestionsSection>
): SearchSuggestionResponse {
  const querySuggestions: string[] = [];
  const items: SearchSuggestionItem[] = [];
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
          items.push(mapped);
        }
      }
    });
  });

  return {
    querySuggestions: querySuggestions.slice(0, 6),
    items,
    source: 'innertube',
  };
}

export function parseInnerTubeMusicSearch(
  rawQuery: string,
  search: YTMusic.Search
): SearchSuggestionResponse {
  const items: SearchSuggestionItem[] = [];
  const seenIds = new Set<string>();

  const pushUnique = (item: SearchSuggestionItem | null) => {
    if (!item || seenIds.has(item.id)) return;
    seenIds.add(item.id);
    items.push(item);
  };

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

        pushUnique({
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
        });
      }

      section.contents?.forEach((inner, idx) => {
        if (isResponsiveListItemNode(inner)) {
          pushUnique(mapResponsiveListItem(inner, idx));
        }
      });
      return;
    }

    if (isMusicShelfNode(section)) {
      section.contents?.forEach((node, idx) => {
        if (isResponsiveListItemNode(node)) {
          pushUnique(mapResponsiveListItem(node, idx));
        }
      });
    }
  });

  // Ensure shelf getters are included if present
  search.artists?.contents?.slice(0, 2).forEach((node, idx) => {
    pushUnique(mapResponsiveListItem(node, idx));
  });
  search.songs?.contents?.slice(0, 8).forEach((node, idx) => {
    pushUnique(mapResponsiveListItem(node, idx));
  });
  search.albums?.contents?.slice(0, 3).forEach((node, idx) => {
    pushUnique(mapResponsiveListItem(node, idx));
  });

  const qLower = rawQuery.trim().toLowerCase();
  const querySuggestions = Array.from(
    new Set(
      items
        .map((i) => i.title)
        .filter((t) => t.toLowerCase() !== qLower && t.toLowerCase().includes(qLower))
    )
  ).slice(0, 4);

  return {
    querySuggestions,
    items,
    source: 'innertube',
  };
}

export function buildLocalSuggestions(rawQuery: string): SearchSuggestionResponse {
  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) {
    return { querySuggestions: [], items: [], source: 'local' };
  }

  const matchingCollections: SearchSuggestionItem[] = Object.values(MOCK_COLLECTIONS)
    .filter(
      (c) =>
        c.title.toLowerCase().includes(trimmed) ||
        c.subtitle.toLowerCase().includes(trimmed)
    )
    .slice(0, 4)
    .map((col) => ({
      id: `col-${col.id}`,
      kind: col.kind === 'artist' ? 'artist' : col.kind === 'album' ? 'album' : 'playlist',
      title: col.title,
      subtitle: col.subtitle,
      cover: col.cover,
      collectionId: col.id,
    }));

  const matchingTracks: SearchSuggestionItem[] = MOCK_TRACKS.filter(
    (t) =>
      t.title.toLowerCase().includes(trimmed) ||
      t.artist.toLowerCase().includes(trimmed) ||
      t.album.toLowerCase().includes(trimmed)
  )
    .slice(0, 8)
    .map((track) => ({
      id: `local-${track.id}`,
      kind: 'song',
      title: track.title,
      subtitle: `Song • ${track.artist}`,
      cover: track.cover,
      explicit: track.explicit,
      track,
    }));

  const items = [...matchingCollections, ...matchingTracks];
  const seen = new Set<string>();
  const querySuggestions: string[] = [];

  for (const item of items) {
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
    items,
    source: 'local',
  };
}
