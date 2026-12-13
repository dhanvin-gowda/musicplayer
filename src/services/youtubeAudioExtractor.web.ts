import {
  STREAM_TTL_MS,
  type ExtractedAudioStream,
} from '@/services/youtubeAudioShared';

export type { ExtractedAudioStream } from '@/services/youtubeAudioShared';

const CACHE_LIMIT = 100;
const webStreamCache = new Map<string, ExtractedAudioStream>();
const forcedPoVideoIds = new Set<string>();
const warmedVideoIds = new Set<string>();
const inFlightWarms = new Map<string, Promise<void>>();

/**
 * Triggers server-side InnerTube player warm-up on Web app launch.
 */
export function warmAudioEngine(): void {
  if (typeof window !== 'undefined') {
    void fetch('/api/innertube-stream?warm=1').catch(() => {});
  }
}

export function invalidateYouTubeAudioStream(videoId: string): void {
  const cleanId = videoId.trim();
  webStreamCache.delete(cleanId);
  warmedVideoIds.delete(cleanId);
  forcedPoVideoIds.add(cleanId);
}

/**
 * Direct proxy URL handoff on Web: returns `/api/innertube-stream?videoId=...`
 * immediately without blocking on a separate `probe=1` round-trip so HTMLAudioElement
 * starts requesting and playing bytes right away.
 * If the proxy later returns 404/502, `playerStore.handleStatusUpdate` catches the
 * playback error and falls back to the YouTube embed player.
 */
export async function resolveYouTubeAudioStream(
  videoId: string,
  signal?: AbortSignal
): Promise<ExtractedAudioStream | null> {
  const cleanId = videoId.trim();
  if (!cleanId || signal?.aborted) return null;

  const forcePo = forcedPoVideoIds.delete(cleanId);
  if (!forcePo) {
    const cached = webStreamCache.get(cleanId);
    if (cached && cached.expiresAtMs > Date.now()) {
      return cached;
    }
  }

  const forceQuery = forcePo ? '&force=1' : '';
  const resolved: ExtractedAudioStream = {
    url: `/api/innertube-stream?videoId=${encodeURIComponent(cleanId)}${forceQuery}`,
    expiresAtMs: Date.now() + STREAM_TTL_MS,
  };

  if (webStreamCache.size >= CACHE_LIMIT) {
    const oldest = webStreamCache.keys().next().value;
    if (oldest) webStreamCache.delete(oldest);
  }
  webStreamCache.set(cleanId, resolved);

  return resolved;
}

/**
 * Non-blocking background warm-up for upcoming queue tracks so the server proxy
 * already has the extracted upstream audio URL cached before transition or Skip Next.
 */
export async function warmYouTubeAudioStream(
  videoId: string,
  signal?: AbortSignal
): Promise<void> {
  const cleanId = videoId.trim();
  if (!cleanId || signal?.aborted || warmedVideoIds.has(cleanId)) return;

  const existing = inFlightWarms.get(cleanId);
  if (existing) return existing;

  const warmPromise = fetch(
    `/api/innertube-stream?videoId=${encodeURIComponent(cleanId)}&probe=1`,
    { signal }
  )
    .then(async (res) => {
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        durationSec?: number;
        mimeType?: string;
      };
      if (data.ok && !forcedPoVideoIds.has(cleanId)) {
        if (warmedVideoIds.size >= CACHE_LIMIT) {
          const oldestWarmed = warmedVideoIds.values().next().value;
          if (oldestWarmed) warmedVideoIds.delete(oldestWarmed);
        }
        warmedVideoIds.add(cleanId);
        webStreamCache.set(cleanId, {
          url: `/api/innertube-stream?videoId=${encodeURIComponent(cleanId)}`,
          durationSec: data.durationSec,
          mimeType: data.mimeType,
          expiresAtMs: Date.now() + STREAM_TTL_MS,
        });
      }
    })
    .catch(() => {
      // Non-fatal background warm-up error
    })
    .finally(() => {
      inFlightWarms.delete(cleanId);
    });

  inFlightWarms.set(cleanId, warmPromise);
  return warmPromise;
}
