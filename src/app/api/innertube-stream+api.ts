import type Innertube from 'youtubei.js';

import { fetchWithTimeout } from '@/services/asyncHelpers';
import { getServerPoTokenProvider } from '@/services/serverPoToken';
import {
  extractAudioStreamFromInnertube,
  type ExtractedAudioStream,
} from '@/services/youtubeAudioShared';

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{6,20}$/;
const UPSTREAM_FETCH_TIMEOUT_MS = 15_000;
const CACHE_LIMIT = 120;
const serverStreamCache = new Map<string, ExtractedAudioStream>();
const inFlightResolutions = new Map<string, Promise<ExtractedAudioStream | null>>();

let serverInnertubePromise: Promise<Innertube> | null = null;

function getServerInnertube(): Promise<Innertube> {
  if (!serverInnertubePromise) {
    const g = globalThis as Record<string, unknown>;
    if (!g.__ExpoImportMetaRegistry) {
      g.__ExpoImportMetaRegistry = { url: '' };
    }

    serverInnertubePromise = import('youtubei.js')
      .then((mod) => {
        mod.Log.setLevel(mod.Log.Level.ERROR);
        return mod.Innertube.create({
          lang: 'en',
          location: 'US',
          retrieve_player: true,
          retrieve_innertube_config: false,
          generate_session_locally: true,
          enable_session_cache: false,
        });
      })
      .catch((err) => {
        serverInnertubePromise = null;
        throw err;
      });
  }
  return serverInnertubePromise;
}

// Warmed explicitly via GET /api/innertube-stream?warm=1 or on first stream request

const serverPoProvider = getServerPoTokenProvider(getServerInnertube);

async function resolveStream(
  videoId: string,
  forcePoToken = false
): Promise<ExtractedAudioStream | null> {
  if (forcePoToken) {
    serverStreamCache.delete(videoId);
    serverPoProvider.invalidate(videoId);
  } else {
    const cached = serverStreamCache.get(videoId);
    if (cached && cached.expiresAtMs > Date.now()) {
      return cached;
    }
  }

  const flightKey = `${videoId}:${forcePoToken ? '1' : '0'}`;
  const existingFlight = inFlightResolutions.get(flightKey);
  if (existingFlight) {
    return existingFlight;
  }

  const resolvePromise = (async (): Promise<ExtractedAudioStream | null> => {
    const yt = await getServerInnertube();
    const extracted = await extractAudioStreamFromInnertube(
      yt,
      videoId,
      undefined,
      {
        poTokenProvider: serverPoProvider,
        forcePoToken,
        allowHls: false,
      }
    );
    if (!extracted) return null;

    if (serverStreamCache.size >= CACHE_LIMIT) {
      const oldest = serverStreamCache.keys().next().value;
      if (oldest) serverStreamCache.delete(oldest);
    }
    serverStreamCache.set(videoId, extracted);

    return extracted;
  })().finally(() => {
    inFlightResolutions.delete(flightKey);
  });

  inFlightResolutions.set(flightKey, resolvePromise);
  return resolvePromise;
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (url.searchParams.get('warm') === '1') {
    void getServerInnertube().catch(() => {});
    return Response.json({ ok: true });
  }
  const videoId = url.searchParams.get('videoId')?.trim() ?? '';
  const probe = url.searchParams.get('probe') === '1';
  const force = url.searchParams.get('force') === '1';

  if (!VIDEO_ID_REGEX.test(videoId)) {
    return Response.json({ ok: false, error: 'Invalid videoId' }, { status: 400 });
  }

  try {
    const stream = await resolveStream(videoId, force);
    if (request.signal?.aborted) {
      return new Response(null, { status: 499 });
    }
    if (!stream) {
      return Response.json(
        { ok: false, error: 'No direct audio stream available' },
        { status: 404 }
      );
    }

    if (probe) {
      return Response.json({
        ok: true,
        durationSec: stream.durationSec,
        mimeType: stream.mimeType,
        usedPoToken: Boolean(stream.usedPoToken),
      });
    }

    let activeStream = stream;
    const upstreamHeaders = new Headers(activeStream.headers);
    const range = request.headers.get('range');
    if (range) {
      upstreamHeaders.set('Range', range);
    }

    let upstream: Response | null = null;
    try {
      upstream = await fetchWithTimeout(
        activeStream.url,
        { headers: upstreamHeaders, signal: request.signal },
        UPSTREAM_FETCH_TIMEOUT_MS
      );
    } catch {
      if (request.signal?.aborted) {
        return new Response(null, { status: 499 });
      }
      upstream = null;
    }

    // Retry once forcing a fresh PO Token + InnerTube stream if upstream timed out, dropped,
    // or returned 403/410/5xx (common when resuming a paused Range stream).
    if (!upstream || upstream.status === 403 || upstream.status === 410 || upstream.status >= 500) {
      if (upstream) {
        void upstream.body?.cancel?.().catch(() => {});
      }
      serverStreamCache.delete(videoId);
      const refreshed = await resolveStream(videoId, true);
      if (request.signal?.aborted) {
        return new Response(null, { status: 499 });
      }
      if (refreshed) {
        activeStream = refreshed;
        const retryHeaders = new Headers(refreshed.headers);
        if (range) retryHeaders.set('Range', range);
        upstream = await fetchWithTimeout(
          refreshed.url,
          { headers: retryHeaders, signal: request.signal },
          UPSTREAM_FETCH_TIMEOUT_MS
        );
      }
    }

    if (!upstream || (!upstream.ok && upstream.status !== 206)) {
      if (upstream) {
        void upstream.body?.cancel?.().catch(() => {});
      }
      serverStreamCache.delete(videoId);
      return Response.json(
        { ok: false, error: `Upstream audio error (${upstream?.status ?? 'network'})` },
        { status: 502 }
      );
    }

    if (request.signal && upstream.body) {
      const bodyToCancel = upstream.body;
      request.signal.addEventListener(
        'abort',
        () => {
          void bodyToCancel.cancel().catch(() => {});
        },
        { once: true }
      );
    }

    const responseHeaders = new Headers();
    const contentType =
      upstream.headers.get('content-type') ||
      activeStream.mimeType?.split(';')[0] ||
      'audio/mp4';
    responseHeaders.set('Content-Type', contentType);
    responseHeaders.set('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
    responseHeaders.set('Cache-Control', 'no-store');

    const contentLength = upstream.headers.get('content-length');
    if (contentLength) {
      responseHeaders.set('Content-Length', contentLength);
    }
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) {
      responseHeaders.set('Content-Range', contentRange);
    }

    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    if (request.signal?.aborted) {
      return new Response(null, { status: 499 });
    }
    return Response.json(
      { ok: false, error: 'Failed to resolve YouTube audio stream' },
      { status: 500 }
    );
  }
}
