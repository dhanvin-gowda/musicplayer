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
  type NativeScrollEvent,
  type NativeSyntheticEvent,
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
  searchPage,
  searchTypeahead,
  type SearchFilter,
  type SearchSuggestionItem,
  type SearchSuggestionResponse,
} from '@/services/search-service';
import { searchPlayableJamendoRanked } from '@/services/streamService';

const TYPEAHEAD_DEBOUNCE_MS = 160;
const SEARCH_PAGE_DEBOUNCE_MS = 300;

const SEARCH_FILTERS: { id: SearchFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'songs', label: 'Songs' },
  { id: 'albums', label: 'Albums' },
  { id: 'artists', label: 'Artists' },
  { id: 'playlists', label: 'Playlists' },
];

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
  const [activeFilter, setActiveFilter] = useState<SearchFilter>('all');
  const [immediateTriggerSeq, setImmediateTriggerSeq] = useState(0);

  const [typeaheadChips, setTypeaheadChips] = useState<string[]>([]);
  const [typeaheadItems, setTypeaheadItems] = useState<SearchSuggestionItem[]>([]);

  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [results, setResults] = useState<SearchSuggestionResponse>({
    querySuggestions: [],
    items: [],
    similarItems: [],
    filter: 'all',
    hasMore: false,
    continuationToken: null,
    source: 'local',
  });
  const [recentSearches, setRecentSearches] =
    useState<SearchSuggestionItem[]>(INITIAL_RECENTS);

  const typeaheadSeqRef = useRef(0);
  const searchPageSeqRef = useRef(0);
  const loadingMoreRef = useRef(false);

  const trimmed = query.trim();

  // 160ms Typeahead effect: autocomplete chips + directly playable matching cached songs
  useEffect(() => {
    if (!trimmed) {
      setTypeaheadChips([]);
      setTypeaheadItems([]);
      return;
    }

    const seq = ++typeaheadSeqRef.current;
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const res = await searchTypeahead(trimmed, controller.signal);
        if (controller.signal.aborted || seq !== typeaheadSeqRef.current) return;

        setTypeaheadChips(res.querySuggestions ?? []);
        setTypeaheadItems((res.items ?? []).filter((item) => Boolean(item.track)).slice(0, 4));
      } catch {
        // Ignore aborted or failed typeahead calls
      }
    }, TYPEAHEAD_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  // 300ms Full Search Page effect (0ms when submitted or filter changed): cached per query + filter
  useEffect(() => {
    if (!trimmed) {
      setResults({
        querySuggestions: [],
        items: [],
        similarItems: [],
        filter: activeFilter,
        hasMore: false,
        continuationToken: null,
        source: 'local',
      });
      setIsLoading(false);
      setIsLoadingMore(false);
      loadingMoreRef.current = false;
      return;
    }

    const seq = ++searchPageSeqRef.current;
    const controller = new AbortController();
    setIsLoading(true);
    setIsLoadingMore(false);
    loadingMoreRef.current = false;

    const delay = immediateTriggerSeq > 0 ? 0 : SEARCH_PAGE_DEBOUNCE_MS;

    const timer = setTimeout(async () => {
      try {
        const response = await searchPage(
          trimmed,
          activeFilter,
          controller.signal
        );

        if (controller.signal.aborted || seq !== searchPageSeqRef.current) {
          return;
        }

        // Seamless Jamendo fallback if InnerTube returns no live results
        if (response.source === 'local' && response.items.length === 0) {
          try {
            const { directTracks, similarTracks } =
              await searchPlayableJamendoRanked(trimmed, controller.signal);
            if (
              !controller.signal.aborted &&
              seq === searchPageSeqRef.current &&
              directTracks.length > 0
            ) {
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
                filter: activeFilter,
                hasMore: false,
                continuationToken: null,
                source: 'innertube',
              });
              setIsLoading(false);
              return;
            }
          } catch {
            // Keep local response
          }
        }

        if (!controller.signal.aborted && seq === searchPageSeqRef.current) {
          setResults(response);
          setIsLoading(false);
        }
      } catch {
        if (!controller.signal.aborted && seq === searchPageSeqRef.current) {
          setIsLoading(false);
        }
      }
    }, delay);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, activeFilter, immediateTriggerSeq]);

  const loadMoreResults = async () => {
    const token = results.continuationToken;
    if (!token || !results.hasMore || loadingMoreRef.current || isLoading) {
      return;
    }

    const activeSeq = searchPageSeqRef.current;
    loadingMoreRef.current = true;
    setIsLoadingMore(true);

    try {
      const nextPage = await searchPage(trimmed, activeFilter, undefined, token);
      if (activeSeq !== searchPageSeqRef.current) return;

      setResults((prev) => {
        const seen = new Set(prev.items.map((i) => i.id));
        const appended = nextPage.items.filter((item) => {
          if (seen.has(item.id)) return false;
          seen.add(item.id);
          return true;
        });

        return {
          ...prev,
          items: [...prev.items, ...appended],
          continuationToken: nextPage.continuationToken ?? null,
          hasMore: Boolean(nextPage.hasMore && nextPage.continuationToken),
        };
      });
    } finally {
      if (activeSeq === searchPageSeqRef.current) {
        loadingMoreRef.current = false;
        setIsLoadingMore(false);
      }
    }
  };

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
    const distanceFromBottom =
      contentSize.height - (contentOffset.y + layoutMeasurement.height);

    if (distanceFromBottom < 320 && results.hasMore && !loadingMoreRef.current) {
      void loadMoreResults();
    }
  };

  const mergedChips = useMemo(() => {
    if (typeaheadChips.length > 0) return typeaheadChips;
    return results.querySuggestions;
  }, [typeaheadChips, results.querySuggestions]);

  const quickDropdownSongs = useMemo(() => {
    if (typeaheadItems.length === 0) return [];
    const pageIds = new Set(results.items.slice(0, 6).map((i) => i.id));
    // Show matching playable dropdown songs while page loads or if distinct from top rows
    if (isLoading || results.items.length === 0) {
      return typeaheadItems;
    }
    return typeaheadItems.filter((item) => !pageIds.has(item.id));
  }, [typeaheadItems, results.items, isLoading]);

  const topResult = results.topResult ?? results.items[0];

  const directMatches = useMemo(() => {
    if (!topResult) return results.items;
    return results.items.filter((item) => item.id !== topResult.id);
  }, [results.items, topResult]);

  const similarMatches = results.similarItems ?? [];

  const handleQueryChange = (text: string) => {
    setImmediateTriggerSeq(0);
    setQuery(text);
  };

  const triggerFullSearch = (text?: string) => {
    if (typeof text === 'string') {
      setQuery(text);
    }
    setImmediateTriggerSeq((prev) => prev + 1);
    Keyboard.dismiss();
  };

  const handleSelectFilter = (nextFilter: SearchFilter) => {
    if (nextFilter === activeFilter) return;
    setActiveFilter(nextFilter);
    setImmediateTriggerSeq((prev) => prev + 1);
  };

  const enterSearchMode = (initialText?: string) => {
    setIsSearchActive(true);
    if (typeof initialText === 'string') {
      setQuery(initialText);
      setImmediateTriggerSeq((prev) => prev + 1);
    } else {
      setImmediateTriggerSeq(0);
    }
    setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
  };

  const exitSearchMode = () => {
    Keyboard.dismiss();
    setQuery('');
    setActiveFilter('all');
    setImmediateTriggerSeq(0);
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
        topResult ? `Search • ${topResult.title}` : 'Search',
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
    options?: { isRecent?: boolean; keyPrefix?: string }
  ) => {
    const isArtist = item.kind === 'artist';
    const isActiveTrack = Boolean(item.track && currentTrack.id === item.track.id);

    return (
      <Pressable
        key={`${options?.keyPrefix ?? (options?.isRecent ? 'recent-' : '')}${item.id}`}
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

          {trimmed.length > 0 ? (
            <ScrollView
              horizontal
              keyboardShouldPersistTaps="handled"
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}>
              {SEARCH_FILTERS.map((filterItem) => {
                const selected = activeFilter === filterItem.id;
                return (
                  <Pressable
                    key={filterItem.id}
                    onPress={() => handleSelectFilter(filterItem.id)}
                    style={[
                      styles.filterPill,
                      selected && styles.filterPillActive,
                    ]}>
                    <Text
                      style={[
                        styles.filterPillText,
                        selected && styles.filterPillTextActive,
                      ]}>
                      {filterItem.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onScroll={handleScroll}
          scrollEventThrottle={180}
          contentContainerStyle={{
            paddingBottom: BOTTOM_OVERLAY_HEIGHT + insets.bottom + 24,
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
              {/* 160ms Typeahead Query Chips */}
              {mergedChips.length > 0 ? (
                <ScrollView
                  horizontal
                  keyboardShouldPersistTaps="handled"
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.queryChipsRow}>
                  {mergedChips.map((suggestion) => (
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

              {/* Instant Playable Songs from Typeahead + Cached Search Results */}
              {quickDropdownSongs.length > 0 ? (
                <View style={styles.sectionContainer}>
                  <Text style={styles.resultSectionTitle}>Quick Play</Text>
                  <View style={styles.entityList}>
                    {quickDropdownSongs.map((item) =>
                      renderSuggestionRow(item, { keyPrefix: 'quick-' })
                    )}
                  </View>
                </View>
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

              {/* Provider-Ordered Matches */}
              {directMatches.length > 0 ? (
                <View style={styles.sectionContainer}>
                  <Text style={styles.resultSectionTitle}>
                    {activeFilter === 'all'
                      ? 'Results'
                      : SEARCH_FILTERS.find((f) => f.id === activeFilter)?.label ??
                        'Results'}
                  </Text>
                  <View style={styles.entityList}>
                    {directMatches.map((item) => renderSuggestionRow(item))}
                  </View>
                </View>
              ) : null}

              {/* Similar Fallback */}
              {similarMatches.length > 0 ? (
                <View style={styles.sectionContainer}>
                  <View style={styles.similarHeaderRow}>
                    <Text numberOfLines={1} style={styles.resultSectionTitle}>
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

              {isLoadingMore ? (
                <View style={styles.loadMoreRow}>
                  <ActivityIndicator
                    size="small"
                    color={AppleColors.accentBright}
                  />
                  <Text style={styles.loadMoreText}>Loading more results...</Text>
                </View>
              ) : null}

              {!topResult &&
              directMatches.length === 0 &&
              quickDropdownSongs.length === 0 &&
              !isLoading ? (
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
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: AppleColors.separator,
    gap: 10,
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
  filterRow: {
    gap: 8,
    paddingRight: 8,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: AppleColors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: AppleColors.borderSubtle,
  },
  filterPillActive: {
    backgroundColor: AppleColors.accentBright,
    borderColor: AppleColors.accentBright,
  },
  filterPillText: {
    color: AppleColors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  filterPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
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
  loadMoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  loadMoreText: {
    color: AppleColors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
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
