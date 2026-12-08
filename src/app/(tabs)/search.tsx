import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Artwork } from '@/components/apple-music/artwork';
import {
  AppleColors,
  BOTTOM_OVERLAY_HEIGHT,
} from '@/constants/apple-music-theme';
import {
  BROWSE_CATEGORIES,
  MOCK_COLLECTIONS,
  MOCK_TRACKS,
} from '@/data/mock-spotify';
import { useAudioPlayer } from '@/hooks/useAudioPlayer';
import {
  searchSuggestions,
  type SearchMode,
  type SearchSuggestionItem,
  type SearchSuggestionResponse,
} from '@/services/search-service';
import { searchPlayableJamendoRanked } from '@/services/streamService';

const INITIAL_RECENTS: SearchSuggestionItem[] = [
  {
    id: 'recent-t1',
    kind: 'song',
    title: MOCK_TRACKS[0].title,
    subtitle: `Song • ${MOCK_TRACKS[0].artist}`,
    cover: MOCK_TRACKS[0].cover,
    explicit: MOCK_TRACKS[0].explicit,
    track: MOCK_TRACKS[0],
  },
  {
    id: 'recent-artist-luna',
    kind: 'artist',
    title: MOCK_COLLECTIONS['artist-luna'].title,
    subtitle: 'Artist',
    cover: MOCK_COLLECTIONS['artist-luna'].cover,
    collectionId: 'artist-luna',
  },
];

