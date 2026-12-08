import { useCallback } from 'react';

import { usePlayerStore } from '@/store/playerStore';

/**
 * UI hook connecting Spotify screens and player controls to the centralized playerStore.
 */
export function useAudioPlayer() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const currentSourceTitle = usePlayerStore((s) => s.currentSourceTitle);
  const queue = usePlayerStore((s) => s.queue);
  const playbackStatus = usePlayerStore((s) => s.playbackStatus);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isBuffering = usePlayerStore((s) => s.isBuffering);
  const isResolving = usePlayerStore((s) => s.isResolving);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const volume = usePlayerStore((s) => s.volume);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const userId = usePlayerStore((s) => s.userId);
  const savedSongs = usePlayerStore((s) => s.savedSongs);
  const isLoadingLibrary = usePlayerStore((s) => s.isLoadingLibrary);
  const likedTrackIds = usePlayerStore((s) => s.likedTrackIds);
  const isNowPlayingOpen = usePlayerStore((s) => s.isNowPlayingOpen);
  const error = usePlayerStore((s) => s.error);

  const selectTrack = usePlayerStore((s) => s.selectTrack);
  const play = usePlayerStore((s) => s.play);
  const pause = usePlayerStore((s) => s.pause);
  const resume = usePlayerStore((s) => s.resume);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const seek = usePlayerStore((s) => s.seek);
  const setProgressRatio = usePlayerStore((s) => s.setProgressRatio);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const skipNext = usePlayerStore((s) => s.skipNext);
  const skipPrevious = usePlayerStore((s) => s.skipPrevious);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeat = usePlayerStore((s) => s.cycleRepeat);
  const toggleLike = usePlayerStore((s) => s.toggleLike);
  const toggleSaveTrack = usePlayerStore((s) => s.toggleSaveTrack);
  const playStoredLibrarySong = usePlayerStore((s) => s.playStoredLibrarySong);
  const refreshSavedSongs = usePlayerStore((s) => s.refreshSavedSongs);
  const openNowPlaying = usePlayerStore((s) => s.openNowPlaying);
  const closeNowPlaying = usePlayerStore((s) => s.closeNowPlaying);
  const clearError = usePlayerStore((s) => s.clearError);

  const isTrackLiked = useCallback(
    (trackId: string) => Boolean(likedTrackIds[trackId]),
    [likedTrackIds]
  );

  const totalSec = duration > 0 ? Math.round(duration) : currentTrack.durationSec;
  const elapsedSec = Math.max(0, Math.round(currentTime));
  const progressRatio =
    totalSec > 0 ? Math.min(1, Math.max(0, currentTime / totalSec)) : 0;

  return {
    currentTrack,
    currentSourceTitle,
    queue,
    playbackStatus,
    isPlaying,
    isBuffering: isBuffering || isResolving,
    isResolving,
    elapsedSec,
    totalSec,
    progressRatio,
    volume,
    shuffle,
    repeatMode,
    userId,
    savedSongs,
    isLoadingLibrary,
    likedTrackIds,
    isNowPlayingOpen,
    error,
    selectTrack,
    playStoredLibrarySong,
    refreshSavedSongs,
    play,
    pause,
    resume,
    togglePlay,
    seek,
    setProgressRatio,
    setVolume,
    skipNext,
    skipPrevious,
    toggleShuffle,
    cycleRepeat,
    toggleLike,
    toggleSaveTrack,
    isTrackLiked,
    openNowPlaying,
    closeNowPlaying,
    clearError,
  };
}
