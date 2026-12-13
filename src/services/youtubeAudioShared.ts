import type Innertube from 'youtubei.js';

import { awaitWithAbort, withTimeout } from '@/services/asyncHelpers';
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
  allowHls?: boolean;
}

export const STREAM_TTL_MS = 45 * 60 * 1000;

const CLIENT_USER_AGENTS: Partial<Record<InnerTubeClient, string>> = {
  IOS: 'com.google.ios.youtube/19.29.1 (iPhone16,2; U; CPU iOS 17_5_1 like Mac OS X;)',
  ANDROID_VR: 'com.google.android.apps.youtube.vr.oculus/1.56.21 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
  ANDROID: 'com.google.android.youtube/19.29.37 (Linux; U; Android 11) gzip',
  TV: 'Mozilla/5.0 (ChromiumStylePlatform) Cobalt/Version',
};

const FAST_CLIENTS: readonly InnerTubeClient[] = [
  'IOS',
  'ANDROID_VR',
  'ANDROID',
];

const FALLBACK_CLIENTS: readonly InnerTubeClient[] = [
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

const CLIENT_ATTEMPT_TIMEOUT_MS = 4500;
const PO_TOKEN_TIMEOUT_MS = 12_000;
let lastWorkingClient: InnerTubeClient | null = null;
const inFlightExtractions = new Map<string, Promise<ExtractedAudioStream | null>>();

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

function applySessionVisitorData(
  yt: Innertube,
  visitorData?: string
): void {
  if (
    visitorData &&
    yt.session?.context?.client &&
    !yt.session.context.client.visitorData
  ) {
    yt.session.context.client.visitorData = visitorData;
  }
}

async function resolveVideoInfoStream(
  yt: Innertube,
  videoId: string,
  client: InnerTubeClient,
  expiresAtMs: number,
  poToken?: string,
  allowHls = true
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

  if (allowHls && streamingData.hls_manifest_url) {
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

function raceFirstResolvedStream(
  tasks: Promise<{ client: InnerTubeClient; stream: ExtractedAudioStream | null }>[]
): Promise<{ client: InnerTubeClient; stream: ExtractedAudioStream } | null> {
  if (tasks.length === 0) return Promise.resolve(null);

  return new Promise((resolve) => {
    let remaining = tasks.length;
    let settled = false;

    for (const task of tasks) {
      task.then(
        (result) => {
          if (!settled && result.stream) {
            settled = true;
            resolve({ client: result.client, stream: result.stream });
            return;
          }
          remaining -= 1;
          if (!settled && remaining === 0) {
            resolve(null);
          }
        },
        () => {
          remaining -= 1;
          if (!settled && remaining === 0) {
            resolve(null);
          }
        }
      );
    }
  });
}

/**
 * Resolves a direct audio-only (or HLS) stream URL for a YouTube video ID using InnerTube.
 * Races fast clients in parallel (prioritizing `lastWorkingClient`), falls back sequentially
 * through PO-token clients (`TV`, `MWEB`, `YTMUSIC`, `WEB`) with a 4500ms per-client timeout,
 * and deduplicates concurrent extractions independently of individual caller AbortSignals.
 */
export async function extractAudioStreamFromInnertube(
  yt: Innertube,
  videoId: string,
  signal?: AbortSignal,
  options?: ExtractAudioOptions
): Promise<ExtractedAudioStream | null> {
  if (signal?.aborted) {
    return null;
  }

  const allowHls = options?.allowHls ?? true;
  const dedupeKey = `${videoId}:${options?.forcePoToken ? '1' : '0'}:${allowHls ? 'hls' : 'direct'}`;
  let flightPromise = inFlightExtractions.get(dedupeKey);

  if (!flightPromise) {
    const runExtraction = async (): Promise<ExtractedAudioStream | null> => {
      const expiresAtMs = Date.now() + STREAM_TTL_MS;
      const provider = options?.poTokenProvider;

      const tokenHolder: { current: PoTokenResult | null } = { current: null };
      let poTokenFlight: Promise<string | undefined> | null = null;
      const ensurePoToken = async (
        forceRefresh = false
      ): Promise<string | undefined> => {
        if (!provider) return undefined;
        if (!forceRefresh && tokenHolder.current?.poToken) {
          return tokenHolder.current.poToken;
        }
        if (!forceRefresh && poTokenFlight) {
          return poTokenFlight;
        }

        const flight = withTimeout(
          provider.getContentToken(videoId, forceRefresh),
          PO_TOKEN_TIMEOUT_MS
        )
          .then((minted) => {
            if (!minted?.poToken) return undefined;
            tokenHolder.current = minted;
            applySessionVisitorData(yt, minted.visitorData);
            return minted.poToken;
          })
          .finally(() => {
            if (poTokenFlight === flight) {
              poTokenFlight = null;
            }
          });

        poTokenFlight = flight;
        return flight;
      };

      if (options?.forcePoToken) {
        await ensurePoToken(true);
      }

      const trySingleClient = async (
        client: InnerTubeClient
      ): Promise<ExtractedAudioStream | null> => {
        const isWebPoClient = PO_REQUIRED_CLIENTS.has(client);
        const requirePoForClient =
          isWebPoClient || (client === 'TV' && Boolean(options?.forcePoToken));

        let activePoToken = requirePoForClient
          ? await ensurePoToken(false)
          : undefined;

        try {
          let attempt = await withTimeout(
            resolveVideoInfoStream(
              yt,
              videoId,
              client,
              expiresAtMs,
              activePoToken,
              allowHls
            ),
            CLIENT_ATTEMPT_TIMEOUT_MS
          );

          if (attempt?.stream) {
            return attempt.stream;
          }

          if (attempt?.needsPoToken && !activePoToken && provider && isWebPoClient) {
            activePoToken = await ensurePoToken(false);
            if (activePoToken) {
              attempt = await withTimeout(
                resolveVideoInfoStream(
                  yt,
                  videoId,
                  client,
                  expiresAtMs,
                  activePoToken,
                  allowHls
                ),
                CLIENT_ATTEMPT_TIMEOUT_MS
              );
              if (attempt?.stream) {
                return attempt.stream;
              }
            }
          }
        } catch (err) {
          if (!activePoToken && provider && isWebPoClient && isBotBlockedError(err)) {
            try {
              activePoToken = await ensurePoToken(false);
              if (activePoToken) {
                const retry = await withTimeout(
                  resolveVideoInfoStream(
                    yt,
                    videoId,
                    client,
                    expiresAtMs,
                    activePoToken,
                    allowHls
                  ),
                  CLIENT_ATTEMPT_TIMEOUT_MS
                );
                if (retry?.stream) {
                  return retry.stream;
                }
              }
            } catch {
              // Continue to next InnerTube client
            }
          }
        }
        return null;
      };

      // When `forcePoToken` is set (after an upstream 403/410), skip non-PO mobile clients
      // and resolve directly via TV / WebPO-backed fallback clients.
      if (!options?.forcePoToken) {
        // Race all fast non-PO clients in parallel (putting lastWorkingClient first) so a throttled client never stalls fallback.
        const orderedFast = lastWorkingClient && FAST_CLIENTS.includes(lastWorkingClient)
          ? [lastWorkingClient, ...FAST_CLIENTS.filter((c) => c !== lastWorkingClient)]
          : [...FAST_CLIENTS];

        const fastWinner = await raceFirstResolvedStream(
          orderedFast.map(async (client) => ({
            client,
            stream: await trySingleClient(client),
          }))
        );

        if (fastWinner) {
          lastWorkingClient = fastWinner.client;
          return fastWinner.stream;
        }
      }

      // Fall back to TV first, then race WebPO clients in parallel so one stalled client doesn't delay playback.
      const tvStream = await trySingleClient('TV');
      if (tvStream) {
        lastWorkingClient = 'TV';
        return tvStream;
      }

      const poWinner = await raceFirstResolvedStream(
        FALLBACK_CLIENTS.filter((c) => c !== 'TV').map(async (client) => ({
          client,
          stream: await trySingleClient(client),
        }))
      );
      if (poWinner) {
        lastWorkingClient = poWinner.client;
        return poWinner.stream;
      }

      return null;
    };

    flightPromise = runExtraction().finally(() => {
      inFlightExtractions.delete(dedupeKey);
    });
    inFlightExtractions.set(dedupeKey, flightPromise);
  }

  try {
    return await awaitWithAbort(flightPromise, signal);
  } catch {
    return null;
  }
}