export default function AppleMusicSearchScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const {
    currentTrack,
    isPlaying,
    isTrackLiked,
    toggleSaveTrack,
    selectTrack,
  } = useAudioPlayer();

  const [isSearchActive, setIsSearchActive] = useState(false);
  const [query, setQuery] = useState('');
  const [searchMode, setSearchMode] = useState<SearchMode>('suggest');
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<SearchSuggestionResponse>({
    querySuggestions: [],
    items: [],
    similarItems: [],
    source: 'local',
  });
  const [recentSearches, setRecentSearches] =
    useState<SearchSuggestionItem[]>(INITIAL_RECENTS);

  const trimmed = query.trim();

  useEffect(() => {
    if (!trimmed) {
      setResults({
        querySuggestions: [],
        items: [],
        similarItems: [],
        source: 'local',
      });
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);

    // Auto-search full ranked + similar results once user types >= 2 characters
    const effectiveMode: SearchMode =
      searchMode === 'search' || trimmed.length >= 2 ? 'search' : 'suggest';
    const delay = searchMode === 'search' ? 0 : 380;

    const timer = setTimeout(async () => {
      const response = await searchSuggestions(
        trimmed,
        controller.signal,
        effectiveMode
      );

      if (controller.signal.aborted) return;

      // Seamless Jamendo fallback if InnerTube returns no live results
      if (response.source === 'local' && response.items.length === 0) {
        try {
          const { directTracks, similarTracks } =
            await searchPlayableJamendoRanked(trimmed, controller.signal);
          if (!controller.signal.aborted && directTracks.length > 0) {
            const directItems: SearchSuggestionItem[] = directTracks.map(
              (track) => ({
                id: track.id,
                kind: 'song',
                title: track.title,
                subtitle: `Song • ${track.artist}`,
                cover: track.cover,
                track,
              })
            );
            const similarItems: SearchSuggestionItem[] = similarTracks.map(
              (track) => ({
                id: `sim-${track.id}`,
                kind: 'song',
                title: track.title,
                subtitle: `Similar • ${track.artist}`,
                cover: track.cover,
                track,
              })
            );
            setResults({
              querySuggestions: [],
              topResult: directItems[0],
              items: directItems,
              similarItems,
              source: 'innertube',
            });
            setIsLoading(false);
            return;
          }
        } catch {
          // Keep local response
        }
      }

      if (!controller.signal.aborted) {
        setResults(response);
        setIsLoading(false);
      }
    }, delay);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, searchMode]);

  const topResult = results.topResult ?? results.items[0];

  const directMatches = useMemo(() => {
    if (!topResult) return results.items;
    return results.items.filter((item) => item.id !== topResult.id);
  }, [results.items, topResult]);

  const similarMatches = results.similarItems ?? [];

  const handleQueryChange = (text: string) => {
    setSearchMode('suggest');
    setQuery(text);
  };

  const triggerFullSearch = (text?: string) => {
    if (typeof text === 'string') {
      setQuery(text);
    }
    setSearchMode('search');
    Keyboard.dismiss();
  };

  const enterSearchMode = (initialText?: string) => {
    setIsSearchActive(true);
    if (typeof initialText === 'string') {
      setSearchMode('search');
      setQuery(initialText);
    } else {
      setSearchMode('suggest');
    }
    setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
  };

  const exitSearchMode = () => {
    Keyboard.dismiss();
    setQuery('');
    setSearchMode('suggest');
    setIsSearchActive(false);
  };

  const addToRecent = (item: SearchSuggestionItem) => {
    setRecentSearches((prev) => {
      const filtered = prev.filter(
        (existing) =>
          existing.id !== item.id &&
          existing.title.toLowerCase() !== item.title.toLowerCase()
      );
      return [item, ...filtered].slice(0, 12);
    });
  };

  const removeRecent = (id: string) => {
    setRecentSearches((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSelectItem = (item: SearchSuggestionItem) => {
    addToRecent(item);
    if (item.track) {
      const combinedQueue = [...results.items, ...similarMatches]
        .map((entry) => entry.track)
        .filter((track): track is NonNullable<typeof track> => Boolean(track));

      selectTrack(
        item.track,
        topResult ? `Similar to ${topResult.title}` : 'Search',
        combinedQueue.length > 0 ? combinedQueue : [item.track]
      );
      return;
    }
    if (item.collectionId) {
      router.push({
        pathname: '/playlist/[id]',
        params: { id: item.collectionId },
      });
      return;
    }
    if (item.kind === 'artist') {
      triggerFullSearch(item.title);
      return;
    }
    if (item.kind === 'album') {
      const artistPart = item.subtitle.replace(/^Album\s*•\s*/i, '');
      triggerFullSearch(`${item.title} ${artistPart}`.trim());
    }
  };

  const renderSuggestionRow = (
    item: SearchSuggestionItem,
    options?: { isRecent?: boolean }
  ) => {
    const isArtist = item.kind === 'artist';
    const isActiveTrack = Boolean(item.track && currentTrack.id === item.track.id);

    return (
      <Pressable
        key={`${options?.isRecent ? 'recent-' : ''}${item.id}`}
        onPress={() => handleSelectItem(item)}
        style={({ pressed }) => [
          styles.suggestionRow,
          pressed && styles.rowPressed,
        ]}>
        <Artwork
          cover={item.cover}
          size={48}
          rounded={isArtist}
          borderRadius={isArtist ? 24 : 6}
        />

        <View style={styles.suggestionMeta}>
          <View style={styles.suggestionTitleRow}>
            <Text
              numberOfLines={1}
              style={[
                styles.suggestionTitle,
                isActiveTrack && styles.suggestionTitleActive,
              ]}>
              {item.title}
            </Text>
            {item.explicit ? (
              <View style={styles.explicitBadge}>
                <Text style={styles.explicitText}>E</Text>
              </View>
            ) : null}
          </View>
          <Text numberOfLines={1} style={styles.suggestionSub}>
            {item.subtitle}
          </Text>
        </View>

        {options?.isRecent ? (
          <Pressable
            hitSlop={10}
            onPress={(e) => {
              e.stopPropagation();
              removeRecent(item.id);
            }}
            style={styles.trailingBtn}>
            <Ionicons name="close" size={18} color={AppleColors.textSecondary} />
          </Pressable>
        ) : item.track ? (
          <View style={styles.trailingGroup}>
            <Pressable
              hitSlop={10}
              onPress={(e) => {
                e.stopPropagation();
                if (item.track) void toggleSaveTrack(item.track);
              }}
              style={styles.trailingBtn}>
              <Ionicons
                name={isTrackLiked(item.track.id) ? 'star' : 'star-outline'}
                size={18}
                color={
                  isTrackLiked(item.track.id)
                    ? AppleColors.accentBright
                    : AppleColors.textSecondary
                }
              />
            </Pressable>
            {isActiveTrack ? (
              <Ionicons
                name={isPlaying ? 'stats-chart' : 'volume-high'}
                size={17}
                color={AppleColors.accentBright}
              />
            ) : (
              <Ionicons
                name="ellipsis-horizontal"
                size={18}
                color={AppleColors.textSecondary}
              />
            )}
          </View>
        ) : (
          <Ionicons
            name="ellipsis-horizontal"
            size={18}
            color={AppleColors.textSecondary}
          />
        )}
      </Pressable>
    );
  };

  if (isSearchActive) {
    return (
      <View style={styles.root}>
        <View
          style={[
            styles.activeHeader,
            { paddingTop: Math.max(insets.top, 14) + 6 },
          ]}>
          <View style={styles.searchBarRow}>
            <View style={styles.searchInputPill}>
              <Ionicons name="search" size={18} color={AppleColors.textSecondary} />
              <TextInput
                ref={inputRef}
                value={query}
                onChangeText={handleQueryChange}
                onSubmitEditing={() => triggerFullSearch()}
                placeholder="Artists, Songs, Lyrics, and More"
                placeholderTextColor={AppleColors.textMuted}
                selectionColor={AppleColors.accentBright}
                autoCorrect={false}
                returnKeyType="search"
                style={styles.searchInput}
              />
              {isLoading ? (
                <ActivityIndicator size="small" color={AppleColors.accentBright} />
              ) : query.length > 0 ? (
                <Pressable hitSlop={8} onPress={() => handleQueryChange('')}>
                  <Ionicons name="close-circle" size={18} color={AppleColors.textSecondary} />
                </Pressable>
              ) : null}
            </View>

            <Pressable hitSlop={10} onPress={exitSearchMode} style={styles.cancelBtn}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingBottom: BOTTOM_OVERLAY_HEIGHT + insets.bottom + 20,
          }}>
          {trimmed.length === 0 ? (
            <View style={styles.recentWrap}>
              <View style={styles.recentHeaderRow}>
                <Text style={styles.sectionHeading}>Recently Searched</Text>
                {recentSearches.length > 0 ? (
                  <Pressable onPress={() => setRecentSearches([])}>
                    <Text style={styles.clearText}>Clear</Text>
                  </Pressable>
                ) : null}
              </View>

              {recentSearches.length > 0 ? (
                recentSearches.map((item) => renderSuggestionRow(item, { isRecent: true }))
              ) : (
                <View style={styles.emptyState}>
                  <Ionicons name="search" size={36} color={AppleColors.textMuted} />
                  <Text style={styles.emptyTitle}>Search Apple Music</Text>
                  <Text style={styles.emptySubtitle}>
                    Find your favorite artists, songs, and playlists.
                  </Text>
                </View>
              )}
            </View>
          ) : (
            <View style={styles.resultsWrap}>
              {/* Compact Query Autocomplete Chips */}
              {results.querySuggestions.length > 0 ? (
                <ScrollView
                  horizontal
                  keyboardShouldPersistTaps="handled"
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.queryChipsRow}>
                  {results.querySuggestions.map((suggestion) => (
                    <Pressable
                      key={suggestion}
                      onPress={() => triggerFullSearch(suggestion)}
                      style={({ pressed }) => [
                        styles.queryChip,
                        pressed && styles.rowPressed,
                      ]}>
                      <Ionicons
                        name="search"
                        size={13}
                        color={AppleColors.accentBright}
                      />
                      <Text numberOfLines={1} style={styles.queryChipText}>
                        {suggestion}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              ) : null}

              {/* #1 Top Result Card */}
              {topResult ? (
                <View style={styles.sectionContainer}>
                  <Text style={styles.resultSectionTitle}>Top Result</Text>
                  <Pressable
                    onPress={() => handleSelectItem(topResult)}
                    style={({ pressed }) => [
                      styles.topResultCard,
                      pressed && styles.cardPressed,
                    ]}>
                    <Artwork
                      cover={topResult.cover}
                      size={68}
                      rounded={topResult.kind === 'artist'}
                      borderRadius={topResult.kind === 'artist' ? 34 : 10}
                    />
                    <View style={styles.topResultMeta}>
                      <Text style={styles.topResultEyebrow}>
                        {topResult.kind.toUpperCase()}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.topResultTitle,
                          topResult.track &&
                          currentTrack.id === topResult.track.id &&
                          styles.suggestionTitleActive,
                        ]}>
                        {topResult.title}
                      </Text>
                      <Text numberOfLines={1} style={styles.topResultSub}>
                        {topResult.subtitle}
                      </Text>
                    </View>
                    {topResult.track ? (
                        <View style={styles.topResultActions}>
                          <Pressable
                            hitSlop={8}
                            onPress={(e) => {
                              e.stopPropagation();
                              if (topResult.track) {
                                void toggleSaveTrack(topResult.track);
                              }
                            }}
                            style={styles.topResultStarBtn}>
                            <Ionicons
                              name={
                                isTrackLiked(topResult.track.id)
                                  ? 'star'
                                  : 'star-outline'
                              }
                              size={19}
                              color={
                                isTrackLiked(topResult.track.id)
                                  ? AppleColors.accentBright
                                  : AppleColors.textSecondary
                              }
                            />
                          </Pressable>
                          <View style={styles.topResultPlayBtn}>
                            <Ionicons
                              name={
                                currentTrack.id === topResult.track.id && isPlaying
                                  ? 'pause'
                                  : 'play'
                              }
                              size={18}
                              color="#FFFFFF"
                              style={
                                !(currentTrack.id === topResult.track.id && isPlaying)
                                  ? { marginLeft: 2 }
                                  : undefined
                              }
                            />
                          </View>
                        </View>
                        ) : (
                        <Ionicons
                          name="chevron-forward"
                          size={20}
                          color={AppleColors.textSecondary}
                        />
                    )}
                      </Pressable>
                </View>
              ) : null}

              {/* Top Matches (Closest Query Similarity) */}
              {directMatches.length > 0 ? (
                <View style={styles.sectionContainer}>
                  <Text style={styles.resultSectionTitle}>Top Matches</Text>
                  <View style={styles.entityList}>
                    {directMatches.map((item) => renderSuggestionRow(item))}
                  </View>
                </View>
              ) : null}

              {/* Similar Music Cascade */}
              {similarMatches.length > 0 ? (
                <View style={styles.sectionContainer}>
                  <View style={styles.similarHeaderRow}>
                    <Text
                      numberOfLines={1}
                      style={styles.resultSectionTitle}>
                      {topResult
                        ? `Similar to ${topResult.title}`
                        : 'Similar Music'}
                    </Text>
                    <Ionicons
                      name="sparkles"
                      size={15}
                      color={AppleColors.accentBright}
                    />
                  </View>
                  <View style={styles.entityList}>
                    {similarMatches.map((item) => renderSuggestionRow(item))}
                  </View>
                </View>
              ) : null}

              {!topResult && directMatches.length === 0 && !isLoading ? (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyTitle}>No Results</Text>
                  <Text style={styles.emptySubtitle}>
                    Try searching for another artist, song title, or album.
                  </Text>
                </View>
              ) : null}
            </View>
          )}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, 14) + 8,
          paddingBottom: BOTTOM_OVERLAY_HEIGHT + insets.bottom + 20,
        }}>
        <View style={styles.headerBlock}>
          <Text style={styles.largeTitle}>Search</Text>

          <Pressable
            onPress={() => enterSearchMode()}
            style={({ pressed }) => [
              styles.searchTriggerPill,
              pressed && styles.pressedFade,
            ]}>
            <Ionicons name="search" size={18} color={AppleColors.textSecondary} />
            <Text style={styles.searchTriggerText}>
              Artists, Songs, Lyrics, and More
            </Text>
          </Pressable>
        </View>

        <Text style={styles.browseHeading}>Browse Categories</Text>

        <View style={styles.categoryGrid}>
          {BROWSE_CATEGORIES.map((category) => (
            <Pressable
              key={category.id}
              onPress={() => enterSearchMode(category.title)}
              style={({ pressed }) => [
                styles.categoryCard,
                pressed && styles.cardPressed,
              ]}>
              <LinearGradient
                colors={category.tileColors}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <Ionicons
                name={category.iconName ?? 'musical-notes'}
                size={34}
                color="rgba(255,255,255,0.28)"
                style={styles.categoryBgIcon}
              />
              <Text numberOfLines={2} style={styles.categoryTitle}>
                {category.title}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: AppleColors.background,
  },
  headerBlock: {
    paddingHorizontal: 18,
    gap: 12,
    marginBottom: 20,
  },
  largeTitle: {
    color: AppleColors.textPrimary,
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  searchTriggerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    borderRadius: 12,
    paddingHorizontal: 14,
    backgroundColor: AppleColors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: AppleColors.borderSubtle,
  },
  searchTriggerText: {
    color: AppleColors.textMuted,
    fontSize: 15,
  },
  pressedFade: {
    opacity: 0.8,
  },
  browseHeading: {
    color: AppleColors.textPrimary,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
    paddingHorizontal: 18,
    marginBottom: 12,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 18,
    justifyContent: 'space-between',
    rowGap: 12,
  },
  categoryCard: {
    width: '48.2%',
    height: 102,
    borderRadius: 12,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    padding: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  cardPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.985 }],
  },
  categoryBgIcon: {
    position: 'absolute',
    top: 10,
    right: 12,
  },
  categoryTitle: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  activeHeader: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: AppleColors.separator,
  },
  searchBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchInputPill: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    backgroundColor: AppleColors.surface,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: AppleColors.textPrimary,
    fontSize: 15,
  },
  cancelBtn: {
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  cancelText: {
    color: AppleColors.accentBright,
    fontSize: 16,
    fontWeight: '500',
  },
  recentWrap: {
    paddingTop: 14,
  },
  recentHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    marginBottom: 8,
  },
  sectionHeading: {
    color: AppleColors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  clearText: {
    color: AppleColors.accentBright,
    fontSize: 15,
    fontWeight: '500',
  },
  resultsWrap: {
    paddingTop: 10,
    gap: 14,
  },
  queryChipsRow: {
    paddingHorizontal: 18,
    gap: 8,
  },
  queryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: AppleColors.surface,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: AppleColors.borderSubtle,
  },
  queryChipText: {
    color: AppleColors.textPrimary,
    fontSize: 13,
    fontWeight: '500',
    maxWidth: 190,
  },
  sectionContainer: {
    gap: 8,
  },
  resultSectionTitle: {
    color: AppleColors.textPrimary,
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.3,
    paddingHorizontal: 18,
  },
  similarHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 18,
    gap: 6,
  },
  topResultCard: {
    marginHorizontal: 18,
    padding: 12,
    borderRadius: 14,
    backgroundColor: AppleColors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: AppleColors.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  topResultMeta: {
    flex: 1,
    gap: 2,
  },
  topResultEyebrow: {
    color: AppleColors.accentBright,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  topResultTitle: {
    color: AppleColors.textPrimary,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  topResultSub: {
    color: AppleColors.textSecondary,
    fontSize: 13.5,
  },
  topResultActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topResultStarBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topResultPlayBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: AppleColors.accentBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entityList: {
    marginTop: 2,
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 18,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: AppleColors.separator,
  },
  rowPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  suggestionMeta: {
    flex: 1,
    gap: 2,
  },
  suggestionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  suggestionTitle: {
    flexShrink: 1,
    color: AppleColors.textPrimary,
    fontSize: 16,
    fontWeight: '500',
  },
  suggestionTitleActive: {
    color: AppleColors.accentBright,
    fontWeight: '600',
  },
  explicitBadge: {
    width: 14,
    height: 14,
    borderRadius: 3,
    backgroundColor: AppleColors.explicitBadgeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  explicitText: {
    color: AppleColors.explicitBadgeText,
    fontSize: 9,
    fontWeight: '800',
  },
  suggestionSub: {
    color: AppleColors.textSecondary,
    fontSize: 13.5,
  },
  trailingGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  trailingBtn: {
    padding: 4,
  },
  emptyState: {
    alignItems: 'center',
    paddingTop: 56,
    paddingHorizontal: 32,
    gap: 8,
  },
  emptyTitle: {
    color: AppleColors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  emptySubtitle: {
    color: AppleColors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
});
