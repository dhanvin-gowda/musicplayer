import { Platform } from 'react-native';
import { create } from 'zustand';

import { MOCK_TRACKS, type SpotifyTrack } from '@/data/mock-spotify';
import {
  audioService,
  type AudioStatusSnapshot,
} from '@/services/audioService';
import {
  invalidateCachedStream,
  resolveEmbeddableVideoFallback,
  resolveStreamUrl,
  warmTrackStream,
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
let preloadedRequestSeq = -1;
let preloadTimer: ReturnType<typeof setTimeout> | null = null;
let handledFinish = false;
let fallbackAttemptedTrackId: string | null = null;
let desiredPlayIntent: 'playing' | 'paused' | null = null;
let desiredPlayIntentUntilMs = 0;

const PLAY_INTENT_GRACE_MS = 1800;

function setPlayIntent(intent: 'playing' | 'paused' | null): void {
  desiredPlayIntent = intent;
  desiredPlayIntentUntilMs = intent ? Date.now() + PLAY_INTENT_GRACE_MS : 0;
}

function clearPreloadTimer(): void {
  if (preloadTimer !== null) {
    clearTimeout(preloadTimer);
    preloadTimer = null;
  }
}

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

function getNextTrackInQueue(
  queue: SpotifyTrack[],
  currentTrackId: string,
  repeatMode: RepeatMode
): SpotifyTrack | null {
  const list = queue.length > 0 ? queue : MOCK_TRACKS;
  const idx = list.findIndex((t) => t.id === currentTrackId);
  if (idx === -1) return null;

  if (idx < list.length - 1) {
    return list[idx + 1];
  }
  if (repeatMode === 'all' && list.length > 1) {
    return list[0];
  }
  return null;
}

export const usePlayerStore = create<PlayerState>((set, get) => {
  const warmNextTrackInQueue = (currentTrackId: string, signal: AbortSignal) => {
    const { queue, repeatMode } = get();
    const next = getNextTrackInQueue(queue, currentTrackId, repeatMode);
    if (!next || next.id === currentTrackId || signal.aborted) return;

    // On Web, warm server proxy cache only for direct YouTube tracks;
    // on Native, warm both YouTube extraction and resolved stream cache.
    if (Platform.OS === 'web' && !next.youtubeVideoId) {
      return;
    }
    void warmTrackStream(next, signal);
  };

  const handleStatusUpdate = (snapshot: AudioStatusSnapshot) => {
    const state = get();

    // Ignore status events while resolving a brand-new track stream
    if (state.isResolving) return;

    if (snapshot.error) {
      setPlayIntent(null);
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
              if (controller.signal.aborted || requestSeq !== activeRequestSeq) {
                return;
              }
              set({
                isResolving: false,
                hasLoadedStream: true,
                playbackStatus: 'buffering',
              });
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
        const requestSeq = activeRequestSeq;
        set({
          isResolving: true,
          hasLoadedStream: false,
          isPlaying: false,
          isBuffering: true,
          playbackStatus: 'buffering',
          error: null,
        });
        void audioService
          .loadAndPlay(
            {
              kind: 'youtube',
              streamUrl: `https://www.youtube.com/watch?v=${videoId}`,
              youtubeVideoId: videoId,
              trackId: state.currentTrack.id,
            },
            toLockScreenMetadata(state.currentTrack),
            get().volume
          )
          .then(() => {
            if (requestSeq === activeRequestSeq) {
              set({ isResolving: false });
            }
          });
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

    const intentActive =
      desiredPlayIntent !== null && Date.now() < desiredPlayIntentUntilMs;

    let resolvedIsPlaying = snapshot.isPlaying;
    if (
      intentActive &&
      desiredPlayIntent === 'playing' &&
      !snapshot.isPlaying &&
      !snapshot.didJustFinish
    ) {
      // Preserve optimistic playing state while HTMLAudio / ExoPlayer / YouTube finishes resuming
      resolvedIsPlaying = true;
    } else if (
      intentActive &&
      desiredPlayIntent === 'paused' &&
      snapshot.isPlaying
    ) {
      resolvedIsPlaying = false;
    } else if (
      (desiredPlayIntent === 'playing' && snapshot.isPlaying) ||
      (desiredPlayIntent === 'paused' && !snapshot.isPlaying) ||
      !intentActive ||
      snapshot.didJustFinish
    ) {
      setPlayIntent(null);
    }

    const nextBuffering =
      intentActive && desiredPlayIntent === 'paused'
        ? false
        : snapshot.isBuffering;

    const nextHasLoaded =
      state.hasLoadedStream || snapshot.isLoaded || resolvedIsPlaying;
    const nextDuration =
      snapshot.duration > 0 ? snapshot.duration : state.duration;
    const nextStatus: PlaybackStatus = nextBuffering
      ? 'buffering'
      : resolvedIsPlaying
        ? 'playing'
        : nextHasLoaded
          ? 'paused'
          : state.playbackStatus;

    set({
      isPlaying: resolvedIsPlaying,
      isBuffering: nextBuffering,
      hasLoadedStream: nextHasLoaded,
      currentTime: snapshot.currentTime,
      duration: nextDuration,
      playbackStatus: nextStatus,
    });

    if (
      resolvedIsPlaying &&
      !nextBuffering &&
      preloadedRequestSeq !== activeRequestSeq &&
      activeAbortController &&
      !activeAbortController.signal.aborted
    ) {
      preloadedRequestSeq = activeRequestSeq;
      const scheduledSeq = activeRequestSeq;
      const trackId = state.currentTrack.id;
      const signal = activeAbortController.signal;
      clearPreloadTimer();
      preloadTimer = setTimeout(() => {
        preloadTimer = null;
        if (scheduledSeq === activeRequestSeq && !signal.aborted) {
          warmNextTrackInQueue(trackId, signal);
        }
      }, 1500);
    }

    if (snapshot.didJustFinish && !handledFinish) {
      handledFinish = true;
      const { repeatMode, queue, currentTrack, shuffle } = get();
      if (repeatMode === 'one') {
        setPlayIntent('playing');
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
        setPlayIntent(null);
        set({ isPlaying: false, isBuffering: false, playbackStatus: 'paused' });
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
    try {
      await audioService.initialize({
        onStatusUpdate: handleStatusUpdate,
        onPlayRequested: () => get().resume(),
        onPauseRequested: () => get().pause(),
        onNextTrack: () => get().skipNext(),
        onPreviousTrack: () => get().skipPrevious(),
        onSeekTo: (seconds) => void get().seek(seconds),
      });
    } catch (err) {
      isInitialized = false;
      throw err;
    }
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
      const queueToUse =
        nextQueue && nextQueue.length > 0
          ? nextQueue
          : get().savedSongs.length > 0
            ? get().savedSongs
            : [track];

      // Start immediately if track already carries its playable YouTube ID or direct audio URL
      if (track.youtubeVideoId?.trim() || track.audioUrl?.trim()) {
        await get().selectTrack(track, 'Library', queueToUse);
        return;
      }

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
      audioService.unlockForUserAction();
      clearPreloadTimer();
      if (activeAbortController) {
        activeAbortController.abort();
      }
      const controller = new AbortController();
      activeAbortController = controller;
      const requestSeq = ++activeRequestSeq;
      preloadedRequestSeq = -1;
      handledFinish = false;
      fallbackAttemptedTrackId = null;
      setPlayIntent('playing');

      audioService.prepareForNewTrack();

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
        const [, resolved] = await Promise.all([
          ensureInitialized(),
          resolveStreamUrl(track, controller.signal),
        ]);

        if (controller.signal.aborted || requestSeq !== activeRequestSeq) {
          return;
        }

        const resolvedVideoId = resolved.youtubeVideoId ?? track.youtubeVideoId;
        const enrichedTrack: SpotifyTrack = {
          ...track,
          audioUrl: resolvedVideoId
            ? undefined
            : resolved.kind === 'audio'
              ? resolved.streamUrl
              : track.audioUrl,
          youtubeVideoId: resolvedVideoId,
          durationSec: resolved.durationSec ?? track.durationSec,
          cover:
            resolved.artworkUrl && !track.cover.imageUrl
              ? { ...track.cover, imageUrl: resolved.artworkUrl }
              : track.cover,
        };

        audioService.setRepeatSingle(get().repeatMode === 'one');

        await audioService.loadAndPlay(
          {
            kind: resolved.kind,
            streamUrl: resolved.streamUrl,
            headers: resolved.headers,
            youtubeVideoId: resolved.youtubeVideoId,
            trackId: enrichedTrack.id,
          },
          toLockScreenMetadata(enrichedTrack),
          get().volume
        );

        if (controller.signal.aborted || requestSeq !== activeRequestSeq) {
          return;
        }

        // Release `isResolving` only after `loadAndPlay` initializes playback so
        // synchronous cleanup status events never overwrite buffering state as paused.
        set({
          currentTrack: enrichedTrack,
          duration: enrichedTrack.durationSec,
          isResolving: false,
          hasLoadedStream: true,
          isPlaying: true,
          isBuffering: resolved.kind === 'audio',
          playbackStatus: 'buffering',
        });
      } catch (err) {
        if (controller.signal.aborted || requestSeq !== activeRequestSeq || isAbortError(err)) {
          return;
        }

        const message =
          err instanceof Error
            ? err.message
            : 'Unable to resolve playback stream for this track.';

        set({
          isResolving: false,
          isBuffering: false,
          isPlaying: false,
          hasLoadedStream: false,
          playbackStatus: 'error',
          error: message,
        });
        setPlayIntent(null);
      }
    },

    play: () => {
      audioService.unlockForUserAction();
      const state = get();
      if (!state.hasLoadedStream || state.playbackStatus === 'error') {
        void state.selectTrack(
          state.currentTrack,
          state.currentSourceTitle,
          state.queue
        );
        return;
      }
      setPlayIntent('playing');
      audioService.play();
      set({ isPlaying: true, playbackStatus: 'playing', error: null });
    },

    pause: () => {
      setPlayIntent('paused');
      audioService.pause();
      set({ isPlaying: false, isBuffering: false, playbackStatus: 'paused' });
    },

    resume: () => {
      audioService.unlockForUserAction();
      const state = get();
      if (!state.hasLoadedStream || state.playbackStatus === 'error') {
        void state.selectTrack(
          state.currentTrack,
          state.currentSourceTitle,
          state.queue
        );
        return;
      }
      setPlayIntent('playing');
      audioService.resume();
      set({ isPlaying: true, playbackStatus: 'playing', error: null });
    },

    togglePlay: () => {
      audioService.unlockForUserAction();
      const state = get();
      if (state.isResolving) return;
      if (!state.hasLoadedStream || state.playbackStatus === 'error') {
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
