# MusicPlayer — Project Progress, Architecture & Workflow

This document tracks the implemented **Frontend** and **Backend** progress for the **MusicPlayer** Expo (iOS / Android / Web) application, along with its layered **System Workflow & Architecture**.

---

## 1. Frontend Progress

The visual layer is built in TypeScript (`.ts` / `.tsx`) on **Expo Router** (`src/app/`) with an **Apple Music (iOS 26 Liquid Glass, dark-first)** design system (`#000000` canvas, `#1C1C1E` elevated cards, `#FA243C` / `#FC3C44` Apple Music crimson-pink accent).

### Design System & Catalog Data
- **Theme Tokens** — [apple-music-theme.ts](file:///c:/Users/lenovo/MusicPlayer/src/constants/apple-music-theme.ts)
  - `AppleColors`: Dark OLED palette (`#000000` background, `#1C1C1E` surface, `#2C2C2E` secondary surface, `#FA243C` / `#FC3C44` accent, `rgba(255, 255, 255, 0.12)` hairline dividers).
  - `GlassTokens`: Specular highlights, rim borders, and dark/pill translucency tints.
  - Layout constants: `TAB_BAR_CONTENT_HEIGHT = 56`, `MINI_PLAYER_HEIGHT = 56`, `BOTTOM_OVERLAY_HEIGHT = 146`.
- **Catalog & Editorial Metadata** — [mock-spotify.ts](file:///c:/Users/lenovo/MusicPlayer/src/data/mock-spotify.ts)
  - `MOCK_TRACKS`, `MOCK_COLLECTIONS`, `TOP_PICKS_IDS`, `NEW_FEATURED_IDS`, `HOME_SECTIONS`, `LIBRARY_ORDER`, `BROWSE_CATEGORIES`, and `getTrackById`.

### Apple Music UI Components (`src/components/apple-music/`)
- **Liquid Glass Wrapper** — [liquid-glass-surface.tsx](file:///c:/Users/lenovo/MusicPlayer/src/components/apple-music/liquid-glass-surface.tsx)
  - `LiquidGlassGroup` (`GlassContainer` on iOS 26+ via `expo-glass-effect`) and `LiquidGlassSurface` (`GlassView` on iOS 26+ with specular gradient + `backdropFilter` blur fallback on Android/Web).
- **Floating Tab Bar** — [apple-tab-bar.tsx](file:///c:/Users/lenovo/MusicPlayer/src/components/apple-music/apple-tab-bar.tsx)
  - `AppleTabBar` integrated with `expo-router/js-tabs` (`BottomTabBarProps`), hosting the floating Mini-Player above a 4-tab Liquid Glass capsule (**Home**, **New**, **Library**, **Search**).
- **Floating Mini-Player** — [mini-player.tsx](file:///c:/Users/lenovo/MusicPlayer/src/components/apple-music/mini-player.tsx)
  - `MiniPlayer` displaying `40x40` rounded artwork, track title/artist (or buffering indicator), Play/Pause and Skip Forward buttons, and a bottom hairline progress bar.
- **Full-Screen Now Playing Sheet** — [now-playing-modal.tsx](file:///c:/Users/lenovo/MusicPlayer/src/components/apple-music/now-playing-modal.tsx)
  - `NowPlayingModal` with dynamic artwork-tinted gradient backdrop and 3 interactive views:
    - **Music Mode**: Scaling square artwork (`0.88x` paused / `1.0x` playing), Star Favorite & Options glass buttons, interactive progress scrubber with elapsed/`-remaining` timestamps and stream quality pill (`YOUTUBE AUDIO` / `JAMENDO STREAM` / `LOSSLESS`), large transport controls, and interactive volume slider.
    - **Lyrics Mode**: Editorial large-type lyric preview & album metadata view.
    - **Playing Next (Queue) Mode**: Active queue list via `TrackRow` with **Shuffle** and **Repeat (`off` / `all` / `one`)** controls.
- **Artwork & Track Rows** — [artwork.tsx](file:///c:/Users/lenovo/MusicPlayer/src/components/apple-music/artwork.tsx) & [track-row.tsx](file:///c:/Users/lenovo/MusicPlayer/src/components/apple-music/track-row.tsx)
  - `Artwork`: Renders gradient/icon editorial covers and remote artwork via `expo-image`.
  - `TrackRow`: Supports `trackNumber`, `48x48` artwork, active `#FA243C` state, explicit `[E]` badge, inset hairline divider, and action trigger.
- **UI Hook Adapter** — [useAudioPlayer.ts](file:///c:/Users/lenovo/MusicPlayer/src/hooks/useAudioPlayer.ts)
  - Decouples React components from Zustand (`usePlayerStore`) and exposes derived `progressRatio`, `elapsedSec`, `totalSec`, `isTrackLiked`, and playback controls.

### Screens & Navigation (`src/app/`)
- **Root Layout** — [_layout.tsx](file:///c:/Users/lenovo/MusicPlayer/src/app/_layout.tsx): Wraps navigation in `GestureHandlerRootView`, `SafeAreaProvider`, `AppleMusicDarkTheme`, mounts `<YouTubePlayerBridge />` and `<NowPlayingModal />`, and initializes `usePlayerStore`.
- **Tabs Layout** — [(tabs)/_layout.tsx](file:///c:/Users/lenovo/MusicPlayer/src/app/(tabs)/_layout.tsx): Configures `AppleTabBar` with `index`, `new`, `library`, `search`, and hidden `playlist/[id]`.
- **Home** — [index.tsx](file:///c:/Users/lenovo/MusicPlayer/src/app/(tabs)/index.tsx): Large `"Home"` header, avatar shortcut, tall **Top Picks for You** editorial cards with quick-play, and horizontal shelves (**Recently Played**, **Made for You**, **Stations & Moods**).
- **New** — [new.tsx](file:///c:/Users/lenovo/MusicPlayer/src/app/(tabs)/new.tsx): Featured editorial banners, horizontal **Top Songs** ranked chart columns, and **Browse by Mood** grid.
- **Library** — [library.tsx](file:///c:/Users/lenovo/MusicPlayer/src/app/(tabs)/library.tsx): Apple Music red-icon category list (`Playlists`, `Artists`, `Albums`, `Songs`, `Downloaded`) with drill-down navigation, A–Z sort toggle, and 2-column **Recently Added** grid.
- **Search** — [search.tsx](file:///c:/Users/lenovo/MusicPlayer/src/app/(tabs)/search.tsx): Rounded search bar, 2-column **Browse Categories** grid, recent searches, autocomplete suggestions, and segmented provider switcher (**Apple / InnerTube** and **Playable (Jamendo)**).
- **Album / Playlist Detail** — [playlist/[id].tsx](file:///c:/Users/lenovo/MusicPlayer/src/app/(tabs)/playlist/[id].tsx): Centered hero artwork over ambient backdrop gradient, side-by-side **Play** & **Shuffle** pills, and track list.

---

## 2. Backend Progress

The playback and discovery layer separates state management, stream resolution, audio engine abstraction, search parsing, and server API endpoints.

### Centralized State Store (`src/store/`)
- **Player Store** — [playerStore.ts](file:///c:/Users/lenovo/MusicPlayer/src/store/playerStore.ts)
  - Zustand store (`usePlayerStore`) managing `currentTrack`, `currentSourceTitle`, `queue`, `playbackStatus` (`idle | resolving | buffering | playing | paused | error`), `currentTime`, `duration`, `volume`, `shuffle`, `repeatMode`, `likedTrackIds`, and `isNowPlayingOpen`.
  - Uses `AbortController` + monotonic `activeRequestSeq` to cancel stale resolutions when users rapidly skip tracks.
  - Pre-resolves adjacent tracks (`preResolveNextForLockScreen`) for native lock-screen playlist transitions (`audioService.appendNextTrack`).
  - Handles automatic fallback when YouTube embeds fail (`EMBED_DISABLED:` -> `resolveEmbeddableVideoFallback`).

### Audio Engine & Bridge (`src/services/`)
- **Audio Service** — [audioService.ts](file:///c:/Users/lenovo/MusicPlayer/src/services/audioService.ts)
  - Unified dual-backend playback controller (`'expo-audio' | 'youtube'`):
    - **Native Audio Engine (`expo-audio`)**: Uses `createAudioPlaylist`, `setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' })`, Android notification permission setup, and lock-screen metadata (`AudioMetadata`). Also configured in [app.json](file:///c:/Users/lenovo/MusicPlayer/app.json) with `expo-audio` `enableBackgroundPlayback: true`.
    - **Web Media Session**: Registers `navigator.mediaSession` `nexttrack` / `previoustrack` handlers on web.
- **YouTube Bridge & Hidden Player**
  - [youtubeBridge.ts](file:///c:/Users/lenovo/MusicPlayer/src/services/youtubeBridge.ts): Decoupled command/status bridge (`loadVideo`, `play`, `pause`, `seekTo`, `setVolume`, `emitStatus`) between `audioService` and the mounted player component.
  - [youtube-player-bridge.tsx](file:///c:/Users/lenovo/MusicPlayer/src/components/spotify/youtube-player-bridge.tsx) & [youtube-player-bridge.web.tsx](file:///c:/Users/lenovo/MusicPlayer/src/components/spotify/youtube-player-bridge.web.tsx): Platform-specific hidden YouTube embed fallback (`react-native-webview` on native, YouTube IFrame API on web) for tracks where direct audio extraction is unavailable.

### Stream Resolution & Audio Extraction (`src/services/`)
- **Stream Resolver** — [streamService.ts](file:///c:/Users/lenovo/MusicPlayer/src/services/streamService.ts)
  - Resolves tracks via `resolveStreamUrl(track, signal)` with an 80-entry LRU cache (`streamCache`):
    1. Direct `track.audioUrl` if already present (e.g., Jamendo search results).
    2. Explicit `track.youtubeVideoId` via `resolveFromYoutubeVideoId`.
    3. InnerTube query lookup (`searchSuggestions(query, signal, 'search')`) to find matching `youtubeVideoId` and extract a direct stream URL.
    4. Strict **Jamendo API** fallback (`queryJamendoTracks` + `pickBestMatch` token/artist verification) so mismatched tracks are never played.
  - Also provides `searchPlayableJamendoTracks` for direct full-song Creative Commons browsing and `resolveEmbeddableVideoFallback` on embed errors.
- **InnerTube Audio Extractor**
  - [youtubeAudioExtractor.ts](file:///c:/Users/lenovo/MusicPlayer/src/services/youtubeAudioExtractor.ts) & [youtubeAudioExtractor.web.ts](file:///c:/Users/lenovo/MusicPlayer/src/services/youtubeAudioExtractor.web.ts)
  - [youtubeAudioShared.ts](file:///c:/Users/lenovo/MusicPlayer/src/services/youtubeAudioShared.ts): Tries multiple InnerTube clients (`IOS`, `ANDROID_VR`, `ANDROID`, `TV`) with matching client `User-Agent` headers, prioritizing `audio/mp4` (AAC/M4A) formats for Android ExoPlayer & iOS AVPlayer compatibility, with a 45-minute TTL cache (`STREAM_TTL_MS`).

### Search & Expo Server API Routes (`src/app/api/`, `src/services/`, `src/polyfills/`)
- **Search Service & Parser**
  - [search-service.ts](file:///c:/Users/lenovo/MusicPlayer/src/services/search-service.ts) & [search-service.web.ts](file:///c:/Users/lenovo/MusicPlayer/src/services/search-service.web.ts)
  - [innertube-parser.ts](file:///c:/Users/lenovo/MusicPlayer/src/services/innertube-parser.ts): Normalizes InnerTube Music search results and autocomplete suggestions (`parseInnerTubeMusicSearch`, `parseInnerTubeSuggestions`) with local fallback (`buildLocalSuggestions`).
- **Expo Server API Routes** (configured with `web.output: "server"` in `app.json`)
  - [innertube+api.ts](file:///c:/Users/lenovo/MusicPlayer/src/app/api/innertube+api.ts): `GET /api/innertube?q=...&mode=suggest|search` server-side InnerTube Music proxy for web clients.
  - [innertube-stream+api.ts](file:///c:/Users/lenovo/MusicPlayer/src/app/api/innertube-stream+api.ts): `GET /api/innertube-stream?videoId=...` server-side audio stream extractor and proxy cache (`80` entries).
- **Runtime Polyfills**
  - [innertube-polyfills.ts](file:///c:/Users/lenovo/MusicPlayer/src/polyfills/innertube-polyfills.ts) & [innertube-polyfills.web.ts](file:///c:/Users/lenovo/MusicPlayer/src/polyfills/innertube-polyfills.web.ts): Native `react-native-get-random-values` and `event-target-polyfill` shims for `youtubei.js`.

---

## 3. System Workflow & Architecture

### Layered Architecture Diagram

```mermaid
flowchart TB
    subgraph UI["Frontend UI Layer (Apple Music Liquid Glass)"]
        Screens["Home / New / Library / Search / Playlist Detail"]
        Chrome["AppleTabBar + MiniPlayer + NowPlayingModal"]
    end

    subgraph Hook["Hook Adapter"]
        UsePlayer["useAudioPlayer.ts"]
    end

    subgraph Store["Central State Layer"]
        Zustand["playerStore.ts (Zustand)"]
    end

    subgraph Services["Service & Resolution Layer"]
        SearchSvc["search-service (.ts / .web.ts)"]
        StreamSvc["streamService.ts (Cache + Jamendo + InnerTube)"]
        YTExtract["youtubeAudioExtractor + youtubeAudioShared"]
        AudioSvc["audioService.ts"]
    end

    subgraph Engines["Playback Engines & APIs"]
        ExpoAudio["expo-audio (AudioPlaylist + Lock Screen)"]
        YTBridge["youtubeBridge.ts -> YouTubePlayerBridge (WebView / IFrame)"]
        ServerAPI["Expo API Routes (/api/innertube, /api/innertube-stream)"]
        External["YouTube InnerTube & Jamendo REST APIs"]
    end

    Screens --> UsePlayer
    Chrome --> UsePlayer
    Screens --> SearchSvc
    UsePlayer <--> Zustand
    Zustand --> StreamSvc
    Zustand <--> AudioSvc
    StreamSvc --> YTExtract
    StreamSvc --> SearchSvc
    StreamSvc --> External
    YTExtract --> External
    SearchSvc --> ServerAPI
    ServerAPI --> External
    AudioSvc --> ExpoAudio
    AudioSvc <--> YTBridge
```

### End-to-End Workflows

1. **Search Workflow**
   - User types in [search.tsx](file:///c:/Users/lenovo/MusicPlayer/src/app/(tabs)/search.tsx):
     - **Apple / InnerTube mode**: Debounced `350ms` autocomplete (`mode='suggest'`) or immediate submit (`mode='search'`) calls `searchSuggestions(...)`. On native it queries `youtubei.js` directly; on web it calls `GET /api/innertube` ([innertube+api.ts](file:///c:/Users/lenovo/MusicPlayer/src/app/api/innertube+api.ts)), falling back to local catalog matches if offline.
     - **Playable (Jamendo) mode**: Calls `searchPlayableJamendoTracks(...)` against the Jamendo REST API (`JAMENDO_CLIENT_ID`) and returns tracks with direct `audioUrl` values.

2. **Track Selection & Stream Resolution Workflow**
   - Tapping any track calls `useAudioPlayer().selectTrack(track, sourceTitle, nextQueue)` -> `playerStore.selectTrack(...)`.
   - `playerStore` aborts any in-flight request (`AbortController`), increments `activeRequestSeq`, updates `currentTrack` and `queue`, sets `playbackStatus: 'resolving'`, and pauses active audio.
   - `streamService.resolveStreamUrl(track, signal)` resolves the playable media in priority order:
     1. Direct `track.audioUrl` -> `kind: 'audio'`
     2. In-memory LRU cache (`streamCache`)
     3. Direct audio extraction from `youtubeVideoId` via `youtubeAudioExtractor` (`IOS` / `ANDROID_VR` / `ANDROID` / `TV` InnerTube clients preferring `audio/mp4`) -> `kind: 'audio'` (or `kind: 'youtube'` embed fallback if no direct URL)
     4. InnerTube query lookup -> audio extraction -> `kind: 'audio'` / `'youtube'`
     5. Strict Jamendo lookup (`pickBestMatch` token & artist verification) -> `kind: 'audio'`

3. **Playback, Progress & Background Lifecycle**
   - If resolved `kind === 'audio'`: `audioService.loadAndPlay(...)` plays through `expo-audio` (`createAudioPlaylist`), configures background playback & notification permissions, updates lock-screen metadata, and lets `playerStore` pre-resolve the next track into the native playlist slot (`appendNextTrack`).
   - If resolved `kind === 'youtube'`: `audioService` routes commands (`play`, `pause`, `seek`, `setVolume`) through `youtubeBridge` to the hidden `YouTubePlayerBridge`. If embedding fails (`EMBED_DISABLED`), `playerStore` automatically triggers `resolveEmbeddableVideoFallback`.
   - Continuous status events (`isPlaying`, `isBuffering`, `currentTime`, `duration`, `didJustFinish`, `error`) flow from `audioService` -> `playerStore` -> `useAudioPlayer` -> `MiniPlayer` and `NowPlayingModal`.

---

## 4. Verification Status

Latest verified checks on the current codebase:
- `npx tsc --noEmit`: Passed with 0 errors.
- `npx expo export --platform web`: Passed (12 web bundles + `/api/innertube` and `/api/innertube-stream` API routes).
- `npx expo export --platform android`: Passed (2,576 modules bundled).
