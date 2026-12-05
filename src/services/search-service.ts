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
  source: 'itunes' | 'local';
}

interface ITunesResult {
  wrapperType?: string;
  kind?: string;
  trackId?: number;
  collectionId?: number;
  artistId?: number;
  trackName?: string;
  collectionName?: string;
  artistName?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  trackTimeMillis?: number;
  trackExplicitness?: string;
  collectionExplicitness?: string;
}

interface ITunesApiPayload {
  resultCount?: number;
  results?: ITunesResult[];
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

const CACHE_LIMIT = 60;
const searchCache = new Map<string, SearchSuggestionResponse>();

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function upscaleArtwork(url?: string): string | undefined {
  if (!url) return undefined;
  return url.replace(/\/\d+x\d+bb\./, '/600x600bb.');
}

function formatDurationMs(ms?: number): { label: string; sec: number } {
  if (!ms || ms <= 0) {
    return { label: '3:20', sec: 200 };
  }
  const totalSec = Math.round(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const rem = totalSec % 60;
  return {
    label: `${mins}:${rem < 10 ? '0' : ''}${rem}`,
    sec: totalSec,
  };
}

function buildPaletteCover(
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
    imageUrl,
    label,
    iconName: variant === 'artist' ? 'sparkles' : 'musical-notes',
  };
}

function buildQuerySuggestions(
  rawQuery: string,
  titles: string[],
  artists: string[]
): string[] {
  const q = rawQuery.trim().toLowerCase();
  const seen = new Set<string>();
  const suggestions: string[] = [];

  const pushUnique = (value: string) => {
    const clean = value.trim();
    const key = clean.toLowerCase();
    if (!clean || key === q || seen.has(key)) return;
    seen.add(key);
    suggestions.push(clean);
  };

  for (const artist of artists) {
    if (artist.toLowerCase().includes(q)) {
      pushUnique(artist);
    }
    if (suggestions.length >= 2) break;
  }

  for (const title of titles) {
    if (title.toLowerCase().includes(q)) {
      pushUnique(title);
    }
    if (suggestions.length >= 4) break;
  }

  // Fallback fill from top titles/artists if API matched phonetically
  for (const title of titles) {
    if (suggestions.length >= 4) break;
    pushUnique(title);
  }

  return suggestions.slice(0, 4);
}

function buildLocalSuggestions(rawQuery: string): SearchSuggestionResponse {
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
  const titles = items.map((item) => item.title);
  const artists = matchingTracks.map((item) => item.track?.artist ?? '');

  return {
    querySuggestions: buildQuerySuggestions(rawQuery, titles, artists),
    items,
    source: 'local',
  };
}

export async function searchSuggestions(
  rawQuery: string,
  signal?: AbortSignal
): Promise<SearchSuggestionResponse> {
  const normalizedKey = rawQuery.trim().toLowerCase();
  if (!normalizedKey) {
    return { querySuggestions: [], items: [], source: 'local' };
  }

  const cached = searchCache.get(normalizedKey);
  if (cached) {
    return cached;
  }

  const encoded = encodeURIComponent(rawQuery.trim());
  const songsUrl = `https://itunes.apple.com/search?term=${encoded}&media=music&entity=song&limit=12`;
  const albumsUrl = `https://itunes.apple.com/search?term=${encoded}&media=music&entity=album&limit=4`;

  try {
    const [songsRes, albumsRes] = await Promise.allSettled([
      fetch(songsUrl, { signal }),
      fetch(albumsUrl, { signal }),
    ]);

    if (signal?.aborted) {
      return buildLocalSuggestions(rawQuery);
    }

    const songData: ITunesApiPayload =
      songsRes.status === 'fulfilled' && songsRes.value.ok
        ? await songsRes.value.json()
        : {};
    const albumData: ITunesApiPayload =
      albumsRes.status === 'fulfilled' && albumsRes.value.ok
        ? await albumsRes.value.json()
        : {};

    const songsRaw = (songData.results ?? []).filter((r) => r.trackName && r.artistName);
    const albumsRaw = (albumData.results ?? []).filter(
      (r) => r.collectionName && r.artistName
    );

    if (songsRaw.length === 0 && albumsRaw.length === 0) {
      const localFallback = buildLocalSuggestions(rawQuery);
      return localFallback;
    }

    // Build top unique artists from song/album hits for Spotify-like Artist rows
    const artistMap = new Map<string, SearchSuggestionItem>();
    for (const entry of songsRaw) {
      const artistName = entry.artistName!;
      const key = artistName.toLowerCase();
      if (!artistMap.has(key)) {
        const artUrl = upscaleArtwork(entry.artworkUrl100 ?? entry.artworkUrl60);
        artistMap.set(key, {
          id: `artist-${entry.artistId ?? key}`,
          kind: 'artist',
          title: artistName,
          subtitle: 'Artist',
          cover: buildPaletteCover(
            artistName,
            'artist',
            artUrl,
            artistName.slice(0, 2).toUpperCase()
          ),
        });
      }
      if (artistMap.size >= 2) break;
    }

    const songItems: SearchSuggestionItem[] = songsRaw.map((entry, idx) => {
      const title = entry.trackName!;
      const artist = entry.artistName!;
      const album = entry.collectionName ?? 'Single';
      const artUrl = upscaleArtwork(entry.artworkUrl100 ?? entry.artworkUrl60);
      const duration = formatDurationMs(entry.trackTimeMillis);
      const cover = buildPaletteCover(`${title}-${artist}`, 'album', artUrl);
      const track: SpotifyTrack = {
        id: `itunes-${entry.trackId ?? `${idx}-${title}`}`,
        title,
        artist,
        album,
        durationLabel: duration.label,
        durationSec: duration.sec,
        explicit: entry.trackExplicitness === 'explicit',
        cover,
        lyricsPreview: [
          `${title} — ${artist}`,
          `From the release "${album}"`,
          'Lyrics preview unavailable in UI-only mode.',
        ],
      };

      return {
        id: track.id,
        kind: 'song',
        title,
        subtitle: `Song • ${artist}`,
        cover,
        explicit: track.explicit,
        track,
      };
    });

    const albumItems: SearchSuggestionItem[] = albumsRaw.slice(0, 3).map((entry, idx) => {
      const title = entry.collectionName!;
      const artist = entry.artistName!;
      const artUrl = upscaleArtwork(entry.artworkUrl100 ?? entry.artworkUrl60);
      return {
        id: `album-${entry.collectionId ?? `${idx}-${title}`}`,
        kind: 'album',
        title,
        subtitle: `Album • ${artist}`,
        explicit: entry.collectionExplicitness === 'explicit',
        cover: buildPaletteCover(`${title}-${artist}`, 'album', artUrl),
      };
    });

    // Mix results like Spotify: Top matching local playlist/artist + top artist + songs + albums
    const localCols = buildLocalSuggestions(rawQuery).items.filter(
      (item) => item.kind === 'playlist'
    );

    const artistList = Array.from(artistMap.values());
    const combined: SearchSuggestionItem[] = [
      ...artistList.slice(0, 1),
      ...songItems.slice(0, 4),
      ...albumItems.slice(0, 2),
      ...artistList.slice(1, 2),
      ...localCols.slice(0, 2),
      ...songItems.slice(4),
    ];

    const querySuggestions = buildQuerySuggestions(
      rawQuery,
      [...songsRaw.map((s) => s.trackName!), ...albumsRaw.map((a) => a.collectionName!)],
      songsRaw.map((s) => s.artistName!)
    );

    const response: SearchSuggestionResponse = {
      querySuggestions,
      items: combined,
      source: 'itunes',
    };

    if (searchCache.size >= CACHE_LIMIT) {
      const oldestKey = searchCache.keys().next().value;
      if (oldestKey) searchCache.delete(oldestKey);
    }
    searchCache.set(normalizedKey, response);

    return response;
  } catch {
    return buildLocalSuggestions(rawQuery);
  }
}
