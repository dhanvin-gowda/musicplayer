import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

import type { CoverConfig, SpotifyTrack } from '@/data/mock-spotify';
import { buildPaletteCover } from '@/services/innertube-parser';
import { resolveStreamUrl } from '@/services/streamService';
import { getSupabaseClient } from '@/services/supabaseClient';

const USER_ID_STORAGE_KEY = '@musicplayer/user_id';
const LOCAL_SONGS_PREFIX = '@musicplayer/user_songs:';

export interface StoredUserSongRow {
  id: string;
  user_id: string;
  title: string;
  artist: string;
  album: string;
  duration_label: string;
  duration_sec: number;
  music_url: string;
  youtube_video_id: string | null;
  artwork_url: string | null;
  explicit: boolean;
  cover_colors: {
    colors?: [string, string];
    accentColor?: string;
  } | null;
  created_at?: string;
}

export interface StoredPlaybackTarget {
  musicUrl: string;
  youtubeVideoId?: string;
  track?: SpotifyTrack;
}

function canUseClientStorage(): boolean {
  if (Platform.OS !== 'web') return true;
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function isValidHttpUrl(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function extractYoutubeIdFromUrl(rawUrl?: string | null): string | undefined {
  if (!rawUrl) return undefined;
  try {
    const parsed = new URL(rawUrl.trim());
    if (
      parsed.hostname.includes('youtube.com') ||
      parsed.hostname.includes('music.youtube.com')
    ) {
      return parsed.searchParams.get('v')?.trim() || undefined;
    }
    if (parsed.hostname.includes('youtu.be')) {
      return parsed.pathname.replace(/^\/+/, '').trim() || undefined;
    }
  } catch {
    // Ignore invalid URL
  }
  return undefined;
}

function isEphemeralYoutubeStreamUrl(rawUrl: string): boolean {
  return rawUrl.includes('googlevideo.com/') || rawUrl.startsWith('/api/');
}

function buildCoverFromRow(row: StoredUserSongRow): CoverConfig {
  const palette = row.cover_colors;
  if (palette?.colors && palette.colors.length >= 2) {
    return {
      colors: [palette.colors[0], palette.colors[1]],
      accentColor: palette.accentColor ?? palette.colors[0],
      variant: 'album',
      imageUrl: row.artwork_url || undefined,
      iconName: 'musical-notes',
    };
  }
  return buildPaletteCover(
    `${row.title}-${row.artist}`,
    'album',
    row.artwork_url || undefined
  );
}

export function mapStoredRowToTrack(row: StoredUserSongRow): SpotifyTrack {
  const ytId =
    row.youtube_video_id?.trim() || extractYoutubeIdFromUrl(row.music_url);
  const directAudioUrl =
    !ytId && isValidHttpUrl(row.music_url) ? row.music_url.trim() : undefined;

  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    album: row.album || 'Single',
    durationLabel: row.duration_label || '3:20',
    durationSec: row.duration_sec > 0 ? row.duration_sec : 200,
    audioUrl: directAudioUrl,
    youtubeVideoId: ytId,
    explicit: Boolean(row.explicit),
    cover: buildCoverFromRow(row),
    lyricsPreview: [
      `${row.title} — ${row.artist}`,
      `Album: ${row.album || 'Single'}`,
      'Saved to your Supabase Music Library.',
    ],
  };
}

export type EmailLookupResult = 'exists' | 'not_found' | 'unknown';

/**
 * Checks whether an email is already registered in `public.app_users`.
 * Returns 'unknown' gracefully if Supabase is unconfigured, offline, or migration 002 is not applied.
 */
export async function checkEmailExistsInSupabase(
  rawEmail: string
): Promise<EmailLookupResult> {
  const email = rawEmail.trim().toLowerCase();
  if (!email) return 'unknown';

  const supabase = getSupabaseClient();
  if (!supabase) return 'unknown';

  try {
    const { data, error } = await supabase
      .from('app_users')
      .select('id')
      .ilike('email', email)
      .limit(1);

    if (error) {
      return 'unknown';
    }

    return Array.isArray(data) && data.length > 0 ? 'exists' : 'not_found';
  } catch {
    return 'unknown';
  }
}

/**
 * Registers or updates a user row in Supabase `app_users`.
 */
export async function syncAppUserRecord(
  userId: string,
  profile?: { email?: string; fullName?: string }
): Promise<void> {
  const cleanId = userId.trim();
  if (!cleanId) return;

  const supabase = getSupabaseClient();
  if (!supabase) return;

  const now = new Date().toISOString();
  const payload: Record<string, string> = {
    id: cleanId,
    last_seen_at: now,
  };
  if (profile?.email?.trim()) {
    payload.email = profile.email.trim().toLowerCase();
  }
  if (profile?.fullName?.trim()) {
    payload.full_name = profile.fullName.trim();
  }

  try {
    const { error } = await supabase
      .from('app_users')
      .upsert(payload, { onConflict: 'id' });

    // Fall back to base columns if migration 002_user_auth_emails.sql has not been applied yet
    if (error && (payload.email || payload.full_name)) {
      await supabase
        .from('app_users')
        .upsert({ id: cleanId, last_seen_at: now }, { onConflict: 'id' });
    }
  } catch {
    // Non-fatal if offline or migration has not been run yet
  }
}

/**
 * Checks if a unique userId is already stored; if not, creates one via expo-crypto
 * and registers/updates the user row in Supabase `app_users`.
 */
export async function ensureUserId(): Promise<string> {
  if (!canUseClientStorage()) {
    return Crypto.randomUUID();
  }

  let userId = (await AsyncStorage.getItem(USER_ID_STORAGE_KEY))?.trim() ?? '';
  if (!userId) {
    userId = Crypto.randomUUID();
    await AsyncStorage.setItem(USER_ID_STORAGE_KEY, userId);
  }

  await syncAppUserRecord(userId);

  return userId;
}

async function readLocalMirrorSongs(userId: string): Promise<SpotifyTrack[]> {
  if (!canUseClientStorage()) return [];
  try {
    const raw = await AsyncStorage.getItem(`${LOCAL_SONGS_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SpotifyTrack[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeLocalMirrorSongs(
  userId: string,
  songs: SpotifyTrack[]
): Promise<void> {
  if (!canUseClientStorage()) return;
  try {
    await AsyncStorage.setItem(
      `${LOCAL_SONGS_PREFIX}${userId}`,
      JSON.stringify(songs)
    );
  } catch {
    // Ignore local storage errors
  }
}

export async function fetchStoredUserSongs(
  userId: string
): Promise<SpotifyTrack[]> {
  const supabase = getSupabaseClient();
  if (supabase && userId) {
    try {
      const { data, error } = await supabase
        .from('user_songs')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(data)) {
        const tracks = (data as StoredUserSongRow[]).map(mapStoredRowToTrack);
        await writeLocalMirrorSongs(userId, tracks);
        return tracks;
      }
    } catch {
      // Fall back to local cache if network fails
    }
  }

  return readLocalMirrorSongs(userId);
}

/**
 * Ensures the track has a valid permanent music_url before persisting metadata
 * into Supabase `user_songs`.
 */
export async function resolvePersistableMusicUrl(
  track: SpotifyTrack
): Promise<{
  musicUrl: string;
  youtubeVideoId?: string;
  artworkUrl?: string;
  durationSec?: number;
}> {
  if (track.youtubeVideoId?.trim()) {
    const cleanId = track.youtubeVideoId.trim();
    return {
      musicUrl: `https://www.youtube.com/watch?v=${cleanId}`,
      youtubeVideoId: cleanId,
      artworkUrl: track.cover.imageUrl,
      durationSec: track.durationSec,
    };
  }

  if (
    track.audioUrl &&
    isValidHttpUrl(track.audioUrl) &&
    !isEphemeralYoutubeStreamUrl(track.audioUrl)
  ) {
    return {
      musicUrl: track.audioUrl.trim(),
      artworkUrl: track.cover.imageUrl,
      durationSec: track.durationSec,
    };
  }

  const resolved = await resolveStreamUrl(track);
  const ytId = resolved.youtubeVideoId?.trim();
  const musicUrl = ytId
    ? `https://www.youtube.com/watch?v=${ytId}`
    : isValidHttpUrl(resolved.streamUrl)
      ? resolved.streamUrl
      : '';

  if (!isValidHttpUrl(musicUrl)) {
    throw new Error(`No valid music URL available to save "${track.title}".`);
  }

  return {
    musicUrl,
    youtubeVideoId: ytId,
    artworkUrl: resolved.artworkUrl || track.cover.imageUrl,
    durationSec: resolved.durationSec || track.durationSec,
  };
}

export async function upsertStoredUserSong(
  userId: string,
  track: SpotifyTrack
): Promise<SpotifyTrack> {
  const { musicUrl, youtubeVideoId, artworkUrl, durationSec } =
    await resolvePersistableMusicUrl(track);

  const normalizedTrack: SpotifyTrack = {
    ...track,
    youtubeVideoId: youtubeVideoId ?? track.youtubeVideoId,
    audioUrl:
      !youtubeVideoId && isValidHttpUrl(musicUrl) ? musicUrl : track.audioUrl,
    durationSec: durationSec ?? track.durationSec,
    cover: artworkUrl
      ? { ...track.cover, imageUrl: artworkUrl }
      : track.cover,
  };

  const row: StoredUserSongRow = {
    id: track.id,
    user_id: userId,
    title: track.title,
    artist: track.artist,
    album: track.album || 'Single',
    duration_label: track.durationLabel || '3:20',
    duration_sec: normalizedTrack.durationSec,
    music_url: musicUrl,
    youtube_video_id: youtubeVideoId ?? null,
    artwork_url: artworkUrl ?? null,
    explicit: Boolean(track.explicit),
    cover_colors: {
      colors: [track.cover.colors[0], track.cover.colors[1]],
      accentColor: track.cover.accentColor,
    },
  };

  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.from('app_users').upsert(
      { id: userId, last_seen_at: new Date().toISOString() },
      { onConflict: 'id' }
    );

    const { error } = await supabase
      .from('user_songs')
      .upsert(row, { onConflict: 'user_id,id' });

    if (error) {
      throw new Error(error.message);
    }
  }

  const local = await readLocalMirrorSongs(userId);
  const updatedLocal = [
    normalizedTrack,
    ...local.filter((item) => item.id !== normalizedTrack.id),
  ];
  await writeLocalMirrorSongs(userId, updatedLocal);

  return normalizedTrack;
}

