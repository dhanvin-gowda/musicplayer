import type Innertube from 'youtubei.js';

import {
  buildLocalSuggestions,
  parseInnerTubeMusicSearch,
  parseInnerTubeSuggestions,
} from '@/services/innertube-parser';
import { isBotBlockedError } from '@/services/poTokenShared';
import { getServerPoTokenProvider } from '@/services/serverPoToken';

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

const serverPoProvider = getServerPoTokenProvider(getServerInnertube);

async function applyServerSessionPo(
  yt: Innertube,
  forceRefresh = false
): Promise<boolean> {
  const tokens = await serverPoProvider.getSessionTokens(forceRefresh);
  if (!tokens?.poToken) return false;
  if (tokens.visitorData && yt.session?.context?.client) {
    yt.session.context.client.visitorData = tokens.visitorData;
  }
  if (yt.session) {
    yt.session.po_token = tokens.poToken;
  }
  return true;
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

    const runQuery = async () => {
      if (mode === 'search') {
        const searchRes = await yt.music.search(query);
        return parseInnerTubeMusicSearch(query, searchRes);
      }
      const sections = await yt.music.getSearchSuggestions(query);
      return parseInnerTubeSuggestions(query, sections);
    };

    try {
      const parsed = await runQuery();
      if (parsed.querySuggestions.length === 0 && parsed.items.length === 0) {
        const applied = await applyServerSessionPo(yt, false);
        if (applied) {
          const retried = await runQuery();
          if (retried.querySuggestions.length > 0 || retried.items.length > 0) {
            return Response.json(retried);
          }
        }
      }
      return Response.json(parsed);
    } catch (err) {
      if (isBotBlockedError(err)) {
        const applied = await applyServerSessionPo(yt, true);
        if (applied) {
          const retried = await runQuery();
          return Response.json(retried);
        }
      }
      throw err;
    }
  } catch {
    return Response.json(buildLocalSuggestions(query));
  }
}
