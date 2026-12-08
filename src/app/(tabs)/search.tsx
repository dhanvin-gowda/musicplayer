import { Feather, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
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
import { searchPlayableJamendoTracks } from '@/services/streamService';

type SearchProviderTab = 'innertube' | 'jamendo';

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
  const { currentTrack, selectTrack } = useAudioPlayer();

  const [isSearchActive, setIsSearchActive] = useState(false);
  const [query, setQuery] = useState('');
  const [searchMode, setSearchMode] = useState<SearchMode>('suggest');
  const [searchProvider, setSearchProvider] =
    useState<SearchProviderTab>('innertube');
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<SearchSuggestionResponse>({
    querySuggestions: [],
    items: [],
    source: 'local',
  });
  const [recentSearches, setRecentSearches] =
    useState<SearchSuggestionItem[]>(INITIAL_RECENTS);

  const trimmed = query.trim();

  useEffect(() => {
    if (!trimmed) {
      setResults({ querySuggestions: [], items: [], source: 'local' });
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);

    const delay = searchMode === 'search' ? 0 : 350;
    const timer = setTimeout(async () => {
      if (searchProvider === 'jamendo') {
        try {
          const tracks = await searchPlayableJamendoTracks(
            trimmed,
            controller.signal
          );
          if (!controller.signal.aborted) {
            const items: SearchSuggestionItem[] = tracks.map((track) => ({
              id: track.id,
              kind: 'song',
              title: track.title,
              subtitle: `Full Song • ${track.artist}`,
              cover: track.cover,
              track,
            }));
            setResults({
              querySuggestions: [],
              items,
              source: 'innertube',
            });
            setIsLoading(false);
          }
        } catch {
          if (!controller.signal.aborted) {
            setResults({ querySuggestions: [], items: [], source: 'local' });
            setIsLoading(false);
          }
        }
        return;
      }

      const response = await searchSuggestions(trimmed, controller.signal, searchMode);
      if (!controller.signal.aborted) {
        setResults(response);
        setIsLoading(false);
      }
    }, delay);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, searchMode, searchProvider]);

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
      const resultQueue = results.items
        .map((entry) => entry.track)
        .filter((track): track is NonNullable<typeof track> => Boolean(track));
      selectTrack(
        item.track,
        'Search',
        resultQueue.length > 0 ? resultQueue : [item.track]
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
      setQuery(item.title);
      return;
    }
    if (item.kind === 'album') {
      const artistPart = item.subtitle.replace(/^Album\s*•\s*/i, '');
      setQuery(`${item.title} ${artistPart}`.trim());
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

          {/* Apple Music Segmented Source Toggle */}
          <View style={styles.segmentedWrap}>
            <Pressable
              onPress={() => setSearchProvider('innertube')}
              style={[
                styles.segmentPill,
                searchProvider === 'innertube' && styles.segmentPillActive,
              ]}>
              <Text
                style={[
                  styles.segmentText,
                  searchProvider === 'innertube' && styles.segmentTextActive,
                ]}>
                Apple / InnerTube
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setSearchProvider('jamendo')}
              style={[
                styles.segmentPill,
                searchProvider === 'jamendo' && styles.segmentPillActive,
              ]}>
              <Text
                style={[
                  styles.segmentText,
                  searchProvider === 'jamendo' && styles.segmentTextActive,
                ]}>
                Playable (Jamendo)
              </Text>
            </Pressable>
          </View>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingBottom: BOTTOM_OVERLAY_HEIGHT + insets.bottom + 18,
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
              {results.querySuggestions.length > 0 ? (
                <View style={styles.querySuggestionList}>
                  {results.querySuggestions.map((suggestion) => (
                    <Pressable
                      key={suggestion}
                      onPress={() => triggerFullSearch(suggestion)}
                      style={({ pressed }) => [
                        styles.querySuggestionRow,
                        pressed && styles.rowPressed,
                      ]}>
                      <Ionicons
                        name="search"
                        size={17}
                        color={AppleColors.accentBright}
                      />
                      <Text numberOfLines={1} style={styles.querySuggestionText}>
                        {suggestion}
                      </Text>
                      <Pressable
                        hitSlop={10}
                        onPress={(e) => {
                          e.stopPropagation();
                          handleQueryChange(suggestion);
                        }}>
                        <Feather
                          name="arrow-up-left"
                          size={17}
                          color={AppleColors.textSecondary}
                        />
                      </Pressable>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {results.items.length > 0 ? (
                <View style={styles.entityList}>
                  {results.items.map((item) => renderSuggestionRow(item))}
                </View>
              ) : !isLoading ? (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyTitle}>No Results</Text>
                  <Text style={styles.emptySubtitle}>
                    Try another search term or switch to Playable (Jamendo).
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
    gap: 10,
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
  segmentedWrap: {
    flexDirection: 'row',
    backgroundColor: AppleColors.surface,
    borderRadius: 10,
    padding: 3,
    gap: 4,
  },
  segmentPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
  },
  segmentPillActive: {
    backgroundColor: AppleColors.surfaceSecondary,
  },
  segmentText: {
    color: AppleColors.textSecondary,
    fontSize: 12.5,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: '#FFFFFF',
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
    paddingTop: 6,
  },
  querySuggestionList: {
    marginBottom: 6,
  },
  querySuggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 18,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: AppleColors.separator,
  },
  querySuggestionText: {
    flex: 1,
    color: AppleColors.textPrimary,
    fontSize: 15,
  },
  entityList: {
    marginTop: 4,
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
