import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, type AppStateStatus, Platform } from 'react-native';

const TOTAL_SEC_KEY = '@musicplayer/activity_total_sec';
const DAILY_MAP_KEY = '@musicplayer/activity_daily_map';
const SESSIONS_KEY = '@musicplayer/activity_sessions';
const MAX_SESSIONS = 50;
const FLUSH_INTERVAL_MS = 5000;

export interface ActivitySessionEntry {
  id: string;
  startedAt: string;
  endedAt: string;
  durationSec: number;
  dateKey: string;
  isActive?: boolean;
}

export interface DailyActivityEntry {
  dateKey: string;
  label: string;
  seconds: number;
}

export interface ActivitySnapshot {
  isLoaded: boolean;
  totalActiveSec: number;
  todayActiveSec: number;
  currentSessionSec: number;
  dailyEntries: DailyActivityEntry[];
  sessions: ActivitySessionEntry[];
}

type ActivityListener = (snapshot: ActivitySnapshot) => void;

let totalActiveSec = 0;
let dailyMap: Record<string, number> = {};
let storedSessions: ActivitySessionEntry[] = [];
let hasLoaded = false;

let isTrackingStarted = false;
let refCount = 0;
let isForeground = true;
let currentSessionId: string | null = null;
let currentSessionStartMs = 0;
let currentSessionAccumSec = 0;
let lastChunkStartMs = 0;

let tickTimer: ReturnType<typeof setInterval> | null = null;
let lastFlushMs = 0;
const listeners = new Set<ActivityListener>();

function canUseClientStorage(): boolean {
  if (Platform.OS !== 'web') return true;
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDayLabel(dateKey: string): string {
  const todayKey = getLocalDateKey(new Date());
  if (dateKey === todayKey) return 'Today';

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (dateKey === getLocalDateKey(yesterday)) return 'Yesterday';

  const parts = dateKey.split('-').map((p) => Number(p));
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    const parsed = new Date(parts[0], parts[1] - 1, parts[2]);
    return parsed.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  return dateKey;
}

export function formatActiveDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;

  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  if (mins > 0) {
    return `${mins}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${secs}s`;
}

export function formatSessionTimestamp(isoString: string): string {
  try {
    const dt = new Date(isoString);
    return dt.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return isoString;
  }
}

function getLiveUnsavedSec(): number {
  if (!isForeground || lastChunkStartMs <= 0) return 0;
  return Math.max(0, Math.floor((Date.now() - lastChunkStartMs) / 1000));
}

export function getActivitySnapshot(): ActivitySnapshot {
  const liveDelta = getLiveUnsavedSec();
  const todayKey = getLocalDateKey();

  const effectiveDaily: Record<string, number> = { ...dailyMap };
  if (liveDelta > 0) {
    effectiveDaily[todayKey] = (effectiveDaily[todayKey] ?? 0) + liveDelta;
  }

  const dailyEntries: DailyActivityEntry[] = Object.entries(effectiveDaily)
    .filter(([, sec]) => sec > 0)
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 14)
    .map(([dateKey, seconds]) => ({
      dateKey,
      label: formatDayLabel(dateKey),
      seconds,
    }));

  const currentTotalSec = currentSessionAccumSec + liveDelta;
  const sessions: ActivitySessionEntry[] = [];

  if (currentSessionId) {
    sessions.push({
      id: currentSessionId,
      startedAt: new Date(currentSessionStartMs).toISOString(),
      endedAt: new Date().toISOString(),
      durationSec: currentTotalSec,
      dateKey: getLocalDateKey(new Date(currentSessionStartMs)),
      isActive: isForeground,
    });
  }

  for (const s of storedSessions) {
    if (s.id !== currentSessionId) {
      sessions.push(s);
    }
  }

  return {
    isLoaded: hasLoaded,
    totalActiveSec: totalActiveSec + liveDelta,
    todayActiveSec: effectiveDaily[todayKey] ?? 0,
    currentSessionSec: currentTotalSec,
    dailyEntries,
    sessions: sessions.slice(0, MAX_SESSIONS),
  };
}

function notifyListeners(): void {
  const snapshot = getActivitySnapshot();
  for (const listener of listeners) {
    listener(snapshot);
  }
}

async function persistToStorage(): Promise<void> {
  if (!canUseClientStorage()) return;

  const sessionsToSave: ActivitySessionEntry[] = [];
  if (currentSessionId && currentSessionAccumSec > 0) {
    sessionsToSave.push({
      id: currentSessionId,
      startedAt: new Date(currentSessionStartMs).toISOString(),
      endedAt: new Date().toISOString(),
      durationSec: currentSessionAccumSec,
      dateKey: getLocalDateKey(new Date(currentSessionStartMs)),
    });
  }

  for (const item of storedSessions) {
    if (item.id !== currentSessionId && item.durationSec > 0) {
      sessionsToSave.push(item);
    }
  }

  const trimmedSessions = sessionsToSave.slice(0, MAX_SESSIONS);
  storedSessions = trimmedSessions;

  try {
    await AsyncStorage.multiSet([
      [TOTAL_SEC_KEY, String(totalActiveSec)],
      [DAILY_MAP_KEY, JSON.stringify(dailyMap)],
      [SESSIONS_KEY, JSON.stringify(trimmedSessions)],
    ]);
  } catch {
    // Ignore local storage quota/write errors
  }
}

