import Constants from 'expo-constants';

import type { CoverConfig, SpotifyTrack } from '@/data/mock-spotify';
import { awaitWithAbort } from '@/services/asyncHelpers';
import { searchSuggestions } from '@/services/search-service';
import {
  invalidateYouTubeAudioStream,
  resolveYouTubeAudioStream,
  warmYouTubeAudioStream,
} from '@/services/youtubeAudioExtractor';

export interface ResolvedStream {
  kind: 'audio' | 'youtube';
  streamUrl: string;
  headers?: Record<string, string>;
  youtubeVideoId?: string;
  fallbackYoutubeVideoId?: string;
  jamendoId?: string;
  title: string;
  artist: string;
  album?: string;
  durationSec?: number;
  artworkUrl?: string;
}

export interface JamendoTrackResult {
  id?: string;
  name?: string;
  duration?: number;
  artist_id?: string;
  artist_name?: string;
  album_name?: string;
  image?: string;
  album_image?: string;
  audio?: string;
  musicinfo?: {
    tags?: {
      genres?: string[];
      instruments?: string[];
      vartags?: string[];
    };
  };
}

export interface RankedJamendoSearchResult {
  directTracks: SpotifyTrack[];
  similarTracks: SpotifyTrack[];
}

interface JamendoTracksPayload {
  results?: JamendoTrackResult[];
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

const CACHE_LIMIT = 100;
const streamCache = new Map<string, ResolvedStream>();
const inFlightStreamResolutions = new Map<string, Promise<ResolvedStream>>();
const playableSearchCache = new Map<string, SpotifyTrack[]>();
const rankedJamendoCache = new Map<string, RankedJamendoSearchResult>();

function getJamendoClientId(): string {
  const fromExtra = Constants.expoConfig?.extra?.jamendoClientId;
  if (typeof fromExtra === 'string' && fromExtra.trim().length > 0) {
    return fromExtra.trim();
  }
  const fromPublicEnv = process.env.EXPO_PUBLIC_JAMENDO_CLIENT_ID;
  return typeof fromPublicEnv === 'string' ? fromPublicEnv.trim() : '';
}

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

function buildPaletteCover(
  seed: string,
  imageUrl?: string
): CoverConfig {
  const palette = ACCENT_PALETTES[hashString(seed) % ACCENT_PALETTES.length];
  return {
    colors: [palette[0], palette[1]],
    accentColor: palette[2],
    variant: 'album',
    imageUrl: imageUrl || undefined,
    iconName: 'musical-notes',
  };
}

export function normalizeMatchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\b(feat\.?|ft\.?|featuring)\b.*$/i, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(value: string): string[] {
  return normalizeMatchText(value)
    .split(' ')
    .filter((token) => token.length > 0);
}

function hasArtistOverlap(candidateArtist: string, trackArtist: string): boolean {
  const normCandidate = normalizeMatchText(candidateArtist);
  if (!normCandidate) return false;

  const artistParts = trackArtist
    .split(/,|&|\band\b|\bfeat\.?\b|\bft\.?\b/i)
    .map((part) => normalizeMatchText(part))
    .filter((part) => part.length >= 2 && part !== 'artist' && part !== 'independent artist');

  if (artistParts.length === 0) return false;

  for (const part of artistParts) {
    if (normCandidate === part || normCandidate.includes(part) || part.includes(normCandidate)) {
      return true;
    }
    const partTokens = part.split(' ').filter((t) => t.length >= 3);
    const candTokens = new Set(normCandidate.split(' '));
    if (partTokens.length > 0 && partTokens.every((t) => candTokens.has(t))) {
      return true;
    }
  }

  return false;
}

/**
 * Strictly scores Jamendo results against the requested track's title and artist.
 * Returns null if no candidate passes strict verification so wrong audio is never played.
 */
export function pickBestMatch(
  results: JamendoTrackResult[],
  track: SpotifyTrack
): JamendoTrackResult | null {
  if (results.length === 0) return null;

  const targetTitle = normalizeMatchText(track.title);
  const targetTokens = tokenize(track.title);
  if (!targetTitle || targetTokens.length === 0) return null;

  let best: JamendoTrackResult | null = null;
  let bestScore = 0;

  for (const item of results) {
    if (!item.audio || !item.name) continue;

    const candTitle = normalizeMatchText(item.name);
    const candTokens = tokenize(item.name);
    if (!candTitle || candTokens.length === 0) continue;

    const exactTitleMatch = candTitle === targetTitle;
    const candSet = new Set(candTokens);
    const targetSet = new Set(targetTokens);

    let overlapCount = 0;
    for (const token of targetSet) {
      if (candSet.has(token)) overlapCount += 1;
    }

    const titleRecall = overlapCount / targetSet.size;
    const titlePrecision = overlapCount / candSet.size;
    const artistMatched = hasArtistOverlap(item.artist_name ?? '', track.artist);

    // Must have strong title match AND matching artist
    const strongTitleMatch =
      exactTitleMatch || (titleRecall >= 0.85 && titlePrecision >= 0.65);

    if (!strongTitleMatch || !artistMatched) {
      continue;
    }

    let score = artistMatched ? 5 : 0;
    if (exactTitleMatch) score += 6;
    else score += Math.round(titleRecall * 3 + titlePrecision * 2);

    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }

  return best;
}

async function queryJamendoTracks(
  clientId: string,
  params: Record<string, string>,
  signal?: AbortSignal,
  limit = 10
): Promise<JamendoTrackResult[]> {
  const qs = new URLSearchParams({
    client_id: clientId,
    format: 'json',
    limit: String(limit),
    audioformat: 'mp32',
    imagesize: '400',
    ...params,
  });

  const url = `https://api.jamendo.com/v3.0/tracks/?${qs.toString()}`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Jamendo API error (${res.status}).`);
  }

  const payload: JamendoTracksPayload = await res.json();
  return (payload.results ?? []).filter(
    (entry) => typeof entry.audio === 'string' && entry.audio.length > 0
  );
}

export function invalidateCachedStream(
  trackId: string,
  youtubeVideoId?: string
): void {
  streamCache.delete(trackId);
  if (youtubeVideoId) {
    invalidateYouTubeAudioStream(youtubeVideoId);
  }
}

function isEphemeralYoutubeUrl(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  return rawUrl.includes('googlevideo.com/') || rawUrl.startsWith('/api/');
}

export function peekCachedStream(track: SpotifyTrack): ResolvedStream | null {
  if (track.audioUrl && !(track.youtubeVideoId && isEphemeralYoutubeUrl(track.audioUrl))) {
    return {
      kind: 'audio',
      streamUrl: track.audioUrl,
      title: track.title,
      artist: track.artist,
      album: track.album,
      durationSec: track.durationSec,
      artworkUrl: track.cover.imageUrl,
    };
  }
  return streamCache.get(track.id) ?? null;
}

function cacheResolvedStream(trackId: string, resolved: ResolvedStream): void {
  if (streamCache.size >= CACHE_LIMIT) {
    const oldest = streamCache.keys().next().value;
    if (oldest) streamCache.delete(oldest);
  }
  streamCache.set(trackId, resolved);
}

async function resolveFromYoutubeVideoId(
  track: SpotifyTrack,
  videoId: string,
  signal?: AbortSignal,
  fallbackDurationSec?: number,
  fallbackArtworkUrl?: string
): Promise<ResolvedStream> {
  const extracted = await resolveYouTubeAudioStream(videoId, signal);
  if (extracted?.url) {
    return {
      kind: 'audio',
      streamUrl: extracted.url,
      headers: extracted.headers,
      youtubeVideoId: videoId,
      fallbackYoutubeVideoId: videoId,
      title: track.title,
      artist: track.artist,
      album: track.album,
      durationSec: extracted.durationSec || fallbackDurationSec || track.durationSec,
      artworkUrl: track.cover.imageUrl || fallbackArtworkUrl,
    };
  }

  return {
    kind: 'youtube',
    streamUrl: `https://www.youtube.com/watch?v=${videoId}`,
    youtubeVideoId: videoId,
    fallbackYoutubeVideoId: videoId,
    title: track.title,
    artist: track.artist,
    album: track.album,
    durationSec: fallbackDurationSec || track.durationSec,
    artworkUrl: track.cover.imageUrl || fallbackArtworkUrl,
  };
}

