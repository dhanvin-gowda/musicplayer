import type { AudioStatusSnapshot } from '@/services/audioService';

export interface YouTubeEmbedController {
  loadVideo: (videoId: string, volume?: number) => void;
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (volume: number) => void;
}

type StatusListener = (snapshot: AudioStatusSnapshot) => void;

let controllerRef: YouTubeEmbedController | null = null;
let statusListenerRef: StatusListener | null = null;
let queuedLoad: { videoId: string; volume?: number } | null = null;

export const youtubeBridge = {
  registerController(controller: YouTubeEmbedController | null): void {
    controllerRef = controller;
    if (controller && queuedLoad) {
      const pending = queuedLoad;
      queuedLoad = null;
      controller.loadVideo(pending.videoId, pending.volume);
    }
  },

  setStatusListener(listener: StatusListener | null): void {
    statusListenerRef = listener;
  },

  emitStatus(snapshot: AudioStatusSnapshot): void {
    statusListenerRef?.(snapshot);
  },

  loadVideo(videoId: string, volume?: number): void {
    if (!controllerRef) {
      queuedLoad = { videoId, volume };
      return;
    }
    controllerRef.loadVideo(videoId, volume);
  },

  play(): void {
    controllerRef?.play();
  },

  pause(): void {
    controllerRef?.pause();
  },

  seekTo(seconds: number): void {
    controllerRef?.seekTo(seconds);
  },

  setVolume(volume: number): void {
    controllerRef?.setVolume(volume);
  },
};