function commitElapsedChunk(): number {
  if (!isForeground || lastChunkStartMs <= 0) return 0;
  const now = Date.now();
  const delta = Math.max(0, Math.floor((now - lastChunkStartMs) / 1000));
  if (delta <= 0) return 0;

  lastChunkStartMs += delta * 1000;
  totalActiveSec += delta;
  currentSessionAccumSec += delta;

  const todayKey = getLocalDateKey(new Date(now));
  dailyMap[todayKey] = (dailyMap[todayKey] ?? 0) + delta;
  return delta;
}

function beginForegroundSession(): void {
  const now = Date.now();
  isForeground = true;
  if (!currentSessionId) {
    currentSessionId = `sess-${now}-${Math.random().toString(36).slice(2, 7)}`;
    currentSessionStartMs = now;
    currentSessionAccumSec = 0;
  }
  lastChunkStartMs = now;
  lastFlushMs = now;
  notifyListeners();
}

function pauseToBackground(): void {
  if (!isForeground) return;
  commitElapsedChunk();
  isForeground = false;
  lastChunkStartMs = 0;
  void persistToStorage();
  notifyListeners();
}

async function hydrateFromStorage(): Promise<void> {
  if (hasLoaded) return;
  hasLoaded = true;
  if (!canUseClientStorage()) return;

  try {
    const entries = await AsyncStorage.multiGet([
      TOTAL_SEC_KEY,
      DAILY_MAP_KEY,
      SESSIONS_KEY,
    ]);
    const map = new Map(entries);

    const savedTotal = Number(map.get(TOTAL_SEC_KEY) ?? '0');
    if (Number.isFinite(savedTotal) && savedTotal >= 0) {
      totalActiveSec = Math.floor(savedTotal);
    }

    const rawDaily = map.get(DAILY_MAP_KEY);
    if (rawDaily) {
      const parsedDaily = JSON.parse(rawDaily) as Record<string, number>;
      if (parsedDaily && typeof parsedDaily === 'object') {
        dailyMap = parsedDaily;
      }
    }

    const rawSessions = map.get(SESSIONS_KEY);
    if (rawSessions) {
      const parsedSessions = JSON.parse(rawSessions) as ActivitySessionEntry[];
      if (Array.isArray(parsedSessions)) {
        storedSessions = parsedSessions;
      }
    }
  } catch {
    // Ignore storage read errors
  }

  notifyListeners();
}

function isInitiallyForeground(): boolean {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    return document.visibilityState === 'visible';
  }
  return AppState.currentState === 'active';
}

export function startActivityTracking(): () => void {
  refCount += 1;
  if (isTrackingStarted) {
    return () => {
      refCount = Math.max(0, refCount - 1);
    };
  }

  isTrackingStarted = true;
  void hydrateFromStorage();

  if (isInitiallyForeground()) {
    beginForegroundSession();
  } else {
    isForeground = false;
  }

  const appStateSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
    if (nextState === 'active') {
      if (!isForeground) {
        currentSessionId = null;
        beginForegroundSession();
      }
    } else {
      pauseToBackground();
    }
  });

  let webCleanup: (() => void) | null = null;
  if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof window !== 'undefined') {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (!isForeground) {
          currentSessionId = null;
          beginForegroundSession();
        }
      } else {
        pauseToBackground();
      }
    };
    const onPageHide = () => {
      pauseToBackground();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    webCleanup = () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
    };
  }

  tickTimer = setInterval(() => {
    if (!isForeground) return;
    const now = Date.now();
    if (now - lastFlushMs >= FLUSH_INTERVAL_MS) {
      const added = commitElapsedChunk();
      lastFlushMs = now;
      if (added > 0) {
        void persistToStorage();
      }
    }
    notifyListeners();
  }, 1000);

  return () => {
    refCount = Math.max(0, refCount - 1);
    if (refCount > 0) return;

    isTrackingStarted = false;
    pauseToBackground();
    appStateSub.remove();
    webCleanup?.();
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  };
}

export function subscribeActivity(listener: ActivityListener): () => void {
  listeners.add(listener);
  listener(getActivitySnapshot());
  return () => {
    listeners.delete(listener);
  };
}

export async function clearActivityHistory(): Promise<void> {
  totalActiveSec = 0;
  dailyMap = {};
  storedSessions = [];
  currentSessionAccumSec = 0;
  const now = Date.now();
  currentSessionStartMs = now;
  lastChunkStartMs = isForeground ? now : 0;
  lastFlushMs = now;

  if (canUseClientStorage()) {
    try {
      await AsyncStorage.multiRemove([
        TOTAL_SEC_KEY,
        DAILY_MAP_KEY,
        SESSIONS_KEY,
      ]);
    } catch {
      // Ignore storage clear errors
    }
  }

  notifyListeners();
}
