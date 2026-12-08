import {
  createAudioPlaylist,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  type AudioMetadata,
  type AudioPlaylist,
  type AudioPlaylistStatus,
  type AudioSource,
} from 'expo-audio';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { youtubeBridge } from '@/services/youtubeBridge';

export interface AudioStatusSnapshot {
  isPlaying: boolean;
  isBuffering: boolean;
  isLoaded: boolean;
  currentTime: number;
  duration: number;
  didJustFinish: boolean;
  error: string | null;
}

export interface AudioServiceCallbacks {
  onStatusUpdate: (snapshot: AudioStatusSnapshot) => void;
  onPlaylistTrackChanged?: (trackId: string) => void;
  onNextTrack?: () => void;
  onPreviousTrack?: () => void;
}

export interface PlayableSource {
  kind: 'audio' | 'youtube';
  streamUrl: string;
  headers?: Record<string, string>;
  youtubeVideoId?: string;
  trackId?: string;
}

export interface PlaylistAdjacentEntry {
  trackId: string;
  source: AudioSource;
  metadata?: AudioMetadata;
}

type ActiveBackend = 'expo-audio' | 'youtube';

interface PlaylistStatusWithError extends AudioPlaylistStatus {
  error?: string | { message?: string; code?: number } | null;
}

let playlistInstance: AudioPlaylist | null = null;
let statusSubscription: { remove: () => void } | null = null;
let trackChangedSubscription: { remove: () => void } | null = null;
let callbacksRef: AudioServiceCallbacks | null = null;
let audioModeInitialized = false;
let notificationPermissionRequested = false;
let activeBackend: ActiveBackend = 'expo-audio';
let lockScreenActive = false;

let slotTrackIds: string[] = [];
const slotMetadataByTrackId = new Map<string, AudioMetadata>();
let activeTrackId: string | null = null;

function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 1;
  return Math.max(0, Math.min(1, volume));
}

function isExpoGoRuntime(): boolean {
  return (
    Constants.appOwnership === 'expo' || Boolean(Constants.expoGoConfig)
  );
}

function extractStatusError(status: PlaylistStatusWithError): string | null {
  if (!status.error) return null;
  if (typeof status.error === 'string') return status.error;
  if (typeof status.error === 'object' && typeof status.error.message === 'string') {
    return status.error.message;
  }
  return 'Audio playback error.';
}

async function ensureAudioMode(): Promise<void> {
  if (!audioModeInitialized) {
    audioModeInitialized = true;
    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: 'doNotMix',
      });
    } catch {
      audioModeInitialized = false;
    }
  }

  if (
    !notificationPermissionRequested &&
    Platform.OS === 'android' &&
    !isExpoGoRuntime()
  ) {
    notificationPermissionRequested = true;
    try {
      await requestNotificationPermissionsAsync();
    } catch {
      // Non-fatal if permission prompt fails or is dismissed
    }
  }
}

function registerWebMediaSessionFallbacks(): void {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return;
  const mediaSession = navigator.mediaSession;
  if (!mediaSession || typeof mediaSession.setActionHandler !== 'function') return;

  try {
    mediaSession.setActionHandler('nexttrack', () => {
      if (activeBackend === 'youtube') {
        callbacksRef?.onNextTrack?.();
        return;
      }
      const playlist = playlistInstance;
      if (playlist && playlist.currentIndex < playlist.trackCount - 1) {
        playlist.next();
      } else {
        callbacksRef?.onNextTrack?.();
      }
    });

    mediaSession.setActionHandler('previoustrack', () => {
      if (activeBackend === 'youtube') {
        callbacksRef?.onPreviousTrack?.();
        return;
      }
      const playlist = playlistInstance;
      if (playlist && playlist.currentIndex > 0) {
        playlist.previous();
      } else {
        callbacksRef?.onPreviousTrack?.();
      }
    });
  } catch {
    // Ignore unsupported MediaSession action handlers
  }
}