/**
 * Warms the underlying audio extraction cache for an upcoming queue track in the background.
 */
export async function warmTrackStream(
  track: SpotifyTrack,
  signal?: AbortSignal
): Promise<void> {
  if (track.audioUrl || signal?.aborted) return;
  if (track.youtubeVideoId) {
    await warmYouTubeAudioStream(track.youtubeVideoId, signal);
    return;
  }
  await resolveStreamUrl(track, signal).catch(() => {});
}

/**
 * Resolves a playable full-song audio URL for both Jamendo and YouTube/InnerTube tracks
 * so both can play through expo-audio with lock-screen & background support.
 */
export async function resolveStreamUrl(
  track: SpotifyTrack,
  signal?: AbortSignal
): Promise<ResolvedStream> {
  if (track.audioUrl && !(track.youtubeVideoId && isEphemeralYoutubeUrl(track.audioUrl))) {
    return {
      kind: 'audio',
      streamUrl: track.audioUrl,
      title: track.title,
      artist: track.artist,
      album: track.album,
      durationSec: track.durationSec,
      artworkUrl: track.cover.imageUrl,
    };
  }

  const cached = streamCache.get(track.id);
  if (cached) {
    return cached;
  }

  let flightPromise = inFlightStreamResolutions.get(track.id);
  if (!flightPromise) {
    const runResolution = async (): Promise<ResolvedStream> => {
      if (track.youtubeVideoId) {
        const resolvedYt = await resolveFromYoutubeVideoId(
          track,
          track.youtubeVideoId
        );
        cacheResolvedStream(track.id, resolvedYt);
        return resolvedYt;
      }

      const cleanTitle = normalizeMatchText(track.title) || track.title.trim();
      const primaryArtist = normalizeMatchText(track.artist.split(',')[0] ?? '');

      // Try resolving the exact song via InnerTube first
      try {
        const query = primaryArtist ? `${cleanTitle} ${primaryArtist}` : cleanTitle;
        const ytRes = await searchSuggestions(query, undefined, 'search');
        const ytMatch = ytRes.items.find((item) => item.track?.youtubeVideoId);
        if (ytMatch?.track?.youtubeVideoId) {
          const resolvedYt = await resolveFromYoutubeVideoId(
            track,
            ytMatch.track.youtubeVideoId,
            undefined,
            ytMatch.track.durationSec,
            ytMatch.track.cover.imageUrl
          );
          cacheResolvedStream(track.id, resolvedYt);
          return resolvedYt;
        }
      } catch {
        // Fall through to strict Jamendo match if InnerTube search fails
      }

      const clientId = getJamendoClientId();
      if (!clientId) {
        throw new Error(`Unable to resolve playback stream for "${track.title}".`);
      }

      const combinedQuery = primaryArtist ? `${cleanTitle} ${primaryArtist}` : cleanTitle;

      let candidates = await queryJamendoTracks(
        clientId,
        { search: combinedQuery },
        undefined,
        8
      );

      let match = pickBestMatch(candidates, track);

      if (!match) {
        candidates = await queryJamendoTracks(
          clientId,
          { namesearch: cleanTitle },
          undefined,
          8
        );
        match = pickBestMatch(candidates, track);
      }

      if (!match || !match.audio) {
        throw new Error(
          `No playable stream found for "${track.title}".`
        );
      }

      const resolved: ResolvedStream = {
        kind: 'audio',
        streamUrl: match.audio,
        jamendoId: match.id,
        title: match.name?.trim() || track.title,
        artist: match.artist_name?.trim() || track.artist,
        album: match.album_name?.trim() || track.album,
        durationSec:
          match.duration && match.duration > 0 ? Math.round(match.duration) : track.durationSec,
        artworkUrl: match.album_image || match.image || track.cover.imageUrl,
      };

      cacheResolvedStream(track.id, resolved);
      return resolved;
    };

    flightPromise = runResolution().finally(() => {
      inFlightStreamResolutions.delete(track.id);
    });
    inFlightStreamResolutions.set(track.id, flightPromise);
  }

  return awaitWithAbort(flightPromise, signal);
}

