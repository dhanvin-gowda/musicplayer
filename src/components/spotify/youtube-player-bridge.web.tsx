import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { youtubeBridge } from '@/services/youtubeBridge';

interface YTPlayerInstance {
  loadVideoById: (opts: { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  getPlayerState: () => number;
  getCurrentTime: () => number;
  getDuration: () => number;
  destroy: () => void;
}

interface YTGlobal {
  Player: new (
    elId: string,
    opts: {
      host?: string;
      height: string;
      width: string;
      playerVars: Record<string, string | number>;
      events: {
        onReady: () => void;
        onStateChange: (event: { data: number }) => void;
        onError: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

function mapYouTubeError(code: number): string {
  if (code === 101 || code === 150) {
    return `EMBED_DISABLED:${code}:YouTube embed playback is disabled by the track owner.`;
  }
  if (code === 153) {
    return 'YouTube embed configuration error (153).';
  }
  if (code === 100) {
    return 'This YouTube track is unavailable or removed.';
  }
  if (code === 2) {
    return 'Invalid YouTube track ID.';
  }
  return `YouTube embed player error (${code}).`;
}

export function YouTubePlayerBridge() {
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const readyRef = useRef(false);
  const pendingRef = useRef<{ videoId: string; volume?: number } | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }

    const stopPolling = () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };

    const emitSnapshot = (didJustFinish = false) => {
      const p = playerRef.current;
      if (!p || !readyRef.current) return;
      const state = typeof p.getPlayerState === 'function' ? p.getPlayerState() : -1;
      youtubeBridge.emitStatus({
        isPlaying: state === 1,
        isBuffering: state === 3,
        isLoaded: state >= 0,
        currentTime: typeof p.getCurrentTime === 'function' ? p.getCurrentTime() || 0 : 0,
        duration: typeof p.getDuration === 'function' ? p.getDuration() || 0 : 0,
        didJustFinish: didJustFinish || state === 0,
        error: null,
      });
    };

    const startPolling = () => {
      stopPolling();
      timerRef.current = setInterval(() => emitSnapshot(false), 250);
    };

    const initPlayer = () => {
      if (!window.YT?.Player || playerRef.current) return;
      playerRef.current = new window.YT.Player('yt-embed-bridge-player', {
        host: 'https://www.youtube-nocookie.com',
        height: '240',
        width: '240',
        playerVars: {
          autoplay: 1,
          controls: 0,
          playsinline: 1,
          rel: 0,
          fs: 0,
          modestbranding: 1,
          enablejsapi: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            readyRef.current = true;
            if (pendingRef.current && playerRef.current) {
              const item = pendingRef.current;
              pendingRef.current = null;
              if (typeof item.volume === 'number') {
                playerRef.current.setVolume(
                  Math.round(Math.max(0, Math.min(1, item.volume)) * 100)
                );
              }
              playerRef.current.loadVideoById({ videoId: item.videoId, startSeconds: 0 });
            }
          },
          onStateChange: (event) => {
            const s = event.data;
            if (s === 1 || s === 3) startPolling();
            else stopPolling();
            emitSnapshot(s === 0);
          },
          onError: (event) => {
            stopPolling();
            youtubeBridge.emitStatus({
              isPlaying: false,
              isBuffering: false,
              isLoaded: false,
              currentTime: 0,
              duration: 0,
              didJustFinish: false,
              error: mapYouTubeError(event.data),
            });
          },
        },
      });
    };

    youtubeBridge.registerController({
      loadVideo: (videoId, volume) => {
        if (!readyRef.current || !playerRef.current) {
          pendingRef.current = { videoId, volume };
          return;
        }
        if (typeof volume === 'number') {
          playerRef.current.setVolume(Math.round(Math.max(0, Math.min(1, volume)) * 100));
        }
        playerRef.current.loadVideoById({ videoId, startSeconds: 0 });
      },
      play: () => playerRef.current?.playVideo(),
      pause: () => playerRef.current?.pauseVideo(),
      seekTo: (seconds) => {
        playerRef.current?.seekTo(seconds, true);
        emitSnapshot(false);
      },
      setVolume: (volume) => {
        playerRef.current?.setVolume(Math.round(Math.max(0, Math.min(1, volume)) * 100));
      },
    });

    if (window.YT?.Player) {
      initPlayer();
    } else {
      window.onYouTubeIframeAPIReady = initPlayer;
      if (!document.getElementById('yt-iframe-api-script')) {
        const script = document.createElement('script');
        script.id = 'yt-iframe-api-script';
        script.src = 'https://www.youtube.com/iframe_api';
        document.head.appendChild(script);
      }
    }

    return () => {
      stopPolling();
      youtubeBridge.registerController(null);
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore cleanup errors
      }
      playerRef.current = null;
      readyRef.current = false;
    };
  }, []);

  return (
    <View pointerEvents="none" style={styles.hiddenContainer}>
      <div id="yt-embed-bridge-player" />
    </View>
  );
}

const styles = StyleSheet.create({
  hiddenContainer: {
    position: 'absolute',
    width: 240,
    height: 240,
    right: 0,
    bottom: 0,
    opacity: 0.01,
    zIndex: -1,
    overflow: 'hidden',
  },
});
