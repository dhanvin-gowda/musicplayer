import {
  STREAM_TTL_MS,
  type ExtractedAudioStream,
} from '@/services/youtubeAudioShared';

export type { ExtractedAudioStream } from '@/services/youtubeAudioShared';

const CACHE_LIMIT = 60;
const webStreamCache = new Map<string, ExtractedAudioStream>();
const forcedPoVideoIds = new Set<string>();

export function invalidateYouTubeAudioStream(videoId: string): void {
  const cleanId = videoId.trim();
  webStreamCache.delete(cleanId);
  forcedPoVideoIds.add(cleanId);
}

/**
 * Probes the local Expo server route for a valid YouTube audio stream and returns
 * a range-proxied URL playable by HTMLAudioElement & MediaSession on Web.
 */
export async function resolveYouTubeAudioStream(
  videoId: string,
  signal?: AbortSignal
): Promise<ExtractedAudioStream | null> {
  const cleanId = videoId.trim();
  if (!cleanId) return null;

  const cached = webStreamCache.get(cleanId);
  if (cached && cached.expiresAtMs > Date.now()) {
    return cached;
  }

  const forcePo = forcedPoVideoIds.delete(cleanId);

  try {
    const forceQuery = forcePo ? '&force=1' : '';
    const probeUrl = `/api/innertube-stream?videoId=${encodeURIComponent(cleanId)}&probe=1${forceQuery}`;
    const res = await fetch(probeUrl, { signal });
    if (!res.ok || signal?.aborted) {
      return null;
    }

    const data = (await res.json()) as {
      ok?: boolean;
      durationSec?: number;
      mimeType?: string;
    };
    if (!data.ok) return null;

    const resolved: ExtractedAudioStream = {
      url: `/api/innertube-stream?videoId=${encodeURIComponent(cleanId)}`,
      durationSec: data.durationSec,
      mimeType: data.mimeType,
      expiresAtMs: Date.now() + STREAM_TTL_MS,
    };

    if (webStreamCache.size >= CACHE_LIMIT) {
      const oldest = webStreamCache.keys().next().value;
      if (oldest) webStreamCache.delete(oldest);
    }
    webStreamCache.set(cleanId, resolved);

    return resolved;
  } catch {
    return null;
  }
}