/**
 * Attempts to find an alternate embeddable YouTube video (e.g., official video / lyric upload)
 * when the initial YouTube Music track ID has embedding disabled (Error 101 / 150).
 */
export async function resolveEmbeddableVideoFallback(
  track: SpotifyTrack,
  failedVideoId: string,
  signal?: AbortSignal
): Promise<ResolvedStream | null> {
  const cleanTitle = normalizeMatchText(track.title) || track.title.trim();
  const primaryArtist = normalizeMatchText(track.artist.split(',')[0] ?? '');
  const query = primaryArtist
    ? `${cleanTitle} ${primaryArtist} official video`
    : `${cleanTitle} lyrics`;

  try {
    const ytRes = await searchSuggestions(query, signal, 'search');
    const alt = ytRes.items.find(
      (item) =>
        item.track?.youtubeVideoId &&
        item.track.youtubeVideoId !== failedVideoId
    );
    if (alt?.track?.youtubeVideoId) {
      return resolveFromYoutubeVideoId(
        track,
        alt.track.youtubeVideoId,
        signal,
        alt.track.durationSec,
        alt.track.cover.imageUrl
      );
    }
  } catch {
    // Ignore fallback lookup errors
  }

  // Try strict Jamendo fallback if available
  const clientId = getJamendoClientId();
  if (clientId) {
    try {
      const combinedQuery = primaryArtist ? `${cleanTitle} ${primaryArtist}` : cleanTitle;
      const candidates = await queryJamendoTracks(
        clientId,
        { search: combinedQuery },
        signal,
        6
      );
      const match = pickBestMatch(candidates, track);
      if (match?.audio) {
        return {
          kind: 'audio',
          streamUrl: match.audio,
          jamendoId: match.id,
          title: track.title,
          artist: track.artist,
          album: track.album,
          durationSec:
            match.duration && match.duration > 0
              ? Math.round(match.duration)
              : track.durationSec,
          artworkUrl: track.cover.imageUrl || match.album_image || match.image,
        };
      }
    } catch {
      // Ignore
    }
  }

  return null;
}

