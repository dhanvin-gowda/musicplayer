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

import { Artwork } from '@/components/spotify/artwork';
import {
  BOTTOM_OVERLAY_HEIGHT,
  SpotifyColors,
} from '@/constants/spotify-theme';
import { usePlayerUI } from '@/context/player-ui-context';
import {
  BROWSE_CATEGORIES,
  MOCK_COLLECTIONS,
  MOCK_TRACKS,
} from '@/data/mock-spotify';
import {
  searchSuggestions,
  type SearchMode,
  type SearchSuggestionItem,
  type SearchSuggestionResponse,
} from '@/services/search-service';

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

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const { currentTrack, selectTrack } = usePlayerUI();

  const [isSearchActive, setIsSearchActive] = useState(false);
  const [query, setQuery] = useState('');
  const [searchMode, setSearchMode] = useState<SearchMode>('suggest');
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
  }, [trimmed, searchMode]);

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
          borderRadius={isArtist ? 24 : 4}
        />

        <View style={styles.suggestionMeta}>
          <Text
            numberOfLines={1}
            style={[
              styles.suggestionTitle,
              isActiveTrack && styles.suggestionTitleActive,
            ]}>
            {item.title}
          </Text>
          <View style={styles.suggestionSubRow}>
            {item.explicit ? (
              <View style={styles.explicitBadge}>
                <Text style={styles.explicitText}>E</Text>
              </View>
            ) : null}
            <Text numberOfLines={1} style={styles.suggestionSub}>
              {item.subtitle}
            </Text>
          </View>
        </View>

        {options?.isRecent ? (
          <Pressable
            hitSlop={10}
            onPress={(e) => {
              e.stopPropagation();
              removeRecent(item.id);
            }}
            style={styles.trailingBtn}>
            <Ionicons name="close" size={20} color={SpotifyColors.textSecondary} />
          </Pressable>
        ) : item.kind === 'song' ? (
          <Pressable
            hitSlop={10}
            onPress={(e) => {
              e.stopPropagation();
              handleSelectItem(item);
            }}
            style={styles.trailingBtn}>
            <Ionicons
              name="ellipsis-vertical"
              size={18}
              color={SpotifyColors.textSecondary}
            />
          </Pressable>
        ) : (
          <View style={styles.trailingBtn}>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={SpotifyColors.textSecondary}
            />
          </View>
        )}
      </Pressable>
    );
  };

  return (
    <View style={styles.root}>
      {isSearchActive ? (
        <View style={styles.root}>
          {/* Active Spotify Search Header */}
          <View
            style={[
              styles.activeSearchHeader,
              { paddingTop: Math.max(insets.top, 12) + 4 },
            ]}>
            <View style={styles.activeSearchBar}>
              <Pressable hitSlop={10} onPress={exitSearchMode} style={styles.backBtn}>
                <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
              </Pressable>

              <TextInput
                ref={inputRef}
                autoFocus
                value={query}
                onChangeText={handleQueryChange}
                onSubmitEditing={() => triggerFullSearch()}
                placeholder="What do you want to listen to?"
                placeholderTextColor={SpotifyColors.textSecondary}
                style={styles.activeSearchInput}
                returnKeyType="search"
                autoCorrect={false}
                autoCapitalize="none"
              />

              {isLoading ? (
                <ActivityIndicator
                  size="small"
                  color={SpotifyColors.greenBright}
                  style={styles.loader}
                />
              ) : null}

              {query.length > 0 ? (
                <Pressable hitSlop={10} onPress={() => handleQueryChange('')} style={styles.clearBtn}>
                  <Ionicons name="close" size={20} color="#FFFFFF" />
                </Pressable>
              ) : (
                <Pressable hitSlop={10} style={styles.clearBtn}>
                  <Ionicons name="camera-outline" size={20} color={SpotifyColors.textSecondary} />
                </Pressable>
              )}
            </View>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingBottom: BOTTOM_OVERLAY_HEIGHT + insets.bottom + 16,
            }}>
            {trimmed.length === 0 ? (
              <View style={styles.recentWrap}>
                <Text style={styles.sectionHeading}>Recent searches</Text>

                {recentSearches.length > 0 ? (
                  <>
                    {recentSearches.map((item) =>
                      renderSuggestionRow(item, { isRecent: true })
                    )}
                    <View style={styles.clearRecentsWrap}>
                      <Pressable
                        onPress={() => setRecentSearches([])}
                        style={({ pressed }) => [
                          styles.clearRecentsBtn,
                          pressed && styles.pressedFade,
                        ]}>
                        <Text style={styles.clearRecentsText}>Clear recent searches</Text>
                      </Pressable>
                    </View>
                  </>
                ) : (
                  <View style={styles.emptyState}>
                    <Text style={styles.emptyTitle}>Play what you love</Text>
                    <Text style={styles.emptySubtitle}>
                      Search for artists, songs, albums, and playlists.
                    </Text>
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.suggestionsWrap}>
                {/* Query Autocomplete Suggestions */}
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
                          size={18}
                          color={SpotifyColors.textSecondary}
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
                            size={18}
                            color={SpotifyColors.textSecondary}
                          />
                        </Pressable>
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                {/* Mixed Spotify-style Entity Suggestions */}
                {results.items.length > 0 ? (
                  <View style={styles.entityList}>
                    {results.items.map((item) => renderSuggestionRow(item))}
                  </View>
                ) : !isLoading ? (
                  <View style={styles.emptyState}>
                    <Text style={styles.emptyTitle}>Couldn’t find “{trimmed}”</Text>
                    <Text style={styles.emptySubtitle}>
                      Try searching again using a different spelling or keyword.
                    </Text>
                  </View>
                ) : null}
              </View>
            )}
          </ScrollView>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          stickyHeaderIndices={[1]}
          contentContainerStyle={{
            paddingBottom: BOTTOM_OVERLAY_HEIGHT + insets.bottom + 16,
          }}>
          {/* Top Header */}
          <View
            style={[
              styles.header,
              { paddingTop: Math.max(insets.top, 14) + 8 },
            ]}>
            <View style={styles.headerLeft}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>A</Text>
              </View>
              <Text style={styles.headerTitle}>Search</Text>
            </View>
            <Pressable hitSlop={10}>
              <Ionicons name="camera-outline" size={24} color="#FFFFFF" />
            </Pressable>
          </View>

          {/* Sticky Search Launcher Bar */}
          <View style={styles.searchBarWrap}>
            <Pressable
              onPress={() => enterSearchMode()}
              style={styles.searchBar}>
              <Ionicons name="search" size={22} color="#121212" />
              <Text style={styles.searchPlaceholder}>
                What do you want to listen to?
              </Text>
            </Pressable>
          </View>

          <View style={styles.browseWrap}>
            <Text style={styles.sectionTitle}>Start browsing</Text>

            <View style={styles.categoryGrid}>
              {BROWSE_CATEGORIES.map((cat) => (
                <Pressable
                  key={cat.id}
                  onPress={() => enterSearchMode(cat.title)}
                  style={({ pressed }) => [
                    styles.categoryCard,
                    { backgroundColor: cat.color },
                    pressed && styles.cardPressed,
                  ]}>
                  <Text style={styles.categoryTitle}>{cat.title}</Text>

                  {/* Tilted Spotify-style corner thumbnail */}
                  <View style={styles.tiltedThumb}>
                    <LinearGradient
                      colors={cat.tileColors}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.tiltedInner}>
                      <Ionicons
                        name={cat.iconName ?? 'musical-notes'}
                        size={26}
                        color="rgba(255,255,255,0.9)"
                      />
                    </LinearGradient>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: SpotifyColors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#000000',
    fontSize: 15,
    fontWeight: '800',
  },
  headerTitle: {
    color: SpotifyColors.textPrimary,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  searchBarWrap: {
    backgroundColor: SpotifyColors.background,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  searchBar: {
    height: 46,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 10,
  },
  searchPlaceholder: {
    flex: 1,
    color: '#535353',
    fontSize: 15,
    fontWeight: '700',
  },
  activeSearchHeader: {
    backgroundColor: '#1F1F1F',
    paddingHorizontal: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  activeSearchBar: {
    height: 42,
    borderRadius: 6,
    backgroundColor: '#2A2A2A',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    gap: 6,
  },
  backBtn: {
    padding: 4,
  },
  activeSearchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '500',
    paddingVertical: 0,
  },
  loader: {
    marginRight: 4,
  },
  clearBtn: {
    padding: 4,
  },
  browseWrap: {
    paddingTop: 12,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    color: SpotifyColors.textPrimary,
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 14,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  categoryCard: {
    width: '48.1%',
    height: 98,
    borderRadius: 6,
    padding: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  cardPressed: {
    opacity: 0.85,
  },
  categoryTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
    maxWidth: '72%',
  },
  tiltedThumb: {
    position: 'absolute',
    right: -10,
    bottom: -6,
    width: 64,
    height: 64,
    borderRadius: 4,
    overflow: 'hidden',
    transform: [{ rotate: '25deg' }],
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 5,
  },
  tiltedInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentWrap: {
    paddingTop: 14,
  },
  sectionHeading: {
    color: SpotifyColors.textPrimary,
    fontSize: 16,
    fontWeight: '800',
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  clearRecentsWrap: {
    alignItems: 'center',
    marginTop: 18,
  },
  clearRecentsBtn: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  clearRecentsText: {
    color: SpotifyColors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  pressedFade: {
    opacity: 0.7,
  },
  suggestionsWrap: {
    paddingTop: 6,
  },
  querySuggestionList: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
    paddingBottom: 4,
    marginBottom: 4,
  },
  querySuggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 14,
  },
  querySuggestionText: {
    flex: 1,
    color: SpotifyColors.textPrimary,
    fontSize: 15,
    fontWeight: '500',
  },
  entityList: {
    paddingTop: 4,
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 12,
  },
  rowPressed: {
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  suggestionMeta: {
    flex: 1,
    justifyContent: 'center',
  },
  suggestionTitle: {
    color: SpotifyColors.textPrimary,
    fontSize: 15.5,
    fontWeight: '600',
  },
  suggestionTitleActive: {
    color: SpotifyColors.greenBright,
  },
  suggestionSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  explicitBadge: {
    backgroundColor: SpotifyColors.explicitBadgeBg,
    borderRadius: 2,
    paddingHorizontal: 4,
    paddingVertical: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  explicitText: {
    color: SpotifyColors.explicitBadgeText,
    fontSize: 9,
    fontWeight: '900',
    lineHeight: 11,
  },
  suggestionSub: {
    color: SpotifyColors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
    flexShrink: 1,
  },
  trailingBtn: {
    padding: 6,
  },
  emptyState: {
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingTop: 56,
    gap: 8,
  },
  emptyTitle: {
    color: SpotifyColors.textPrimary,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptySubtitle: {
    color: SpotifyColors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
  },
});