function applyLockScreenMetadata(
  playlist: AudioPlaylist,
  metadata?: AudioMetadata
): void {
  if (!metadata) return;
  // Expo Go on Android lacks the AudioControlsService manifest declaration from config plugins.
  if (Platform.OS === 'android' && isExpoGoRuntime()) return;

  try {
    if (lockScreenActive) {
      playlist.updateLockScreenMetadata(metadata);
    } else {
      playlist.setActiveForLockScreen(true, metadata, {
        showNextTrack: true,
        showPreviousTrack: true,
        showSeekForward: true,
        showSeekBackward: true,
        seekForwardIntervalSeconds: 10,
        seekBackwardIntervalSeconds: 10,
      });
      lockScreenActive = true;
    }
    registerWebMediaSessionFallbacks();
  } catch {
    // Ignore on environments without native lock-screen controls
  }
}

function clearLockScreen(playlist: AudioPlaylist | null): void {
  if (!playlist || !lockScreenActive) return;
  lockScreenActive = false;
  try {
    playlist.clearLockScreenControls();
  } catch {
    // Ignore
  }
}

function getOrCreatePlaylist(): AudioPlaylist {
  if (!playlistInstance) {
    playlistInstance = createAudioPlaylist({
      sources: [],
      updateInterval: 250,
      loop: 'none',
    });
  }

  if (!statusSubscription) {
    statusSubscription = playlistInstance.addListener(
      'playlistStatusUpdate',
      (rawStatus: AudioPlaylistStatus) => {
        if (activeBackend !== 'expo-audio') return;
        const status = rawStatus as PlaylistStatusWithError;
        callbacksRef?.onStatusUpdate({
          isPlaying: status.playing,
          isBuffering: status.isBuffering,
          isLoaded: status.isLoaded,
          currentTime: status.currentTime ?? 0,
          duration: status.duration ?? 0,
          didJustFinish: Boolean(status.didJustFinish),
          error: extractStatusError(status),
        });
      }
    );
  }

  if (!trackChangedSubscription) {
    trackChangedSubscription = playlistInstance.addListener(
      'trackChanged',
      ({ currentIndex }) => {
        if (activeBackend !== 'expo-audio') return;
        const nextTrackId = slotTrackIds[currentIndex];
        if (!nextTrackId || nextTrackId === activeTrackId) return;

        activeTrackId = nextTrackId;
        const meta = slotMetadataByTrackId.get(nextTrackId);
        if (meta && playlistInstance) {
          applyLockScreenMetadata(playlistInstance, meta);
        }
        callbacksRef?.onPlaylistTrackChanged?.(nextTrackId);
      }
    );
  }

  return playlistInstance;
}