function mapJamendoEntryToTrack(
  entry: JamendoTrackResult,
  idx: number,
  subtitleNote = 'Full-length Creative Commons stream via Jamendo.'
): SpotifyTrack {
  const title = entry.name?.trim() || 'Untitled Track';
  const artist = entry.artist_name?.trim() || 'Independent Artist';
  const album = entry.album_name?.trim() || 'Single';
  const imageUrl = entry.album_image || entry.image || undefined;
  const duration = formatDurationSec(entry.duration);

  return {
    id: `jamendo-${entry.id ?? `${idx}-${title}`}`,
    title,
    artist,
    album,
    durationLabel: duration.label,
    durationSec: duration.sec,
    audioUrl: entry.audio,
    explicit: false,
    cover: buildPaletteCover(`${title}-${artist}`, imageUrl),
    lyricsPreview: [`${title} — ${artist}`, `Album: ${album}`, subtitleNote],
  };
}

function scoreJamendoEntry(entry: JamendoTrackResult, rawQuery: string): number {
  const normQuery = normalizeMatchText(rawQuery);
  const queryTokens = tokenize(rawQuery);
  if (!normQuery || queryTokens.length === 0) return 0;

  const title = normalizeMatchText(entry.name ?? '');
  const artist = normalizeMatchText(entry.artist_name ?? '');
  const combined = `${title} ${artist}`.trim();
  const titleTokens = new Set(tokenize(entry.name ?? ''));
  const combinedTokens = new Set(tokenize(combined));

  let score = 0;
  if (title === normQuery) score += 140;
  else if (artist === normQuery) score += 110;
  else if (title.startsWith(normQuery)) score += 85;
  else if (title.includes(normQuery)) score += 60;
  else if (combined.includes(normQuery)) score += 48;

  let combinedHits = 0;
  let titleHits = 0;
  for (const t of queryTokens) {
    if (combinedTokens.has(t)) combinedHits += 1;
    if (titleTokens.has(t)) titleHits += 1;
  }

  score += (combinedHits / queryTokens.length) * 50;
  score += (titleHits / queryTokens.length) * 30;
  return score;
}

