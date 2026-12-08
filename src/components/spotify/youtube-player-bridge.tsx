import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { youtubeBridge } from '@/services/youtubeBridge';

const EMBED_ORIGIN = 'https://musicplayer.expo.dev';

const PLAYER_HTML = `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
    <meta name="referrer" content="strict-origin-when-cross-origin" />
    <style>
      html, body, #player {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        background: #000000;
        overflow: hidden;
      }
    </style>
  </head>
  <body>
    <div id="player"></div>
    <script>
      var player = null;
      var playerReady = false;
      var pendingLoad = null;
      var progressTimer = null;

      function send(payload) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }

      function emitSnapshot(overrides) {
        if (!player || !playerReady) return;
        var state = typeof player.getPlayerState === 'function' ? player.getPlayerState() : -1;
        var currentTime = typeof player.getCurrentTime === 'function' ? player.getCurrentTime() : 0;
        var duration = typeof player.getDuration === 'function' ? player.getDuration() : 0;
        var payload = {
          type: 'status',
          isPlaying: state === 1,
          isBuffering: state === 3,
          isLoaded: state >= 0,
          currentTime: currentTime || 0,
          duration: duration || 0,
          didJustFinish: state === 0,
          error: null
        };
        if (overrides) {
          for (var k in overrides) {
            payload[k] = overrides[k];
          }
        }
        send(payload);
      }

      function startPolling() {
        stopPolling();
        progressTimer = setInterval(function () {
          emitSnapshot();
        }, 250);
      }

      function stopPolling() {
        if (progressTimer) {
          clearInterval(progressTimer);
          progressTimer = null;
        }
      }

      function mapErrorMessage(code) {
        if (code === 101 || code === 150) {
          return 'EMBED_DISABLED:' + code + ':YouTube embed playback is disabled by the track owner.';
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
        return 'YouTube embed player error (' + code + ').';
      }

      function onYouTubeIframeAPIReady() {
        player = new YT.Player('player', {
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
            origin: '${EMBED_ORIGIN}'
          },
          events: {
            onReady: function () {
              playerReady = true;
              send({ type: 'ready' });
              if (pendingLoad) {
                var item = pendingLoad;
                pendingLoad = null;
                window.__ytCmd('load', item);
              }
            },
            onStateChange: function (event) {
              var s = event.data;
              if (s === 1 || s === 3) {
                startPolling();
              } else {
                stopPolling();
              }
              emitSnapshot({ didJustFinish: s === 0 });
            },
            onError: function (event) {
              stopPolling();
              send({
                type: 'status',
                isPlaying: false,
                isBuffering: false,
                isLoaded: false,
                currentTime: 0,
                duration: 0,
                didJustFinish: false,
                error: mapErrorMessage(event.data)
              });
            }
          }
        });
      }

      window.__ytCmd = function (action, payload) {
        if (action === 'load') {
          if (!playerReady || !player) {
            pendingLoad = payload;
            return;
          }
          if (typeof payload.volume === 'number' && typeof player.setVolume === 'function') {
            player.setVolume(Math.round(Math.max(0, Math.min(1, payload.volume)) * 100));
          }
          player.loadVideoById({ videoId: payload.videoId, startSeconds: 0 });
          return;
        }
        if (!playerReady || !player) return;
        if (action === 'play') {
          player.playVideo();
        } else if (action === 'pause') {
          player.pauseVideo();
        } else if (action === 'seek') {
          player.seekTo(payload.seconds || 0, true);
          emitSnapshot();
        } else if (action === 'volume') {
          player.setVolume(Math.round(Math.max(0, Math.min(1, payload.volume)) * 100));
        }
      };

      var tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(tag);
    </script>
  </body>
</html>`;

export function YouTubePlayerBridge() {
  const webViewRef = useRef<WebView<{}>>(null);
  const readyRef = useRef(false);
  const pendingRef = useRef<{ videoId: string; volume?: number } | null>(null);

  const sendCommand = (action: string, payload: Record<string, unknown> = {}) => {
    const js = `window.__ytCmd && window.__ytCmd(${JSON.stringify(action)}, ${JSON.stringify(payload)}); true;`;
    webViewRef.current?.injectJavaScript(js);
  };

  useEffect(() => {
    youtubeBridge.registerController({
      loadVideo: (videoId, volume) => {
        if (!readyRef.current) {
          pendingRef.current = { videoId, volume };
          return;
        }
        sendCommand('load', { videoId, volume });
      },
      play: () => sendCommand('play'),
      pause: () => sendCommand('pause'),
      seekTo: (seconds) => sendCommand('seek', { seconds }),
      setVolume: (volume) => sendCommand('volume', { volume }),
    });

    return () => {
      youtubeBridge.registerController(null);
    };
  }, []);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data) as {
        type?: string;
        isPlaying?: boolean;
        isBuffering?: boolean;
        isLoaded?: boolean;
        currentTime?: number;
        duration?: number;
        didJustFinish?: boolean;
        error?: string | null;
      };

      if (data.type === 'ready') {
        readyRef.current = true;
        if (pendingRef.current) {
          const item = pendingRef.current;
          pendingRef.current = null;
          sendCommand('load', item);
        }
        return;
      }

      if (data.type === 'status') {
        youtubeBridge.emitStatus({
          isPlaying: Boolean(data.isPlaying),
          isBuffering: Boolean(data.isBuffering),
          isLoaded: Boolean(data.isLoaded),
          currentTime: data.currentTime ?? 0,
          duration: data.duration ?? 0,
          didJustFinish: Boolean(data.didJustFinish),
          error: data.error ?? null,
        });
      }
    } catch {
      // Ignore malformed bridge messages
    }
  };

  return (
    <View pointerEvents="none" style={styles.hiddenContainer}>
      <WebView<{}>
        ref={webViewRef}
        source={{ html: PLAYER_HTML, baseUrl: EMBED_ORIGIN }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsFullscreenVideo={false}
        mixedContentMode="compatibility"
        setSupportMultipleWindows={false}
        onMessage={handleMessage}
        style={styles.webview}
      />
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
  webview: {
    width: 240,
    height: 240,
    backgroundColor: 'transparent',
  },
});
