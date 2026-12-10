import { create } from 'zustand';

import { MOCK_TRACKS, type SpotifyTrack } from '@/data/mock-spotify';
import {
  audioService,
  type AudioStatusSnapshot,
  type PlaylistAdjacentEntry,
} from '@/services/audioService';
import {
  invalidateCachedStream,
  peekCachedStream,
  resolveEmbeddableVideoFallback,
  resolveStreamUrl,
  type ResolvedStream,
} from '@/services/streamService';
import {
  deleteStoredUserSong,
  ensureUserId,
  fetchSongPlaybackUrl,
  fetchStoredUserSongs,
  syncAppUserRecord,
  upsertStoredUserSong,
} from '@/services/userLibraryService';

export type RepeatMode = 'off' | 'all' | 'one';
export type PlaybackStatus =
  | 'idle'
  | 'resolving'
  | 'buffering'
  | 'playing'
  | 'paused'
  | 'error';

export interface PlayerState {
  currentTrack: SpotifyTrack;
  currentSourceTitle: string;
  queue: SpotifyTrack[];
  playbackStatus: PlaybackStatus;
  isPlaying: boolean;
  isBuffering: boolean;
  isResolving: boolean;
  hasLoadedStream: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  userId: string | null;
  savedSongs: SpotifyTrack[];
  isLoadingLibrary: boolean;
  likedTrackIds: Record<string, boolean>;
  isNowPlayingOpen: boolean;
  error: string | null;
  initialize: () => Promise<void>;
  syncUserIdentity: (authUserId: string | null) => Promise<void>;
  refreshSavedSongs: () => Promise<void>;
  playStoredLibrarySong: (
    track: SpotifyTrack,
    nextQueue?: SpotifyTrack[]
  ) => Promise<void>;
  toggleSaveTrack: (track: SpotifyTrack) => Promise<void>;
  selectTrack: (
    track: SpotifyTrack,
    sourceTitle?: string,
    nextQueue?: SpotifyTrack[]
  ) => Promise<void>;
  play: () => void;
  pause: () => void;
  resume: () => void;
  togglePlay: () => void;
  seek: (seconds: number) => Promise<void>;
  setProgressRatio: (ratio: number) => void;
  setVolume: (volume: number) => void;
  skipNext: () => void;
  skipPrevious: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  toggleLike: (trackId: string) => void;
  openNowPlaying: () => void;
  closeNowPlaying: () => void;
  clearError: () => void;
}

let isInitialized = false;
let isLibraryInitialized = false;
let activeAbortController: AbortController | null = null;
let activeRequestSeq = 0;
let handledFinish = false;
let fallbackAttemptedTrackId: string | null = null;

function isAbortError(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.name === 'AbortError' || err.message.toLowerCase().includes('aborted'))
  );
}

function toLockScreenMetadata(track: SpotifyTrack) {
  return {
    title: track.title,
    artist: track.artist,
    albumTitle: track.album,
    artworkUrl: track.cover.imageUrl,
  };
}

function toAdjacentEntry(
  track: SpotifyTrack,
  resolved: ResolvedStream | null
): PlaylistAdjacentEntry | null {
  if (!resolved || resolved.kind !== 'audio') return null;
  return {
    trackId: track.id,
    source: {
      uri: resolved.streamUrl,
      headers: resolved.headers,
      name: track.title,
    },
    metadata: toLockScreenMetadata(track),
  };
}

function getAdjacentTracks(
  queue: SpotifyTrack[],
  currentTrackId: string,
  repeatMode: RepeatMode
): { prev: SpotifyTrack | null; next: SpotifyTrack | null } {
  const list = queue.length > 0 ? queue : MOCK_TRACKS;
  const idx = list.findIndex((t) => t.id === currentTrackId);
  if (idx === -1) return { prev: null, next: null };

  const prev =
    idx > 0
      ? list[idx - 1]
      : repeatMode === 'all' && list.length > 1
        ? list[list.length - 1]
        : null;
  const next =
    idx < list.length - 1
      ? list[idx + 1]
      : repeatMode === 'all' && list.length > 1
        ? list[0]
        : null;

  return { prev, next };
}

