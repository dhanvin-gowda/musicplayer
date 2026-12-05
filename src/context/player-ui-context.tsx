import React, { createContext, useContext, useMemo, useState } from 'react';

import { MOCK_TRACKS, type SpotifyTrack } from '@/data/mock-spotify';

type RepeatMode = 'off' | 'all' | 'one';

interface PlayerUIContextValue {
  currentTrack: SpotifyTrack;
  currentSourceTitle: string;
  isPlaying: boolean;
  progressRatio: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  likedTrackIds: Record<string, boolean>;
  isNowPlayingOpen: boolean;
  selectTrack: (track: SpotifyTrack, sourceTitle?: string) => void;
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
  const [isPlaying, setIsPlaying] = useState(true);
  const [progressRatio, setProgressRatio] = useState(0.38);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [isNowPlayingOpen, setIsNowPlayingOpen] = useState(false);
  const [likedTrackIds, setLikedTrackIds] = useState<Record<string, boolean>>({
    t1: true,
    t3: true,
    t7: true,
  });

  const value = useMemo<PlayerUIContextValue>(() => {
    const selectTrack = (track: SpotifyTrack, sourceTitle?: string) => {
      setCurrentTrack(track);
      if (sourceTitle) {
        setCurrentSourceTitle(sourceTitle);
      }
      setIsPlaying(true);
      setProgressRatio(0.18);
    };

    const togglePlay = () => setIsPlaying((prev) => !prev);

    const toggleLike = (trackId: string) => {
      setLikedTrackIds((prev) => ({
        ...prev,
        [trackId]: !prev[trackId],
      }));
    };

    const isTrackLiked = (trackId: string) => Boolean(likedTrackIds[trackId]);

    const toggleShuffle = () => setShuffle((prev) => !prev);

    const cycleRepeat = () => {
      setRepeatMode((prev) => {
        if (prev === 'off') return 'all';
        if (prev === 'all') return 'one';
        return 'off';
      });
    };

    const skipNext = () => {
      const idx = MOCK_TRACKS.findIndex((t) => t.id === currentTrack.id);
      const next = MOCK_TRACKS[(idx + 1) % MOCK_TRACKS.length];
      setCurrentTrack(next);
      setProgressRatio(0.08);
    };

    const skipPrevious = () => {
      const idx = MOCK_TRACKS.findIndex((t) => t.id === currentTrack.id);
      const prev = MOCK_TRACKS[(idx - 1 + MOCK_TRACKS.length) % MOCK_TRACKS.length];
      setCurrentTrack(prev);
      setProgressRatio(0.08);
    };

    return {
      currentTrack,
      currentSourceTitle,
      isPlaying,
      progressRatio,
      shuffle,
      repeatMode,
      likedTrackIds,
      isNowPlayingOpen,
      selectTrack,
      togglePlay,
      toggleLike,
      isTrackLiked,
      toggleShuffle,
      cycleRepeat,
      setProgressRatio: (ratio: number) =>
        setProgressRatio(Math.max(0, Math.min(1, ratio))),
      skipNext,
      skipPrevious,
      openNowPlaying: () => setIsNowPlayingOpen(true),
      closeNowPlaying: () => setIsNowPlayingOpen(false),
    };
  }, [
    currentTrack,
    currentSourceTitle,
    isPlaying,
    progressRatio,
    shuffle,
    repeatMode,
    likedTrackIds,
    isNowPlayingOpen,
  ]);

  return <PlayerUIContext.Provider value={value}>{children}</PlayerUIContext.Provider>;
}

export function usePlayerUI() {
  const ctx = useContext(PlayerUIContext);
  if (!ctx) {
    throw new Error('usePlayerUI must be used inside PlayerUIProvider');
  }
  return ctx;
}
