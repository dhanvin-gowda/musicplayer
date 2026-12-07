import {
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
} from 'expo-audio';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Platform } from 'react-native';

import { MOCK_TRACKS, type SpotifyTrack } from '@/data/mock-spotify';

type RepeatMode = 'off' | 'all' | 'one';

interface PlayerUIContextValue {
  currentTrack: SpotifyTrack;
  currentSourceTitle: string;
  queue: SpotifyTrack[];
  isPlaying: boolean;
  isBuffering: boolean;
  elapsedSec: number;
  totalSec: number;
  progressRatio: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  likedTrackIds: Record<string, boolean>;
  isNowPlayingOpen: boolean;
  selectTrack: (
    track: SpotifyTrack,
    sourceTitle?: string,
    nextQueue?: SpotifyTrack[]
  ) => void;
  togglePlay: () => void;
  toggleLike: (trackId: string) => void;
  isTrackLiked: (trackId: string) => boolean;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setProgressRatio: (ratio: number) => void;
  skipNext: () => void;
  skipPrevious: () => void;
  openNowPlaying: () => void;
  closeNowPlaying: () => void;
}

const PlayerUIContext = createContext<PlayerUIContextValue | null>(null);

export function PlayerUIProvider({ children }: { children: React.ReactNode }) {
  const [currentTrack, setCurrentTrack] = useState<SpotifyTrack>(MOCK_TRACKS[0]);
  const [currentSourceTitle, setCurrentSourceTitle] = useState('Daily Mix 1');
  const [queue, setQueue] = useState<SpotifyTrack[]>(MOCK_TRACKS);
  const [mockPlaying, setMockPlaying] = useState(false);
  const [mockProgress, setMockProgress] = useState(0.38);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [isNowPlayingOpen, setIsNowPlayingOpen] = useState(false);
  const [likedTrackIds, setLikedTrackIds] = useState<Record<string, boolean>>({
    t1: true,
    t3: true,
    t7: true,
  });

  const player = useAudioPlayer(null, {
    updateInterval: 250,
    keepAudioSessionActive: true,
  });
  const status = useAudioPlayerStatus(player);
  const handledFinishRef = useRef(false);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch(() => {});
  }, []);

  const hasAudio = Boolean(currentTrack.audioUrl);

  const updateLockScreen = useCallback(
    (track: SpotifyTrack) => {
      if (Platform.OS === 'web') return;
      try {
        player.setActiveForLockScreen(
          true,
          {
            title: track.title,
            artist: track.artist,
            albumTitle: track.album,
            artworkUrl: track.cover.imageUrl,
          },
          {
            showNextTrack: true,
            showPreviousTrack: true,
          }
        );
      } catch {
        // Ignore on platforms/simulators without lock-screen metadata support
      }
    },
    [player]
  );

  const selectTrack = useCallback(
    (track: SpotifyTrack, sourceTitle?: string, nextQueue?: SpotifyTrack[]) => {
      handledFinishRef.current = false;
      setCurrentTrack(track);
      if (sourceTitle) {
        setCurrentSourceTitle(sourceTitle);
      }
      if (nextQueue && nextQueue.length > 0) {
        setQueue(nextQueue);
      }

      if (track.audioUrl) {
        try {
          player.replace({ uri: track.audioUrl, name: track.title });
          player.play();
          updateLockScreen(track);
        } catch {
          // Fallback safely if audio source fails to initialize
        }
      } else {
        try {
          player.pause();
        } catch {
          // Ignore
        }
        setMockPlaying(true);
        setMockProgress(0.12);
      }
    },
    [player, updateLockScreen]
  );

  const skipNext = useCallback(() => {
    const list = queue.length > 0 ? queue : MOCK_TRACKS;
    const idx = list.findIndex((t) => t.id === currentTrack.id);
    let nextIdx = (idx + 1) % list.length;
    if (shuffle && list.length > 1) {
      nextIdx = Math.floor(Math.random() * list.length);
      if (nextIdx === idx) {
        nextIdx = (idx + 1) % list.length;
      }
    }
    selectTrack(list[nextIdx]);
  }, [queue, currentTrack.id, shuffle, selectTrack]);

  const skipPrevious = useCallback(() => {
    if (hasAudio && status.currentTime > 3) {
      player.seekTo(0).catch(() => {});
      return;
    }
    const list = queue.length > 0 ? queue : MOCK_TRACKS;
    const idx = list.findIndex((t) => t.id === currentTrack.id);
    const prevIdx = (idx - 1 + list.length) % list.length;
    selectTrack(list[prevIdx]);
  }, [hasAudio, status.currentTime, player, queue, currentTrack.id, selectTrack]);

  // Handle track completion
  useEffect(() => {
    if (!hasAudio) return;
    if (!status.didJustFinish) {
      handledFinishRef.current = false;
      return;
    }
    if (handledFinishRef.current) return;
    handledFinishRef.current = true;

    if (repeatMode === 'one') {
      player.seekTo(0).then(() => player.play()).catch(() => {});
      return;
    }

    const list = queue.length > 0 ? queue : MOCK_TRACKS;
    const idx = list.findIndex((t) => t.id === currentTrack.id);
    const isLast = idx === list.length - 1;
    if (!isLast || repeatMode === 'all' || shuffle) {
      skipNext();
    }
  }, [
    hasAudio,
    status.didJustFinish,
    repeatMode,
    player,
    queue,
    currentTrack.id,
    shuffle,
    skipNext,
  ]);

  const togglePlay = useCallback(() => {
    if (hasAudio) {
      if (status.playing) {
        player.pause();
      } else {
        if (status.didJustFinish) {
          player.seekTo(0).then(() => player.play()).catch(() => {});
        } else {
          player.play();
        }
      }
    } else {
      setMockPlaying((prev) => !prev);
    }
  }, [hasAudio, status.playing, status.didJustFinish, player]);

  const setProgressRatio = useCallback(
    (ratio: number) => {
      const clamped = Math.max(0, Math.min(1, ratio));
      if (hasAudio) {
        const dur = status.duration > 0 ? status.duration : currentTrack.durationSec;
        if (dur > 0) {
          player.seekTo(clamped * dur).catch(() => {});
        }
      } else {
        setMockProgress(clamped);
      }
    },
    [hasAudio, status.duration, currentTrack.durationSec, player]
  );

  const totalSec = hasAudio
    ? status.duration > 0
      ? Math.round(status.duration)
      : currentTrack.durationSec
    : currentTrack.durationSec;

  const elapsedSec = hasAudio
    ? Math.max(0, Math.round(status.currentTime))
    : Math.round(totalSec * mockProgress);

  const progressRatio = hasAudio
    ? totalSec > 0
      ? Math.min(1, Math.max(0, status.currentTime / totalSec))
      : 0
    : mockProgress;

  const isPlaying = hasAudio ? status.playing : mockPlaying;
  const isBuffering = hasAudio ? status.isBuffering : false;

  const value = useMemo<PlayerUIContextValue>(
    () => ({
      currentTrack,
      currentSourceTitle,
      queue,
      isPlaying,
      isBuffering,
      elapsedSec,
      totalSec,
      progressRatio,
      shuffle,
      repeatMode,
      likedTrackIds,
      isNowPlayingOpen,
      selectTrack,
      togglePlay,
      toggleLike: (trackId: string) =>
        setLikedTrackIds((prev) => ({ ...prev, [trackId]: !prev[trackId] })),
      isTrackLiked: (trackId: string) => Boolean(likedTrackIds[trackId]),
      toggleShuffle: () => setShuffle((prev) => !prev),
      cycleRepeat: () =>
        setRepeatMode((prev) => {
          if (prev === 'off') return 'all';
          if (prev === 'all') return 'one';
          return 'off';
        }),
      setProgressRatio,
      skipNext,
      skipPrevious,
      openNowPlaying: () => setIsNowPlayingOpen(true),
      closeNowPlaying: () => setIsNowPlayingOpen(false),
    }),
    [
      currentTrack,
      currentSourceTitle,
      queue,
      isPlaying,
      isBuffering,
      elapsedSec,
      totalSec,
      progressRatio,
      shuffle,
      repeatMode,
      likedTrackIds,
      isNowPlayingOpen,
      selectTrack,
      togglePlay,
      setProgressRatio,
      skipNext,
      skipPrevious,
    ]
  );

  return (
    <PlayerUIContext.Provider value={value}>{children}</PlayerUIContext.Provider>
  );
}

export function usePlayerUI() {
  const ctx = useContext(PlayerUIContext);
  if (!ctx) {
    throw new Error('usePlayerUI must be used inside PlayerUIProvider');
  }
  return ctx;
}
