import type Innertube from 'youtubei.js';

import {
  buildLocalSuggestions,
  parseInnerTubeMusicSearch,
  parseInnerTubeSuggestions,
} from '@/services/innertube-parser';

let serverInnertubePromise: Promise<Innertube> | null = null;

function getServerInnertube(): Promise<Innertube> {
  if (!serverInnertubePromise) {
    // Guard Metro's import.meta.url shim when executing in Expo Server API routes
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
          retrieve_player: false,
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

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const query = url.searchParams.get('q')?.trim() ?? '';
  const mode = url.searchParams.get('mode') === 'search' ? 'search' : 'suggest';

  if (!query) {
    return Response.json({
      querySuggestions: [],
      items: [],
      source: 'local',
    });
  }

  try {
    const yt = await getServerInnertube();

    if (mode === 'search') {
      const searchRes = await yt.music.search(query);
      return Response.json(parseInnerTubeMusicSearch(query, searchRes));
    }

    const sections = await yt.music.getSearchSuggestions(query);
    return Response.json(parseInnerTubeSuggestions(query, sections));
  } catch {
    return Response.json(buildLocalSuggestions(query));
  }
}
