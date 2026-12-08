import type Innertube from 'youtubei.js';

import {
  attachPoTokenToStreamUrl,
  isBotBlockedError,
  isBotBlockedPlayability,
  type PoTokenProvider,
  type PoTokenResult,
} from '@/services/poTokenShared';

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
  usedPoToken?: boolean;
}

export interface ExtractAudioOptions {
  poTokenProvider?: PoTokenProvider;
  forcePoToken?: boolean;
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
  'MWEB',
  'YTMUSIC',
  'WEB',
];

const PO_REQUIRED_CLIENTS = new Set<InnerTubeClient>([
  'MWEB',
  'YTMUSIC',
  'WEB',
]);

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

function applySessionPoToken(
  yt: Innertube,
  poToken?: string,
  visitorData?: string
): void {
  if (visitorData && yt.session?.context?.client) {
    yt.session.context.client.visitorData = visitorData;
  }
  if (poToken && yt.session) {
    yt.session.po_token = poToken;
    if (yt.session.player) {
      yt.session.player.po_token = poToken;
    }
  }
}

async function resolveVideoInfoStream(
  yt: Innertube,
  videoId: string,
  client: InnerTubeClient,
  expiresAtMs: number,
  poToken?: string
): Promise<{
  stream: ExtractedAudioStream | null;
  needsPoToken: boolean;
}> {
  const info = await yt.getBasicInfo(
    videoId,
    poToken ? { client, po_token: poToken } : { client }
  );

  const playability = info.playability_status;
  const status = playability?.status;
  const reason = playability?.reason;

  if (status && status !== 'OK' && status !== 'CONTENT_CHECK_REQUIRED') {
    return {
      stream: null,
      needsPoToken: !poToken && isBotBlockedPlayability(status, reason),
    };
  }

  const streamingData = info.streaming_data;
  if (!streamingData) {
    return { stream: null, needsPoToken: !poToken };
  }

  const durationSec =
    typeof info.basic_info?.duration === 'number' && info.basic_info.duration > 0
      ? Math.round(info.basic_info.duration)
      : undefined;

  const userAgent = CLIENT_USER_AGENTS[client];
  const headers = userAgent ? { 'User-Agent': userAgent } : undefined;

  const bestFormat = pickBestAudioFormat(
    streamingData.adaptive_formats,
    streamingData.formats
  );

  if (bestFormat?.url) {
    return {
      stream: {
        url: attachPoTokenToStreamUrl(bestFormat.url, poToken),
        mimeType: bestFormat.mime_type,
        durationSec,
        headers,
        expiresAtMs,
        usedPoToken: Boolean(poToken),
      },
      needsPoToken: false,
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
            stream: {
              url: attachPoTokenToStreamUrl(deciphered, poToken),
              mimeType: candidate.mime_type,
              durationSec,
              headers,
              expiresAtMs,
              usedPoToken: Boolean(poToken),
            },
            needsPoToken: false,
          };
        }
      } catch {
        // Try next format/client
      }
    }
  }

  if (streamingData.hls_manifest_url) {
    return {
      stream: {
        url: attachPoTokenToStreamUrl(streamingData.hls_manifest_url, poToken),
        mimeType: 'application/vnd.apple.mpegurl',
        durationSec,
        headers,
        expiresAtMs,
        usedPoToken: Boolean(poToken),
      },
      needsPoToken: false,
    };
  }

  return { stream: null, needsPoToken: !poToken };
}

/**
 * Resolves a direct audio-only (or HLS) stream URL for a YouTube video ID using InnerTube.
 * Tries fast clients first and automatically mints & attaches PO tokens whenever required
 * (bot checks, LOGIN_REQUIRED, 403, missing streaming_data, or Web clients).
 */
export async function extractAudioStreamFromInnertube(
  yt: Innertube,
  videoId: string,
  signal?: AbortSignal,
  options?: ExtractAudioOptions
): Promise<ExtractedAudioStream | null> {
  const expiresAtMs = Date.now() + STREAM_TTL_MS;
  const provider = options?.poTokenProvider;

  const tokenHolder: { current: PoTokenResult | null } = { current: null };
  const ensurePoToken = async (forceRefresh = false): Promise<string | undefined> => {
    if (!provider) return undefined;
    if (!forceRefresh && tokenHolder.current?.poToken) {
      return tokenHolder.current.poToken;
    }

    const minted = await provider.getContentToken(videoId, forceRefresh);
    if (!minted?.poToken) return undefined;

    tokenHolder.current = minted;
    applySessionPoToken(yt, minted.poToken, minted.visitorData);
    return minted.poToken;
  };

  if (options?.forcePoToken) {
    await ensurePoToken(true);
  }

  for (const client of AUDIO_CLIENTS) {
    if (signal?.aborted) return null;

    const requirePoForClient =
      Boolean(options?.forcePoToken) ||
      PO_REQUIRED_CLIENTS.has(client) ||
      Boolean(tokenHolder.current?.poToken);

    let activePoToken = requirePoForClient ? await ensurePoToken(false) : undefined;

    try {
      let attempt = await resolveVideoInfoStream(
        yt,
        videoId,
        client,
        expiresAtMs,
        activePoToken
      );

      if (attempt.stream) {
        return attempt.stream;
      }

      if (attempt.needsPoToken && !activePoToken && provider && !signal?.aborted) {
        activePoToken = await ensurePoToken(false);
        if (activePoToken) {
          attempt = await resolveVideoInfoStream(
            yt,
            videoId,
            client,
            expiresAtMs,
            activePoToken
          );
          if (attempt.stream) {
            return attempt.stream;
          }
        }
      }
    } catch (err) {
      if (!activePoToken && provider && isBotBlockedError(err) && !signal?.aborted) {
        try {
          activePoToken = await ensurePoToken(false);
          if (activePoToken) {
            const retry = await resolveVideoInfoStream(
              yt,
              videoId,
              client,
              expiresAtMs,
              activePoToken
            );
            if (retry.stream) {
              return retry.stream;
            }
          }
        } catch {
          // Continue to next InnerTube client
        }
      }
    }
  }

  return null;
}