export async function deleteStoredUserSong(
  userId: string,
  trackId: string
): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      await supabase
        .from('user_songs')
        .delete()
        .eq('user_id', userId)
        .eq('id', trackId);
    } catch {
      // Ignore network error and still update local mirror
    }
  }

  const local = await readLocalMirrorSongs(userId);
  await writeLocalMirrorSongs(
    userId,
    local.filter((item) => item.id !== trackId)
  );
}

/**
 * Fetches the authoritative stored music_url from Supabase when a user clicks a
 * saved track in Library so playback uses the fetched URL.
 */
export async function fetchSongPlaybackUrl(
  userId: string,
  trackId: string
): Promise<StoredPlaybackTarget | null> {
  const supabase = getSupabaseClient();
  if (!supabase || !userId || !trackId) {
    return null;
  }

  try {
    const { data, error } = await supabase
      .from('user_songs')
      .select('*')
      .eq('user_id', userId)
      .eq('id', trackId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    const row = data as StoredUserSongRow;
    const ytId =
      row.youtube_video_id?.trim() || extractYoutubeIdFromUrl(row.music_url);

    return {
      musicUrl: row.music_url,
      youtubeVideoId: ytId,
      track: mapStoredRowToTrack(row),
    };
  } catch {
    return null;
  }
}
