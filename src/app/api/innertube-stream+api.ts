import type Innertube from 'youtubei.js';

import { getServerPoTokenProvider } from '@/services/serverPoToken';
import {
  extractAudioStreamFromInnertube,
  type ExtractedAudioStream,
} from '@/services/youtubeAudioShared';

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{6,20}$/;
const CACHE_LIMIT = 80;
const serverStreamCache = new Map<string, ExtractedAudioStream>();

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

  const yt = await getServerInnertube();
  const extracted = await extractAudioStreamFromInnertube(
    yt,
    videoId,
    undefined,
    {
      poTokenProvider: serverPoProvider,
      forcePoToken,
    }
  );
  if (!extracted) return null;

  if (serverStreamCache.size >= CACHE_LIMIT) {
    const oldest = serverStreamCache.keys().next().value;
    if (oldest) serverStreamCache.delete(oldest);
  }
  serverStreamCache.set(videoId, extracted);

  return extracted;
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const videoId = url.searchParams.get('videoId')?.trim() ?? '';
  const probe = url.searchParams.get('probe') === '1';
  const force = url.searchParams.get('force') === '1';

  if (!VIDEO_ID_REGEX.test(videoId)) {
    return Response.json({ ok: false, error: 'Invalid videoId' }, { status: 400 });
  }

  try {
    const stream = await resolveStream(videoId, force);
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

    const upstreamHeaders = new Headers(stream.headers);
    const range = request.headers.get('range');
    if (range) {
      upstreamHeaders.set('Range', range);
    }

    let upstream = await fetch(stream.url, { headers: upstreamHeaders });

    // Retry once forcing a fresh PO Token + InnerTube stream if upstream returned 403/410
    if (upstream.status === 403 || upstream.status === 410) {
      const refreshed = await resolveStream(videoId, true);
      if (refreshed) {
        const retryHeaders = new Headers(refreshed.headers);
        if (range) retryHeaders.set('Range', range);
        upstream = await fetch(refreshed.url, { headers: retryHeaders });
      }
    }

    if (!upstream.ok && upstream.status !== 206) {
      return Response.json(
        { ok: false, error: `Upstream audio error (${upstream.status})` },
        { status: 502 }
      );
    }

    const responseHeaders = new Headers();
    const contentType =
      upstream.headers.get('content-type') || stream.mimeType?.split(';')[0] || 'audio/mp4';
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
    return Response.json(
      { ok: false, error: 'Failed to resolve YouTube audio stream' },
      { status: 500 }
    );
  }
}
