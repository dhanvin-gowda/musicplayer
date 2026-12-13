import type { AudioMetadata } from 'expo-audio';

import type { AudioStatusSnapshot } from '@/services/audioService';

// Tiny 1-frame silent PCM WAV used solely to unlock HTMLAudioElement autoplay synchronously
// inside a user click gesture before an async stream resolution completes.
const SILENT_UNLOCK_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

const TIME_EMIT_INTERVAL_MS = 250;
const RESUME_STALL_CHECK_MS = 3500;

export interface WebAudioCallbacks {
  onStatusUpdate: (snapshot: AudioStatusSnapshot) => void;
  onPlayRequested?: () => void;
  onPauseRequested?: () => void;
  onNextTrack?: () => void;
  onPreviousTrack?: () => void;
  onSeekTo?: (seconds: number) => void;
}

function appendRecoveryNonce(rawUrl: string): string {
  if (!rawUrl.startsWith('/api/innertube-stream')) {
    return rawUrl;
  }
  try {
    const parsed = new URL(rawUrl, window.location.origin);
    parsed.searchParams.set('_r', String(Date.now()));
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    const sep = rawUrl.includes('?') ? '&' : '?';
    return `${rawUrl}${sep}_r=${Date.now()}`;
  }
}

function mapMediaErrorMessage(mediaError: MediaError | null): string {
  if (!mediaError) {
    return 'Audio stream source failed to load.';
  }
  switch (mediaError.code) {
    case 1:
      return 'Audio loading was aborted.';
    case 2:
      return 'Network error while streaming audio.';
    case 3:
      return 'Audio decoding failed.';
    case 4:
      return 'Audio stream source is unsupported or unavailable.';
    default:
      return mediaError.message || `Audio playback error (code ${mediaError.code}).`;
  }
}

class WebAudioEngine {
  private audio: HTMLAudioElement | null = null;
  private callbacks: WebAudioCallbacks | null = null;
  private currentSourceUrl: string | null = null;
  private currentVolume = 1;
  private loopSingle = false;

  private hasGestureUnlock = false;
  private isPrimingSilent = false;
  private isIntentionalAbort = false;
  private wantPlaying = false;
  private isBuffering = false;
  private isLoaded = false;
  private knownDuration = 0;
  private lastKnownTime = 0;
  private lastEmitMs = 0;
  private pendingSeekSec: number | null = null;
  private recoveryAttempted = false;
  private stallTimer: ReturnType<typeof setTimeout> | null = null;
  private playbackGeneration = 0;

  private clearStallTimer(): void {
    if (this.stallTimer) {
      clearTimeout(this.stallTimer);
      this.stallTimer = null;
    }
  }

