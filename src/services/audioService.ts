import {
  createAudioPlayer,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  type AudioMetadata,
  type AudioPlayer,
  type AudioStatus,
} from 'expo-audio';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { webAudioEngine } from '@/services/webAudioEngine';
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
  onPlayRequested?: () => void;
  onPauseRequested?: () => void;
  onNextTrack?: () => void;
  onPreviousTrack?: () => void;
  onSeekTo?: (seconds: number) => void;
}

export interface PlayableSource {
  kind: 'audio' | 'youtube';
  streamUrl: string;
  headers?: Record<string, string>;
  youtubeVideoId?: string;
  trackId?: string;
}

type ActiveBackend = 'expo-audio' | 'youtube';

let nativePlayer: AudioPlayer | null = null;
let statusSubscription: { remove: () => void } | null = null;
let callbacksRef: AudioServiceCallbacks | null = null;
let audioModeInitialized = false;
let notificationPermissionRequested = false;
let activeBackend: ActiveBackend = 'expo-audio';
let lockScreenActive = false;

let activeLoadSeq = 0;

function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 1;
  return Math.max(0, Math.min(1, volume));
}

function isExpoGoRuntime(): boolean {
  return (
    Constants.appOwnership === 'expo' || Boolean(Constants.expoGoConfig)
  );
}

