import type Innertube from 'youtubei.js';

import { getServerPoTokenProvider } from '@/services/serverPoToken';

let potInnertubePromise: Promise<Innertube> | null = null;

function getPotInnertube(): Promise<Innertube> {
  if (!potInnertubePromise) {
    const g = globalThis as Record<string, unknown>;
    if (!g.__ExpoImportMetaRegistry) {
      g.__ExpoImportMetaRegistry = { url: '' };
    }

    potInnertubePromise = import('youtubei.js')
      .then((mod) => {
        mod.Log.setLevel(mod.Log.Level.ERROR);
        return mod.Innertube.create({
          lang: 'en',
          location: 'US',
          retrieve_player: false,
          retrieve_innertube_config: false,
          generate_session_locally: true,
          enable_session_cache: false,
        });
      })
      .catch((err) => {
        potInnertubePromise = null;
        throw err;
      });
  }
  return potInnertubePromise;
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const videoId = url.searchParams.get('videoId')?.trim() ?? '';
  const force = url.searchParams.get('force') === '1';

  const provider = getServerPoTokenProvider(getPotInnertube);
  const token = videoId
    ? await provider.getContentToken(videoId, force)
    : await provider.getSessionTokens(force);

  if (!token) {
    return Response.json(
      { ok: false, error: 'Failed to generate PO token' },
      { status: 500 }
    );
  }

  return Response.json({
    ok: true,
    visitorData: token.visitorData ?? null,
    poToken: token.poToken,
    source: token.source,
    expiresAtMs: token.expiresAtMs,
  });
}