  private ensureElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      return null;
    }
    if (this.audio) {
      return this.audio;
    }

    const el = new Audio();
    el.preload = 'auto';
    el.volume = this.currentVolume;
    el.loop = this.loopSingle;

    el.addEventListener('loadedmetadata', () => {
      if (this.isPrimingSilent || this.isIntentionalAbort || !this.currentSourceUrl) {
        return;
      }
      if (Number.isFinite(el.duration) && el.duration > 0) {
        this.knownDuration = el.duration;
      }
      if (this.pendingSeekSec !== null && el.seekable.length > 0) {
        const target =
          this.knownDuration > 0
            ? Math.min(this.pendingSeekSec, Math.max(0, this.knownDuration - 0.5))
            : this.pendingSeekSec;
        this.pendingSeekSec = null;
        try {
          el.currentTime = target;
          this.lastKnownTime = target;
        } catch {
          // Ignore seek errors on unseekable streams
        }
      }
      this.emitStatus(false, null);
    });

    el.addEventListener('loadeddata', () => {
      if (this.isPrimingSilent || this.isIntentionalAbort || !this.currentSourceUrl) {
        return;
      }
      this.isLoaded = true;
      this.isBuffering = false;
      this.emitStatus(false, null);
    });

    el.addEventListener('canplay', () => {
      if (this.isPrimingSilent || this.isIntentionalAbort || !this.currentSourceUrl) {
        return;
      }
      this.isLoaded = true;
      this.isBuffering = false;
      if (this.pendingSeekSec !== null) {
        const target =
          this.knownDuration > 0
            ? Math.min(this.pendingSeekSec, Math.max(0, this.knownDuration - 0.5))
            : this.pendingSeekSec;
        this.pendingSeekSec = null;
        try {
          el.currentTime = target;
          this.lastKnownTime = target;
        } catch {
          // Ignore
        }
      }
      this.emitStatus(false, null);
    });

    el.addEventListener('canplaythrough', () => {
      if (this.isPrimingSilent || this.isIntentionalAbort || !this.currentSourceUrl) {
        return;
      }
      this.isLoaded = true;
      this.isBuffering = false;
      this.emitStatus(false, null);
    });

    el.addEventListener('playing', () => {
      if (this.isPrimingSilent || this.isIntentionalAbort || !this.currentSourceUrl) {
        return;
      }
      this.hasGestureUnlock = true;
      this.isLoaded = true;
      this.isBuffering = false;
      this.wantPlaying = true;
      this.recoveryAttempted = false;
      this.clearStallTimer();
      this.updateMediaSessionState('playing');
      this.emitStatus(false, null);
    });

    el.addEventListener('play', () => {
      if (this.isPrimingSilent || this.isIntentionalAbort || !this.currentSourceUrl) {
        return;
      }
      this.hasGestureUnlock = true;
      this.wantPlaying = true;
      this.updateMediaSessionState('playing');
      this.emitStatus(false, null);
    });

    el.addEventListener('pause', () => {
      if (this.isPrimingSilent || this.isIntentionalAbort || !this.currentSourceUrl) {
        return;
      }
      if (!el.ended) {
        this.wantPlaying = false;
        this.isBuffering = false;
        this.clearStallTimer();
        if (Number.isFinite(el.currentTime)) {
          this.lastKnownTime = el.currentTime;
        }
        this.updateMediaSessionState('paused');
        this.emitStatus(false, null);
      }
    });

    el.addEventListener('waiting', () => {
      if (this.isPrimingSilent || this.isIntentionalAbort || !this.currentSourceUrl) {
        return;
      }
      if (this.wantPlaying && !el.paused && !el.ended) {
        this.isBuffering = true;
        this.emitStatus(false, null);
      }
    });

    el.addEventListener('seeked', () => {
      if (this.isPrimingSilent || this.isIntentionalAbort || !this.currentSourceUrl) {
        return;
      }
      this.lastKnownTime = el.currentTime || 0;
      this.updatePositionState();
      this.emitStatus(false, null);
    });

    el.addEventListener('timeupdate', () => {
      if (this.isPrimingSilent || this.isIntentionalAbort || !this.currentSourceUrl) {
        return;
      }
      const pos = el.currentTime || 0;
      if (pos > this.lastKnownTime && !el.paused) {
        this.isBuffering = false;
        this.recoveryAttempted = false;
        this.clearStallTimer();
      }
      this.lastKnownTime = pos;
      const now = Date.now();
      if (now - this.lastEmitMs >= TIME_EMIT_INTERVAL_MS) {
        this.lastEmitMs = now;
        this.updatePositionState();
        this.emitStatus(false, null);
      }
    });

    el.addEventListener('ended', () => {
      if (this.isPrimingSilent) {
        this.isPrimingSilent = false;
        return;
      }
      if (this.isIntentionalAbort || !this.currentSourceUrl) {
        return;
      }
      this.clearStallTimer();
      if (this.loopSingle) {
        el.currentTime = 0;
        this.lastKnownTime = 0;
        void this.playInternal('loop');
        return;
      }
      this.wantPlaying = false;
      this.isBuffering = false;
      this.updateMediaSessionState('paused');
      this.emitStatus(true, null);
    });

    el.addEventListener('error', () => {
      if (this.isPrimingSilent || this.isIntentionalAbort || !this.currentSourceUrl) {
        return;
      }
      const mediaErr = el.error;
      // Ignore synthetic abort code when we cancelled an old track intentionally
      if (mediaErr?.code === 1 && !this.wantPlaying) {
        return;
      }
      this.clearStallTimer();
      this.isLoaded = false;
      this.isBuffering = false;
      this.wantPlaying = false;
      this.updateMediaSessionState('paused');
      this.emitStatus(false, mapMediaErrorMessage(mediaErr));
    });

    this.audio = el;
    return el;
  }

  private emitStatus(didJustFinish: boolean, error: string | null): void {
    const el = this.audio;
    const playing = Boolean(el && !el.paused && !el.ended && !error);
    const currentTime =
      el && Number.isFinite(el.currentTime) ? el.currentTime : this.lastKnownTime;
    const duration =
      el && Number.isFinite(el.duration) && el.duration > 0
        ? el.duration
        : this.knownDuration;

    this.callbacks?.onStatusUpdate({
      isPlaying: playing,
      isBuffering: error ? false : this.isBuffering,
      isLoaded: this.isLoaded || Boolean(el && el.readyState >= 2),
      currentTime,
      duration,
      didJustFinish,
      error,
    });
  }

  private updateMediaSessionMetadata(metadata?: AudioMetadata): void {
    if (typeof navigator === 'undefined' || !navigator.mediaSession) {
      return;
    }
    try {
      if (metadata && typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: metadata.title ?? '',
          artist: metadata.artist ?? '',
          album: metadata.albumTitle ?? '',
          artwork: metadata.artworkUrl
            ? [{ src: metadata.artworkUrl }]
            : [],
        });
      } else {
        navigator.mediaSession.metadata = null;
      }
    } catch {
      // Ignore MediaMetadata errors on unsupported browsers
    }
  }

  private updateMediaSessionState(state: 'playing' | 'paused' | 'none'): void {
    if (typeof navigator === 'undefined' || !navigator.mediaSession) {
      return;
    }
    try {
      navigator.mediaSession.playbackState = state;
      this.updatePositionState();
    } catch {
      // Ignore
    }
  }

  private updatePositionState(): void {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaSession ||
      typeof navigator.mediaSession.setPositionState !== 'function'
    ) {
      return;
    }
    const el = this.audio;
    const duration =
      el && Number.isFinite(el.duration) && el.duration > 0
        ? el.duration
        : this.knownDuration;
    if (!duration || duration <= 0) return;

    const position = Math.min(
      duration,
      Math.max(0, el && Number.isFinite(el.currentTime) ? el.currentTime : this.lastKnownTime)
    );
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: el?.playbackRate ?? 1,
        position,
      });
    } catch {
      // Ignore invalid position state
    }
  }

  private registerMediaSessionHandlers(): void {
    if (typeof navigator === 'undefined' || !navigator.mediaSession) {
      return;
    }
    const ms = navigator.mediaSession;
    if (typeof ms.setActionHandler !== 'function') return;

    const safeSet = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null
    ) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Ignore unsupported action
      }
    };

    safeSet('play', () => {
      this.callbacks?.onPlayRequested?.();
    });
    safeSet('pause', () => {
      this.callbacks?.onPauseRequested?.();
    });
    safeSet('nexttrack', () => {
      this.callbacks?.onNextTrack?.();
    });
    safeSet('previoustrack', () => {
      this.callbacks?.onPreviousTrack?.();
    });
    safeSet('seekto', (details) => {
      if (typeof details.seekTime === 'number') {
        this.callbacks?.onSeekTo?.(details.seekTime);
      }
    });
  }

  private scheduleStallRecovery(generation: number): void {
    this.clearStallTimer();
    const el = this.audio;
    if (!el) return;
    const startTime = el.currentTime || 0;

    this.stallTimer = setTimeout(() => {
      this.stallTimer = null;
      if (
        generation !== this.playbackGeneration ||
        !this.wantPlaying ||
        !this.currentSourceUrl ||
        this.isIntentionalAbort
      ) {
        return;
      }
      const currentEl = this.audio;
      if (!currentEl) return;
      const progressed =
        !currentEl.paused &&
        currentEl.readyState >= 3 &&
        currentEl.currentTime > startTime + 0.05;
      if (!progressed && !this.recoveryAttempted) {
        this.recoveryAttempted = true;
        this.rearmCurrentSourceAndPlay();
      }
    }, RESUME_STALL_CHECK_MS);
  }

  private async playInternal(reason: 'load' | 'resume' | 'recover' | 'loop'): Promise<void> {
    const el = this.ensureElement();
    if (!el || !this.currentSourceUrl) return;
    const generation = this.playbackGeneration;

    if (reason === 'resume') {
      this.scheduleStallRecovery(generation);
    }

    try {
      await el.play();
      if (generation !== this.playbackGeneration) return;
      this.hasGestureUnlock = true;
      this.isBuffering = el.readyState < 3;
      this.updateMediaSessionState('playing');
      this.emitStatus(false, null);
    } catch (err) {
      if (generation !== this.playbackGeneration || this.isIntentionalAbort) {
        return;
      }

      const name = err instanceof Error ? err.name : '';
      if (name === 'AbortError') {
        // Play interrupted by pause() or source switch; sync true element state without raising an error
        if (!this.wantPlaying || el.paused) {
          this.isBuffering = false;
          this.emitStatus(false, null);
        }
        return;
      }

      if (reason === 'resume' && !this.recoveryAttempted && name !== 'NotAllowedError') {
        this.recoveryAttempted = true;
        this.rearmCurrentSourceAndPlay();
        return;
      }

      this.clearStallTimer();
      this.wantPlaying = false;
      this.isBuffering = false;
      this.updateMediaSessionState('paused');
      const message =
        name === 'NotAllowedError'
          ? 'Browser blocked automatic audio playback. Tap Play again.'
          : err instanceof Error && err.message
            ? err.message
            : 'Unable to resume audio playback.';
      this.emitStatus(false, message);
    }
  }

  private rearmCurrentSourceAndPlay(): void {
    const el = this.ensureElement();
    if (!el || !this.currentSourceUrl) return;

    const resumeAt = Math.max(
      0,
      Number.isFinite(el.currentTime) && el.currentTime > 0
        ? el.currentTime
        : this.lastKnownTime
    );
    this.playbackGeneration += 1;
    this.isIntentionalAbort = false;
    this.isLoaded = false;
    this.isBuffering = true;
    this.wantPlaying = true;
    this.pendingSeekSec = resumeAt > 0.5 ? resumeAt : null;

    el.src = appendRecoveryNonce(this.currentSourceUrl);
    el.load();
    this.emitStatus(false, null);
    void this.playInternal('recover');
  }

  setCallbacks(callbacks: WebAudioCallbacks | null): void {
    this.callbacks = callbacks;
    if (callbacks) {
      this.ensureElement();
      this.registerMediaSessionHandlers();
    }
  }

  /**
   * Synchronously unlocks the persistent HTMLAudioElement inside a user tap/click handler
   * before any async track resolution awaits, avoiding browser NotAllowedError blocks.
   */
  unlockFromUserGesture(): void {
    const el = this.ensureElement();
    if (!el || this.hasGestureUnlock || this.currentSourceUrl) {
      return;
    }
    try {
      this.isPrimingSilent = true;
      el.src = SILENT_UNLOCK_WAV;
      const playResult = el.play();
      if (playResult && typeof playResult.then === 'function') {
        void playResult
          .then(() => {
            this.hasGestureUnlock = true;
            if (this.isPrimingSilent) {
              this.isPrimingSilent = false;
              if (!this.currentSourceUrl) {
                el.pause();
                el.removeAttribute('src');
                el.load();
              }
            }
          })
          .catch(() => {
            this.isPrimingSilent = false;
          });
      }
    } catch {
      this.isPrimingSilent = false;
    }
  }

  /**
   * Immediately pauses and aborts any active HTTP audio stream before resolving a new track.
   */
  abortAndPrepare(): void {
    this.playbackGeneration += 1;
    this.clearStallTimer();
    this.wantPlaying = false;
    this.isBuffering = false;
    this.isLoaded = false;
    this.knownDuration = 0;
    this.lastKnownTime = 0;
    this.pendingSeekSec = null;
    this.recoveryAttempted = false;
    this.currentSourceUrl = null;

    const el = this.ensureElement();
    if (!el) return;

    this.unlockFromUserGesture();

    if (this.isPrimingSilent) {
      return;
    }

    if (el.currentSrc || el.hasAttribute('src')) {
      this.isIntentionalAbort = true;
      try {
        el.pause();
        el.removeAttribute('src');
        el.load();
      } catch {
        // Ignore cleanup errors
      }
    }
    this.updateMediaSessionState('paused');
  }

  loadAndPlay(url: string, metadata?: AudioMetadata, volume?: number): void {
    const el = this.ensureElement();
    if (!el) return;

    this.playbackGeneration += 1;
    this.clearStallTimer();
    this.isPrimingSilent = false;
    this.isIntentionalAbort = false;
    this.currentSourceUrl = url;
    this.isLoaded = false;
    this.isBuffering = true;
    this.wantPlaying = true;
    this.knownDuration = 0;
    this.lastKnownTime = 0;
    this.pendingSeekSec = null;
    this.recoveryAttempted = false;

    if (typeof volume === 'number') {
      this.currentVolume = Math.max(0, Math.min(1, volume));
      el.volume = this.currentVolume;
    }
    el.loop = this.loopSingle;

    el.src = url;
    el.load();

    this.updateMediaSessionMetadata(metadata);
    this.registerMediaSessionHandlers();
    this.updateMediaSessionState('playing');
    this.emitStatus(false, null);

    void this.playInternal('load');
  }

  play(): void {
    this.resume();
  }

  resume(): void {
    const el = this.ensureElement();
    if (!el || !this.currentSourceUrl) {
      return;
    }
    this.isPrimingSilent = false;
    this.isIntentionalAbort = false;
    this.wantPlaying = true;
    this.playbackGeneration += 1;

    // Re-arm the proxy/stream cleanly if the paused element dropped its source, errored, or lost data
    if (
      el.error ||
      el.networkState === 3 ||
      (el.readyState === 0 && this.lastKnownTime > 0) ||
      !el.currentSrc
    ) {
      this.rearmCurrentSourceAndPlay();
      return;
    }

    this.isBuffering = el.readyState < 3;
    this.updateMediaSessionState('playing');
    void this.playInternal('resume');
  }

  pause(): void {
    const el = this.audio;
    this.clearStallTimer();
    this.wantPlaying = false;
    this.isBuffering = false;
    if (!el) return;

    if (Number.isFinite(el.currentTime)) {
      this.lastKnownTime = el.currentTime;
    }
    el.pause();
    this.updateMediaSessionState('paused');
    if (this.currentSourceUrl && !this.isIntentionalAbort) {
      this.emitStatus(false, null);
    }
  }

  seek(seconds: number): void {
    const el = this.audio;
    if (!el) return;
    const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
    this.lastKnownTime = safe;
    if (this.pendingSeekSec !== null) {
      this.pendingSeekSec = safe;
    }
    try {
      el.currentTime = safe;
      this.updatePositionState();
      this.emitStatus(false, null);
    } catch {
      // Defer seek until metadata loads
      this.pendingSeekSec = safe;
    }
  }

  setVolume(volume: number): void {
    this.currentVolume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 1));
    if (this.audio) {
      this.audio.volume = this.currentVolume;
    }
  }

  setRepeatSingle(isSingle: boolean): void {
    this.loopSingle = isSingle;
    if (this.audio) {
      this.audio.loop = isSingle;
    }
  }

  clearActiveSource(): void {
    this.abortAndPrepare();
    this.updateMediaSessionMetadata(undefined);
    this.updateMediaSessionState('none');
  }

  dispose(): void {
    this.clearActiveSource();
    this.callbacks = null;
    this.audio = null;
    this.hasGestureUnlock = false;
  }
}

export const webAudioEngine = new WebAudioEngine();
