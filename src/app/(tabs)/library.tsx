import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Artwork } from '@/components/spotify/artwork';
import {
  BOTTOM_OVERLAY_HEIGHT,
  SpotifyColors,
} from '@/constants/spotify-theme';
import {
  LIBRARY_ORDER,
  MOCK_COLLECTIONS,
  type SpotifyCollection,
} from '@/data/mock-spotify';

type LibraryFilter = 'All' | 'Playlists' | 'Artists' | 'Albums' | 'Podcasts & Shows';

const LIBRARY_FILTERS: Exclude<LibraryFilter, 'All'>[] = [
  'Playlists',
  'Artists',
  'Albums',
  'Podcasts & Shows',
];

export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [selectedFilter, setSelectedFilter] = useState<LibraryFilter>('All');
  const [isGridView, setIsGridView] = useState(false);

  const items = useMemo(() => {
    const all = LIBRARY_ORDER.map((id) => MOCK_COLLECTIONS[id]).filter(
      (item): item is SpotifyCollection => Boolean(item)
    );
    if (selectedFilter === 'All') return all;
    return all.filter((item) => item.libraryType === selectedFilter);
  }, [selectedFilter]);

  const toggleFilter = (chip: Exclude<LibraryFilter, 'All'>) => {
    setSelectedFilter((prev) => (prev === chip ? 'All' : chip));
  };

  const openCollection = (id: string) => {
    router.push({ pathname: '/playlist/[id]', params: { id } });
  };

  return (
    <View style={styles.root}>
      {/* Sticky Top Header */}
      <View
        style={[
          styles.stickyHeader,
          { paddingTop: Math.max(insets.top, 14) + 8 },
        ]}>
        <View style={styles.headerTop}>
          <View style={styles.headerLeft}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>A</Text>
            </View>
            <Text style={styles.headerTitle}>Your Library</Text>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              hitSlop={10}
              onPress={() => router.push('/(tabs)/search')}
              style={styles.headerIconBtn}>
              <Ionicons name="search" size={24} color="#FFFFFF" />
            </Pressable>
            <Pressable hitSlop={10} style={styles.headerIconBtn}>
              <Ionicons name="add" size={28} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsScroll}>
          {selectedFilter !== 'All' ? (
            <Pressable
              onPress={() => setSelectedFilter('All')}
              style={styles.clearChip}>
              <Ionicons name="close" size={16} color="#FFFFFF" />
            </Pressable>
          ) : null}

          {LIBRARY_FILTERS.map((chip) => {
            const active = selectedFilter === chip;
            return (
              <Pressable
                key={chip}
                onPress={() => toggleFilter(chip)}
                style={[
                  styles.chip,
                  active ? styles.chipActive : styles.chipInactive,
                ]}>
                <Text
                  style={[
                    styles.chipText,
                    active ? styles.chipTextActive : styles.chipTextInactive,
                  ]}>
                  {chip}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: BOTTOM_OVERLAY_HEIGHT + insets.bottom + 16,
        }}>
        {/* Sort & View Toggle Bar */}
        <View style={styles.sortRow}>
          <View style={styles.sortLeft}>
            <Ionicons name="swap-vertical" size={16} color="#FFFFFF" />
            <Text style={styles.sortLabel}>Recents</Text>
          </View>

          <Pressable
            hitSlop={10}
            onPress={() => setIsGridView((prev) => !prev)}>
            <Ionicons
              name={isGridView ? 'list-outline' : 'grid-outline'}
              size={19}
              color="#FFFFFF"
            />
          </Pressable>
        </View>

        {isGridView ? (
          <View style={styles.gridWrap}>
            {items.map((item) => {
              const isArtist = item.kind === 'artist';
              return (
                <Pressable
                  key={item.id}
                  onPress={() => openCollection(item.id)}
                  style={({ pressed }) => [
                    styles.gridItem,
                    pressed && styles.pressedFade,
                  ]}>
                  <Artwork
                    cover={item.cover}
                    size={104}
                    rounded={isArtist}
                    borderRadius={isArtist ? 52 : 4}
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.gridTitle,
                      isArtist && styles.centeredText,
                    ]}>
                    {item.title}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.gridSub,
                      isArtist && styles.centeredText,
                    ]}>
                    {item.subtitle}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View style={styles.listWrap}>
            {items.map((item) => {
              const isArtist = item.kind === 'artist';
              return (
                <Pressable
                  key={item.id}
                  onPress={() => openCollection(item.id)}
                  style={({ pressed }) => [
                    styles.listRow,
                    pressed && styles.listRowPressed,
                  ]}>
                  <Artwork
                    cover={item.cover}
                    size={64}
                    rounded={isArtist}
                    borderRadius={isArtist ? 32 : 4}
                  />

                  <View style={styles.listMeta}>
                    <Text numberOfLines={1} style={styles.listTitle}>
                      {item.title}
                    </Text>
                    <View style={styles.listSubRow}>
                      {item.pinned ? (
                        <MaterialCommunityIcons
                          name="pin"
                          size={14}
                          color={SpotifyColors.greenBright}
                          style={styles.pinIcon}
                        />
                      ) : null}
                      <Text numberOfLines={1} style={styles.listSub}>
                        {item.subtitle}
                      </Text>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: SpotifyColors.background,
  },
  stickyHeader: {
    backgroundColor: SpotifyColors.background,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.45)',
    paddingBottom: 10,
    zIndex: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 6,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 14,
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
    fontSize: 23,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  headerIconBtn: {
    padding: 2,
  },
  chipsScroll: {
    paddingHorizontal: 16,
    gap: 8,
    alignItems: 'center',
  },
  clearChip: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: SpotifyColors.chipInactive,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: SpotifyColors.greenBright,
  },
  chipInactive: {
    backgroundColor: SpotifyColors.chipInactive,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#000000',
  },
  chipTextInactive: {
    color: SpotifyColors.textPrimary,
  },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  sortLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sortLabel: {
    color: SpotifyColors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  listWrap: {
    gap: 2,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 7,
    gap: 12,
  },
  listRowPressed: {
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  listMeta: {
    flex: 1,
    justifyContent: 'center',
  },
  listTitle: {
    color: SpotifyColors.textPrimary,
    fontSize: 15.5,
    fontWeight: '600',
  },
  listSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
  },
  pinIcon: {
    marginRight: 4,
    transform: [{ rotate: '45deg' }],
  },
  listSub: {
    color: SpotifyColors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
    flexShrink: 1,
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    gap: 14,
  },
  gridItem: {
    width: '30.5%',
    gap: 6,
    marginBottom: 8,
  },
  pressedFade: {
    opacity: 0.78,
  },
  gridTitle: {
    color: SpotifyColors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  gridSub: {
    color: SpotifyColors.textSecondary,
    fontSize: 11.5,
  },
  centeredText: {
    textAlign: 'center',
  },
});
