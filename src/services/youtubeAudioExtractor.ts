import type Innertube from 'youtubei.js';

import {
  extractAudioStreamFromInnertube,
  type ExtractedAudioStream,
} from '@/services/youtubeAudioShared';

export type { ExtractedAudioStream } from '@/services/youtubeAudioShared';

const CACHE_LIMIT = 60;
const extractedCache = new Map<string, ExtractedAudioStream>();

let innertubePromise: Promise<Innertube> | null = null;

async function getExtractorInnertube(): Promise<Innertube> {
  if (!innertubePromise) {
    innertubePromise = import('youtubei.js')
      .then((mod) => {
        mod.Log.setLevel(mod.Log.Level.ERROR);
        return mod.default.create({
          lang: 'en',
          location: 'US',
          retrieve_player: false,
          retrieve_innertube_config: false,
          generate_session_locally: true,
          enable_session_cache: false,
        });
      })
      .catch((err) => {
        innertubePromise = null;
        throw err;
      });
  }
  return innertubePromise;
}

export function invalidateYouTubeAudioStream(videoId: string): void {
  extractedCache.delete(videoId);
}

/**
 * Resolves a direct audio stream URL on native devices so YouTube tracks play
 * through expo-audio alongside Jamendo tracks.
 */
export async function resolveYouTubeAudioStream(
  videoId: string,
  signal?: AbortSignal
): Promise<ExtractedAudioStream | null> {
  const cleanId = videoId.trim();
  if (!cleanId) return null;

  const cached = extractedCache.get(cleanId);
  if (cached && cached.expiresAtMs > Date.now()) {
    return cached;
  }

  try {
    const yt = await getExtractorInnertube();
    if (signal?.aborted) return null;

    const resolved = await extractAudioStreamFromInnertube(yt, cleanId, signal);
    if (!resolved || signal?.aborted) return null;

    if (extractedCache.size >= CACHE_LIMIT) {
      const oldest = extractedCache.keys().next().value;
      if (oldest) extractedCache.delete(oldest);
    }
    extractedCache.set(cleanId, resolved);

    return resolved;
  } catch {
    return null;
  }
}