/**
 * Searches Jamendo for direct playable matches sorted by similarity at the top,
 * followed by stylistically similar Jamendo tracks using genre/mood tags or artist.
 */
export async function searchPlayableJamendoRanked(
  rawQuery: string,
  signal?: AbortSignal
): Promise<RankedJamendoSearchResult> {
  const trimmed = rawQuery.trim();
  const cacheKey = trimmed.toLowerCase();
  if (!trimmed) return { directTracks: [], similarTracks: [] };

  const cached = rankedJamendoCache.get(cacheKey);
  if (cached) return cached;

  const clientId = getJamendoClientId();
  if (!clientId) return { directTracks: [], similarTracks: [] };

  const rawDirect = await queryJamendoTracks(
    clientId,
    {
      search: trimmed,
      include: 'musicinfo',
    },
    signal,
    18
  );

  const scoredDirect = [...rawDirect].sort(
    (a, b) => scoreJamendoEntry(b, trimmed) - scoreJamendoEntry(a, trimmed)
  );
  const directTracks = scoredDirect.map((entry, idx) =>
    mapJamendoEntryToTrack(entry, idx)
  );

  const directIds = new Set(scoredDirect.map((e) => e.id).filter(Boolean));
  const topEntry = scoredDirect[0];
  let similarRaw: JamendoTrackResult[] = [];

  if (topEntry && !signal?.aborted) {
    const genres = topEntry.musicinfo?.tags?.genres ?? [];
    const vartags = topEntry.musicinfo?.tags?.vartags ?? [];
    const tagList = [...genres, ...vartags].filter(Boolean).slice(0, 3);

    try {
      if (tagList.length > 0) {
        similarRaw = await queryJamendoTracks(
          clientId,
          {
            fuzzytags: tagList.join('+'),
            order: 'popularity_total',
          },
          signal,
          16
        );
      } else if (topEntry.artist_name) {
        similarRaw = await queryJamendoTracks(
          clientId,
          {
            search: topEntry.artist_name,
            order: 'popularity_total',
          },
          signal,
          14
        );
      }
    } catch {
      similarRaw = [];
    }
  }

  const similarTracks = similarRaw
    .filter((entry) => !entry.id || !directIds.has(entry.id))
    .slice(0, 14)
    .map((entry, idx) =>
      mapJamendoEntryToTrack(
        entry,
        idx,
        'Similar Creative Commons track via Jamendo.'
      )
    );

  const result: RankedJamendoSearchResult = { directTracks, similarTracks };
  if (rankedJamendoCache.size >= CACHE_LIMIT) {
    const oldest = rankedJamendoCache.keys().next().value;
    if (oldest) rankedJamendoCache.delete(oldest);
  }
  rankedJamendoCache.set(cacheKey, result);
  playableSearchCache.set(cacheKey, directTracks);

  return result;
}

/**
 * Searches Jamendo directly for playable full-length tracks matching `rawQuery`.
 */
export async function searchPlayableJamendoTracks(
  rawQuery: string,
  signal?: AbortSignal
): Promise<SpotifyTrack[]> {
  const { directTracks } = await searchPlayableJamendoRanked(rawQuery, signal);
  return directTracks;
}