export const audioService = {
  async initialize(callbacks: AudioServiceCallbacks): Promise<void> {
    callbacksRef = callbacks;
    youtubeBridge.setStatusListener((snapshot) => {
      if (activeBackend !== 'youtube') return;
      callbacksRef?.onStatusUpdate(snapshot);
    });
    await ensureAudioMode();
    getOrCreatePlaylist();
  },

  async loadAndPlay(
    source: PlayableSource,
    metadata?: AudioMetadata,
    volume?: number,
    adjacent?: {
      previous?: PlaylistAdjacentEntry | null;
      next?: PlaylistAdjacentEntry | null;
    }
  ): Promise<void> {
    await ensureAudioMode();

    if (source.kind === 'youtube' && source.youtubeVideoId) {
      if (playlistInstance) {
        try {
          playlistInstance.pause();
        } catch {
          // Ignore
        }
        clearLockScreen(playlistInstance);
      }
      activeBackend = 'youtube';
      activeTrackId = source.trackId ?? null;
      youtubeBridge.loadVideo(source.youtubeVideoId, volume);
      return;
    }

    youtubeBridge.pause();
    activeBackend = 'expo-audio';
    const playlist = getOrCreatePlaylist();
    if (typeof volume === 'number') {
      playlist.volume = clampVolume(volume);
    }

    const currentId = source.trackId ?? `track-${Date.now()}`;
    slotMetadataByTrackId.clear();
    if (metadata) {
      slotMetadataByTrackId.set(currentId, metadata);
    }

    const nextSlots: string[] = [];
    const sourcesToAdd: AudioSource[] = [];

    if (adjacent?.previous) {
      nextSlots.push(adjacent.previous.trackId);
      sourcesToAdd.push(adjacent.previous.source);
      if (adjacent.previous.metadata) {
        slotMetadataByTrackId.set(
          adjacent.previous.trackId,
          adjacent.previous.metadata
        );
      }
    }

    const targetIndex = nextSlots.length;
    nextSlots.push(currentId);
    sourcesToAdd.push({
      uri: source.streamUrl,
      headers: source.headers,
      name: metadata?.title,
    });

    if (adjacent?.next) {
      nextSlots.push(adjacent.next.trackId);
      sourcesToAdd.push(adjacent.next.source);
      if (adjacent.next.metadata) {
        slotMetadataByTrackId.set(adjacent.next.trackId, adjacent.next.metadata);
      }
    }

    activeTrackId = currentId;
    slotTrackIds = nextSlots;

    playlist.clear();
    for (const entry of sourcesToAdd) {
      playlist.add(entry);
    }
    if (targetIndex > 0) {
      playlist.skipTo(targetIndex);
    }

    playlist.play();
    applyLockScreenMetadata(playlist, metadata);
  },

  appendNextTrack(entry: PlaylistAdjacentEntry): void {
    if (activeBackend !== 'expo-audio' || !playlistInstance) return;
    if (!activeTrackId) return;

    const currentIdx = slotTrackIds.indexOf(activeTrackId);
    if (currentIdx === -1) return;

    // Only append if there is no next slot yet so active playback is never interrupted
    if (currentIdx < slotTrackIds.length - 1) return;

    slotTrackIds.push(entry.trackId);
    if (entry.metadata) {
      slotMetadataByTrackId.set(entry.trackId, entry.metadata);
    }
    playlistInstance.add(entry.source);
    registerWebMediaSessionFallbacks();
  },

  setRepeatSingle(isSingle: boolean): void {
    if (!playlistInstance) return;
    try {
      playlistInstance.loop = isSingle ? 'single' : 'none';
    } catch {
      // Ignore
    }
  },

  play(): void {
    if (activeBackend === 'youtube') {
      youtubeBridge.play();
      return;
    }
    const playlist = getOrCreatePlaylist();
    playlist.play();
  },

  resume(): void {
    if (activeBackend === 'youtube') {
      youtubeBridge.play();
      return;
    }
    const playlist = getOrCreatePlaylist();
    playlist.play();
  },

  pause(): void {
    if (activeBackend === 'youtube') {
      youtubeBridge.pause();
      return;
    }
    if (!playlistInstance) return;
    playlistInstance.pause();
  },

  async seek(seconds: number): Promise<void> {
    const safeSeconds = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
    if (activeBackend === 'youtube') {
      youtubeBridge.seekTo(safeSeconds);
      return;
    }
    if (!playlistInstance) return;
    await playlistInstance.seekTo(safeSeconds);
  },

  setVolume(volume: number): void {
    const clamped = clampVolume(volume);
    if (activeBackend === 'youtube') {
      youtubeBridge.setVolume(clamped);
    }
    const playlist = getOrCreatePlaylist();
    playlist.volume = clamped;
  },

  dispose(): void {
    youtubeBridge.pause();
    youtubeBridge.setStatusListener(null);
    if (statusSubscription) {
      statusSubscription.remove();
      statusSubscription = null;
    }
    if (trackChangedSubscription) {
      trackChangedSubscription.remove();
      trackChangedSubscription = null;
    }
    if (playlistInstance) {
      clearLockScreen(playlistInstance);
      try {
        playlistInstance.destroy();
      } catch {
        // Ignore cleanup errors
      }
      playlistInstance = null;
    }
    slotTrackIds = [];
    slotMetadataByTrackId.clear();
    activeTrackId = null;
    callbacksRef = null;
  },
};
