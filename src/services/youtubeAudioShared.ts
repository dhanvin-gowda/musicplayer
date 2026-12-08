import type Innertube from 'youtubei.js';

type GetBasicInfoOptions = NonNullable<Parameters<Innertube['getBasicInfo']>[1]>;
type InnerTubeClient = NonNullable<GetBasicInfoOptions['client']>;
type VideoInfoResult = Awaited<ReturnType<Innertube['getBasicInfo']>>;
type Format = NonNullable<VideoInfoResult['streaming_data']>['adaptive_formats'][number];

export interface ExtractedAudioStream {
  url: string;
  mimeType?: string;
  durationSec?: number;
  headers?: Record<string, string>;
  expiresAtMs: number;
}

export const STREAM_TTL_MS = 45 * 60 * 1000;

const CLIENT_USER_AGENTS: Partial<Record<InnerTubeClient, string>> = {
  IOS: 'com.google.ios.youtube/19.29.1 (iPhone16,2; U; CPU iOS 17_5_1 like Mac OS X;)',
  ANDROID_VR: 'com.google.android.apps.youtube.vr.oculus/1.56.21 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
  ANDROID: 'com.google.android.youtube/19.29.37 (Linux; U; Android 11) gzip',
  TV: 'Mozilla/5.0 (ChromiumStylePlatform) Cobalt/Version',
};

const AUDIO_CLIENTS: readonly InnerTubeClient[] = [
  'IOS',
  'ANDROID_VR',
  'ANDROID',
  'TV',
];

function isAudioFormat(format: Format): boolean {
  return Boolean(format.has_audio && !format.has_video && !format.is_type_otf);
}

function pickBestAudioFormat(
  adaptiveFormats: Format[] = [],
  muxedFormats: Format[] = []
): Format | null {
  const audioOnly = adaptiveFormats.filter((f) => isAudioFormat(f) && Boolean(f.url));
  if (audioOnly.length > 0) {
    // Prefer audio/mp4 (AAC/M4A) for maximum Android ExoPlayer & iOS AVPlayer compatibility
    const mp4Formats = audioOnly
      .filter((f) => f.mime_type?.toLowerCase().includes('audio/mp4'))
      .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
    if (mp4Formats.length > 0) return mp4Formats[0];

    return audioOnly.sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0];
  }

  const muxedWithUrl = muxedFormats
    .filter((f) => Boolean(f.has_audio && f.url && !f.is_type_otf))
    .sort((a, b) => (a.bitrate ?? 0) - (b.bitrate ?? 0));

  return muxedWithUrl[0] ?? null;
}

/**
 * Resolves a direct audio-only (or HLS) stream URL for a YouTube video ID using InnerTube.
 * Tries multiple clients that commonly provide un-ciphered playback URLs.
 */
export async function extractAudioStreamFromInnertube(
  yt: Innertube,
  videoId: string,
  signal?: AbortSignal
): Promise<ExtractedAudioStream | null> {
  const expiresAtMs = Date.now() + STREAM_TTL_MS;

  for (const client of AUDIO_CLIENTS) {
    if (signal?.aborted) return null;

    try {
      const info = await yt.getBasicInfo(videoId, { client });
      const status = info.playability_status?.status;
      if (status && status !== 'OK' && status !== 'CONTENT_CHECK_REQUIRED') {
        continue;
      }

      const durationSec =
        typeof info.basic_info?.duration === 'number' && info.basic_info.duration > 0
          ? Math.round(info.basic_info.duration)
          : undefined;

      const streamingData = info.streaming_data;
      if (!streamingData) continue;

      const userAgent = CLIENT_USER_AGENTS[client];
      const headers = userAgent ? { 'User-Agent': userAgent } : undefined;

      const bestFormat = pickBestAudioFormat(
        streamingData.adaptive_formats,
        streamingData.formats
      );

      if (bestFormat?.url) {
        return {
          url: bestFormat.url,
          mimeType: bestFormat.mime_type,
          durationSec,
          headers,
          expiresAtMs,
        };
      }

      // If formats require signature deciphering and a player instance exists, try deciphering
      const audioCandidates = (streamingData.adaptive_formats ?? []).filter(isAudioFormat);
      if (audioCandidates.length > 0 && yt.session?.player) {
        const sorted = audioCandidates.sort((a, b) => {
          const aMp4 = a.mime_type?.toLowerCase().includes('audio/mp4') ? 1 : 0;
          const bMp4 = b.mime_type?.toLowerCase().includes('audio/mp4') ? 1 : 0;
          if (aMp4 !== bMp4) return bMp4 - aMp4;
          return (b.bitrate ?? 0) - (a.bitrate ?? 0);
        });

        for (const candidate of sorted) {
          try {
            const deciphered = await candidate.decipher(yt.session.player);
            if (deciphered && deciphered.startsWith('http')) {
              return {
                url: deciphered,
                mimeType: candidate.mime_type,
                durationSec,
                headers,
                expiresAtMs,
              };
            }
          } catch {
            // Try next format/client
          }
        }
      }

      if (streamingData.hls_manifest_url) {
        return {
          url: streamingData.hls_manifest_url,
          mimeType: 'application/vnd.apple.mpegurl',
          durationSec,
          headers,
          expiresAtMs,
        };
      }
    } catch {
      // Try next InnerTube client
    }
  }

  return null;
}