async function ensureAudioMode(): Promise<void> {
  if (Platform.OS === 'web') {
    audioModeInitialized = true;
    return;
  }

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

function applyNativeLockScreenMetadata(
  player: AudioPlayer,
  metadata?: AudioMetadata
): void {
  if (Platform.OS === 'web' || !metadata) return;
  // Expo Go on Android lacks the AudioControlsService manifest declaration from config plugins.
  if (Platform.OS === 'android' && isExpoGoRuntime()) return;

  try {
    if (lockScreenActive) {
      player.updateLockScreenMetadata(metadata);
    } else {
      player.setActiveForLockScreen(true, metadata, {
        showSeekForward: true,
        showSeekBackward: true,
        seekForwardIntervalSeconds: 10,
        seekBackwardIntervalSeconds: 10,
      });
      lockScreenActive = true;
    }
  } catch {
    // Ignore on environments without native lock-screen controls
  }
}

function clearNativeLockScreen(player: AudioPlayer | null): void {
  if (!player || !lockScreenActive) return;
  lockScreenActive = false;
  try {
    player.clearLockScreenControls();
  } catch {
    // Ignore
  }
}

function getOrCreateNativePlayer(): AudioPlayer {
  if (!nativePlayer) {
    nativePlayer = createAudioPlayer(null, {
      updateInterval: 250,
    });
  }

  if (!statusSubscription) {
    statusSubscription = nativePlayer.addListener(
      'playbackStatusUpdate',
      (status: AudioStatus) => {
        if (activeBackend !== 'expo-audio') return;
        callbacksRef?.onStatusUpdate({
          isPlaying: status.playing,
          isBuffering: status.isBuffering,
          isLoaded: status.isLoaded,
          currentTime: status.currentTime ?? 0,
          duration: status.duration ?? 0,
          didJustFinish: Boolean(status.didJustFinish),
          error: status.error ?? null,
        });
      }
    );
  }

  return nativePlayer;
}

export const audioService = {
  async initialize(callbacks: AudioServiceCallbacks): Promise<void> {
    callbacksRef = callbacks;
    youtubeBridge.setStatusListener((snapshot) => {
      if (activeBackend !== 'youtube') return;
      callbacksRef?.onStatusUpdate(snapshot);
    });

    if (Platform.OS === 'web') {
      webAudioEngine.setCallbacks({
        onStatusUpdate: (snapshot) => {
          if (activeBackend !== 'expo-audio') return;
          callbacksRef?.onStatusUpdate(snapshot);
        },
        onPlayRequested: () => callbacksRef?.onPlayRequested?.(),
        onPauseRequested: () => callbacksRef?.onPauseRequested?.(),
        onNextTrack: () => callbacksRef?.onNextTrack?.(),
        onPreviousTrack: () => callbacksRef?.onPreviousTrack?.(),
        onSeekTo: (seconds) => callbacksRef?.onSeekTo?.(seconds),
      });
      audioModeInitialized = true;
      return;
    }

    await ensureAudioMode();
    getOrCreateNativePlayer();
  },

  /**
   * Unlocks Web Audio inside the synchronous click/tap handler before any async awaits.
   */
  unlockForUserAction(): void {
    if (Platform.OS === 'web') {
      webAudioEngine.unlockFromUserGesture();
    }
  },

  async loadAndPlay(
    source: PlayableSource,
    metadata?: AudioMetadata,
    volume?: number
  ): Promise<void> {
    const loadSeq = ++activeLoadSeq;
    if (!audioModeInitialized && Platform.OS !== 'web') {
      await ensureAudioMode();
      if (loadSeq !== activeLoadSeq) return;
    }

    if (source.kind === 'youtube' && source.youtubeVideoId) {
      // Switch activeBackend first so clearing the audio player emits no stale events.
      activeBackend = 'youtube';

      if (Platform.OS === 'web') {
        webAudioEngine.clearActiveSource();
      } else if (nativePlayer) {
        try {
          nativePlayer.pause();
          nativePlayer.replace(null);
        } catch {
          // Ignore
        }
        clearNativeLockScreen(nativePlayer);
      }

      youtubeBridge.loadVideo(source.youtubeVideoId, volume);
      return;
    }

    youtubeBridge.pause();
    activeBackend = 'expo-audio';

    if (Platform.OS === 'web') {
      webAudioEngine.loadAndPlay(source.streamUrl, metadata, volume);
      return;
    }

    const player = getOrCreateNativePlayer();
    if (typeof volume === 'number') {
      player.volume = clampVolume(volume);
    }

    // Use AudioPlayer.replace() on Native so ExoPlayer/AVPlayer prepares cleanly and honors HTTP headers.
    player.replace({
      uri: source.streamUrl,
      headers: source.headers,
      name: metadata?.title,
    });
    player.play();
    applyNativeLockScreenMetadata(player, metadata);
  },

  prepareForNewTrack(): void {
    activeLoadSeq += 1;
    youtubeBridge.pause();
    if (Platform.OS === 'web') {
      webAudioEngine.abortAndPrepare();
      return;
    }
    if (nativePlayer) {
      try {
        nativePlayer.pause();
      } catch {
        // Ignore pause errors during transition
      }
    }
  },

  setRepeatSingle(isSingle: boolean): void {
    if (Platform.OS === 'web') {
      webAudioEngine.setRepeatSingle(isSingle);
      return;
    }
    if (!nativePlayer) return;
    try {
      nativePlayer.loop = isSingle;
    } catch {
      // Ignore
    }
  },

  play(): void {
    if (activeBackend === 'youtube') {
      youtubeBridge.play();
      return;
    }
    if (Platform.OS === 'web') {
      webAudioEngine.play();
      return;
    }
    const player = getOrCreateNativePlayer();
    player.play();
  },

  resume(): void {
    if (activeBackend === 'youtube') {
      youtubeBridge.play();
      return;
    }
    if (Platform.OS === 'web') {
      webAudioEngine.resume();
      return;
    }
    const player = getOrCreateNativePlayer();
    player.play();
  },

  pause(): void {
    if (activeBackend === 'youtube') {
      youtubeBridge.pause();
      return;
    }
    if (Platform.OS === 'web') {
      webAudioEngine.pause();
      return;
    }
    if (!nativePlayer) return;
    nativePlayer.pause();
  },

  async seek(seconds: number): Promise<void> {
    const safeSeconds = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
    if (activeBackend === 'youtube') {
      youtubeBridge.seekTo(safeSeconds);
      return;
    }
    if (Platform.OS === 'web') {
      webAudioEngine.seek(safeSeconds);
      return;
    }
    if (!nativePlayer) return;
    await nativePlayer.seekTo(safeSeconds);
  },

  setVolume(volume: number): void {
    const clamped = clampVolume(volume);
    if (activeBackend === 'youtube') {
      youtubeBridge.setVolume(clamped);
    }
    if (Platform.OS === 'web') {
      webAudioEngine.setVolume(clamped);
      return;
    }
    const player = getOrCreateNativePlayer();
    player.volume = clamped;
  },

  dispose(): void {
    activeLoadSeq += 1;
    youtubeBridge.pause();
    youtubeBridge.setStatusListener(null);
    if (Platform.OS === 'web') {
      webAudioEngine.dispose();
    }
    if (statusSubscription) {
      statusSubscription.remove();
      statusSubscription = null;
    }
    if (nativePlayer) {
      clearNativeLockScreen(nativePlayer);
      try {
        nativePlayer.remove();
      } catch {
        // Ignore cleanup errors
      }
      nativePlayer = null;
    }
    callbacksRef = null;
  },
};