export const usePlayerStore = create<PlayerState>((set, get) => {
  const preResolveNextForLockScreen = (
    currentTrackId: string,
    requestSeq: number,
    signal: AbortSignal
  ) => {
    const { queue, repeatMode } = get();
    const { next } = getAdjacentTracks(queue, currentTrackId, repeatMode);
    if (!next || next.id === currentTrackId) return;

    const cached = peekCachedStream(next);
    if (cached) {
      const entry = toAdjacentEntry(next, cached);
      if (entry) audioService.appendNextTrack(entry);
      return;
    }

    void resolveStreamUrl(next, signal)
      .then((resolved) => {
        if (signal.aborted || requestSeq !== activeRequestSeq) return;
        const entry = toAdjacentEntry(next, resolved);
        if (entry) {
          audioService.appendNextTrack(entry);
        }
      })
      .catch(() => {
        // Ignore background pre-resolve errors
      });
  };

  const handleStatusUpdate = (snapshot: AudioStatusSnapshot) => {
    const state = get();

    // Ignore status events while resolving a brand-new track stream
    if (state.isResolving) return;

    if (snapshot.error) {
      if (snapshot.error.startsWith('EMBED_DISABLED:')) {
        const readableMsg =
          snapshot.error.split(':').slice(2).join(':') ||
          'YouTube embed playback is disabled by the track owner.';
        const failedVideoId = state.currentTrack.youtubeVideoId;

        if (failedVideoId && fallbackAttemptedTrackId !== state.currentTrack.id) {
          fallbackAttemptedTrackId = state.currentTrack.id;
          const requestSeq = ++activeRequestSeq;
          if (activeAbortController) {
            activeAbortController.abort();
          }
          const controller = new AbortController();
          activeAbortController = controller;

          set({
            isResolving: true,
            isBuffering: true,
            isPlaying: false,
            playbackStatus: 'resolving',
            error: null,
          });

          void resolveEmbeddableVideoFallback(
            state.currentTrack,
            failedVideoId,
            controller.signal
          )
            .then(async (alt) => {
              if (controller.signal.aborted || requestSeq !== activeRequestSeq) {
                return;
              }
              if (!alt) {
                set({
                  isResolving: false,
                  isBuffering: false,
                  isPlaying: false,
                  playbackStatus: 'error',
                  error: readableMsg,
                });
                return;
              }
              set({
                isResolving: false,
                hasLoadedStream: true,
                playbackStatus: 'buffering',
              });
              await audioService.loadAndPlay(
                {
                  kind: alt.kind,
                  streamUrl: alt.streamUrl,
                  headers: alt.headers,
                  youtubeVideoId: alt.youtubeVideoId,
                  trackId: state.currentTrack.id,
                },
                toLockScreenMetadata(state.currentTrack),
                get().volume
              );
            })
            .catch(() => {
              if (controller.signal.aborted || requestSeq !== activeRequestSeq) {
                return;
              }
              set({
                isResolving: false,
                isBuffering: false,
                isPlaying: false,
                playbackStatus: 'error',
                error: readableMsg,
              });
            });
          return;
        }

        set({
          isPlaying: false,
          isBuffering: false,
          playbackStatus: 'error',
          error: readableMsg,
        });
        return;
      }

      if (!snapshot.error.startsWith('EMBED_DISABLED:') && state.currentTrack.youtubeVideoId && fallbackAttemptedTrackId !== state.currentTrack.id) {
        fallbackAttemptedTrackId = state.currentTrack.id;
        invalidateCachedStream(state.currentTrack.id, state.currentTrack.youtubeVideoId);
        const videoId = state.currentTrack.youtubeVideoId;
        set({
          isResolving: false,
          hasLoadedStream: true,
          playbackStatus: 'buffering',
          error: null,
        });
        void audioService.loadAndPlay(
          {
            kind: 'youtube',
            streamUrl: `https://www.youtube.com/watch?v=${videoId}`,
            youtubeVideoId: videoId,
            trackId: state.currentTrack.id,
          },
          toLockScreenMetadata(state.currentTrack),
          get().volume
        );
        return;
      }

      set({
        isPlaying: false,
        isBuffering: false,
        playbackStatus: 'error',
        error: snapshot.error,
      });
      return;
    }

    if (!snapshot.didJustFinish) {
      handledFinish = false;
    }

    const nextDuration =
      snapshot.duration > 0 ? snapshot.duration : state.duration;
    const nextStatus: PlaybackStatus = snapshot.isBuffering
      ? 'buffering'
      : snapshot.isPlaying
        ? 'playing'
        : state.hasLoadedStream
          ? 'paused'
          : state.playbackStatus;

    set({
      isPlaying: snapshot.isPlaying,
      isBuffering: snapshot.isBuffering,
      currentTime: snapshot.currentTime,
      duration: nextDuration,
      playbackStatus: nextStatus,
    });

    if (snapshot.didJustFinish && !handledFinish) {
      handledFinish = true;
      const { repeatMode, queue, currentTrack, shuffle } = get();
      if (repeatMode === 'one') {
        audioService
          .seek(0)
          .then(() => audioService.resume())
          .catch(() => {});
        return;
      }

      const list = queue.length > 0 ? queue : MOCK_TRACKS;
      const idx = list.findIndex((t) => t.id === currentTrack.id);
      const isLast = idx === list.length - 1;

      if (!isLast || repeatMode === 'all' || shuffle) {
        get().skipNext();
      } else {
        set({ isPlaying: false, playbackStatus: 'paused' });
      }
    }
  };

  const loadUserLibrary = async (
    force = false,
    explicitAuthUserId?: string | null
  ) => {
    if (isLibraryInitialized && !force) return;
    isLibraryInitialized = true;
    set({ isLoadingLibrary: true });

    try {
      let uid: string;
      if (explicitAuthUserId !== undefined) {
        if (explicitAuthUserId) {
          uid = explicitAuthUserId;
          await syncAppUserRecord(uid);
        } else {
          uid = await ensureUserId();
        }
      } else {
        uid = get().userId ?? (await ensureUserId());
      }
      set({ userId: uid });

      const songs = await fetchStoredUserSongs(uid);
      const nextLiked: Record<string, boolean> = {};
      for (const song of songs) {
        nextLiked[song.id] = true;
      }

      set({
        savedSongs: songs,
        likedTrackIds: nextLiked,
        isLoadingLibrary: false,
      });
    } catch {
      set({ isLoadingLibrary: false });
    }
  };

  const ensureInitialized = async () => {
    void loadUserLibrary();
    if (isInitialized) return;
    isInitialized = true;
    await audioService.initialize({
      onStatusUpdate: handleStatusUpdate,
      onNextTrack: () => get().skipNext(),
      onPreviousTrack: () => get().skipPrevious(),
      onPlaylistTrackChanged: (trackId) => {
        const state = get();
        const list = state.queue.length > 0 ? state.queue : MOCK_TRACKS;
        const nextTrack = list.find((t) => t.id === trackId);
        if (!nextTrack || nextTrack.id === state.currentTrack.id) return;

        handledFinish = false;
        fallbackAttemptedTrackId = null;
        const requestSeq = ++activeRequestSeq;
        if (activeAbortController) {
          activeAbortController.abort();
        }
        const controller = new AbortController();
        activeAbortController = controller;

        set({
          currentTrack: nextTrack,
          duration: nextTrack.durationSec,
          currentTime: 0,
          isResolving: false,
          isBuffering: false,
          isPlaying: true,
          hasLoadedStream: true,
          playbackStatus: 'playing',
          error: null,
        });

        preResolveNextForLockScreen(nextTrack.id, requestSeq, controller.signal);
      },
    });
  };

  return {
    currentTrack: MOCK_TRACKS[0],
    currentSourceTitle: 'Daily Mix 1',
    queue: MOCK_TRACKS,
    playbackStatus: 'idle',
    isPlaying: false,
    isBuffering: false,
    isResolving: false,
    hasLoadedStream: false,
    currentTime: 0,
    duration: MOCK_TRACKS[0].durationSec,
    volume: 1,
    shuffle: false,
    repeatMode: 'off',
    userId: null,
    savedSongs: [],
    isLoadingLibrary: false,
    likedTrackIds: {},
    isNowPlayingOpen: false,
    error: null,

    initialize: ensureInitialized,

    syncUserIdentity: async (authUserId) => {
      await loadUserLibrary(true, authUserId);
    },

    refreshSavedSongs: async () => {
      await loadUserLibrary(true);
    },

    playStoredLibrarySong: async (track, nextQueue) => {
      set({
        currentTrack: track,
        currentSourceTitle: 'Library',
        isResolving: true,
        isBuffering: true,
        error: null,
      });

      const uid = get().userId ?? (await ensureUserId());
      if (!get().userId) {
        set({ userId: uid });
      }

      const fetched = await fetchSongPlaybackUrl(uid, track.id);
      let trackToPlay = track;

      if (fetched) {
        const base = fetched.track ?? track;
        trackToPlay = {
          ...base,
          youtubeVideoId: fetched.youtubeVideoId ?? base.youtubeVideoId,
          audioUrl:
            !fetched.youtubeVideoId && fetched.musicUrl
              ? fetched.musicUrl
              : base.audioUrl,
        };
      }

      const queueToUse =
        nextQueue && nextQueue.length > 0
          ? nextQueue
          : get().savedSongs.length > 0
            ? get().savedSongs
            : [trackToPlay];

      await get().selectTrack(trackToPlay, 'Library', queueToUse);
    },

    toggleSaveTrack: async (track) => {
      const uid = get().userId ?? (await ensureUserId());
      if (!get().userId) {
        set({ userId: uid });
      }

      const alreadySaved = Boolean(get().likedTrackIds[track.id]);
      const prevSongs = get().savedSongs;
      const prevLiked = get().likedTrackIds;

      if (alreadySaved) {
        set({
          savedSongs: prevSongs.filter((item) => item.id !== track.id),
          likedTrackIds: { ...prevLiked, [track.id]: false },
        });
        await deleteStoredUserSong(uid, track.id);
        return;
      }

      set({
        savedSongs: [track, ...prevSongs.filter((item) => item.id !== track.id)],
        likedTrackIds: { ...prevLiked, [track.id]: true },
      });

      try {
        const storedTrack = await upsertStoredUserSong(uid, track);
        set((state) => ({
          savedSongs: [
            storedTrack,
            ...state.savedSongs.filter((item) => item.id !== storedTrack.id),
          ],
          likedTrackIds: { ...state.likedTrackIds, [storedTrack.id]: true },
        }));
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to save song metadata & URL to Supabase.';
        set({
          savedSongs: prevSongs,
          likedTrackIds: prevLiked,
          error: msg,
        });
      }
    },

    selectTrack: async (track, sourceTitle, nextQueue) => {
      if (activeAbortController) {
        activeAbortController.abort();
      }
      const controller = new AbortController();
      activeAbortController = controller;
      const requestSeq = ++activeRequestSeq;
      handledFinish = false;
      fallbackAttemptedTrackId = null;

      audioService.pause();

      set((state) => ({
        currentTrack: track,
        currentSourceTitle: sourceTitle ?? state.currentSourceTitle,
        queue: nextQueue && nextQueue.length > 0 ? nextQueue : state.queue,
        playbackStatus: 'resolving',
        isResolving: true,
        isBuffering: true,
        isPlaying: false,
        hasLoadedStream: false,
        currentTime: 0,
        duration: track.durationSec,
        error: null,
      }));

      try {
        await ensureInitialized();
        const resolved = await resolveStreamUrl(track, controller.signal);

        if (controller.signal.aborted || requestSeq !== activeRequestSeq) {
          return;
        }

        const enrichedTrack: SpotifyTrack = {
          ...track,
          audioUrl: resolved.kind === 'audio' ? resolved.streamUrl : track.audioUrl,
          youtubeVideoId: resolved.youtubeVideoId ?? track.youtubeVideoId,
          durationSec: resolved.durationSec ?? track.durationSec,
          cover:
            resolved.artworkUrl && !track.cover.imageUrl
              ? { ...track.cover, imageUrl: resolved.artworkUrl }
              : track.cover,
        };

        set({
          currentTrack: enrichedTrack,
          duration: enrichedTrack.durationSec,
          isResolving: false,
          hasLoadedStream: true,
          playbackStatus: 'buffering',
        });

        const activeQueue = get().queue;
        const activeRepeatMode = get().repeatMode;
        const { prev, next } = getAdjacentTracks(
          activeQueue,
          enrichedTrack.id,
          activeRepeatMode
        );
        const prevEntry = prev ? toAdjacentEntry(prev, peekCachedStream(prev)) : null;
        const nextEntry = next ? toAdjacentEntry(next, peekCachedStream(next)) : null;

        audioService.setRepeatSingle(activeRepeatMode === 'one');

        await audioService.loadAndPlay(
          {
            kind: resolved.kind,
            streamUrl: resolved.streamUrl,
            headers: resolved.headers,
            youtubeVideoId: resolved.youtubeVideoId,
            trackId: enrichedTrack.id,
          },
          toLockScreenMetadata(enrichedTrack),
          get().volume,
          { previous: prevEntry, next: nextEntry }
        );

        if (resolved.kind === 'audio' && !nextEntry) {
          preResolveNextForLockScreen(
            enrichedTrack.id,
            requestSeq,
            controller.signal
          );
        }
      } catch (err) {
        if (controller.signal.aborted || requestSeq !== activeRequestSeq || isAbortError(err)) {
          return;
        }

        const message =
          err instanceof Error
            ? err.message
            : 'Unable to resolve Jamendo stream for this track.';

        set({
          isResolving: false,
          isBuffering: false,
          isPlaying: false,
          hasLoadedStream: false,
          playbackStatus: 'error',
          error: message,
        });
      }
    },

    play: () => {
      const state = get();
      if (!state.hasLoadedStream) {
        void state.selectTrack(
          state.currentTrack,
          state.currentSourceTitle,
          state.queue
        );
        return;
      }
      audioService.play();
      set({ isPlaying: true, playbackStatus: 'playing', error: null });
    },

    pause: () => {
      audioService.pause();
      set({ isPlaying: false, playbackStatus: 'paused' });
    },

    resume: () => {
      const state = get();
      if (!state.hasLoadedStream) {
        void state.selectTrack(
          state.currentTrack,
          state.currentSourceTitle,
          state.queue
        );
        return;
      }
      audioService.resume();
      set({ isPlaying: true, playbackStatus: 'playing', error: null });
    },

    togglePlay: () => {
      const state = get();
      if (state.isResolving) return;
      if (!state.hasLoadedStream) {
        void state.selectTrack(
          state.currentTrack,
          state.currentSourceTitle,
          state.queue
        );
        return;
      }
      if (state.isPlaying) {
        state.pause();
      } else {
        state.resume();
      }
    },

    seek: async (seconds) => {
      const state = get();
      const maxDur = state.duration > 0 ? state.duration : state.currentTrack.durationSec;
      const clamped = Math.max(0, Math.min(maxDur, seconds));
      set({ currentTime: clamped });
      if (state.hasLoadedStream) {
        await audioService.seek(clamped);
      }
    },

    setProgressRatio: (ratio) => {
      const state = get();
      const clamped = Math.max(0, Math.min(1, ratio));
      const maxDur = state.duration > 0 ? state.duration : state.currentTrack.durationSec;
      if (maxDur > 0) {
        void state.seek(clamped * maxDur);
      }
    },

    setVolume: (volume) => {
      const clamped = Math.max(0, Math.min(1, volume));
      audioService.setVolume(clamped);
      set({ volume: clamped });
    },

    skipNext: () => {
      const { queue, currentTrack, shuffle, selectTrack } = get();
      const list = queue.length > 0 ? queue : MOCK_TRACKS;
      const idx = list.findIndex((t) => t.id === currentTrack.id);
      let nextIdx = (idx + 1) % list.length;
      if (shuffle && list.length > 1) {
        nextIdx = Math.floor(Math.random() * list.length);
        if (nextIdx === idx) {
          nextIdx = (idx + 1) % list.length;
        }
      }
      void selectTrack(list[nextIdx]);
    },

    skipPrevious: () => {
      const { currentTime, hasLoadedStream, queue, currentTrack, seek, selectTrack } =
        get();
      if (hasLoadedStream && currentTime > 3) {
        void seek(0);
        return;
      }
      const list = queue.length > 0 ? queue : MOCK_TRACKS;
      const idx = list.findIndex((t) => t.id === currentTrack.id);
      const prevIdx = (idx - 1 + list.length) % list.length;
      void selectTrack(list[prevIdx]);
    },

    toggleShuffle: () => set((state) => ({ shuffle: !state.shuffle })),

    cycleRepeat: () =>
      set((state) => {
        const nextMode: RepeatMode =
          state.repeatMode === 'off'
            ? 'all'
            : state.repeatMode === 'all'
              ? 'one'
              : 'off';
        audioService.setRepeatSingle(nextMode === 'one');
        return { repeatMode: nextMode };
      }),

    toggleLike: (trackId) => {
      const state = get();
      const target =
        (state.currentTrack.id === trackId ? state.currentTrack : undefined) ??
        state.savedSongs.find((t) => t.id === trackId) ??
        state.queue.find((t) => t.id === trackId) ??
        MOCK_TRACKS.find((t) => t.id === trackId);

      if (target) {
        void state.toggleSaveTrack(target);
        return;
      }

      set((prev) => ({
        likedTrackIds: {
          ...prev.likedTrackIds,
          [trackId]: !prev.likedTrackIds[trackId],
        },
      }));
    },

    openNowPlaying: () => set({ isNowPlayingOpen: true }),
    closeNowPlaying: () => set({ isNowPlayingOpen: false }),
    clearError: () => set({ error: null }),
  };
});
