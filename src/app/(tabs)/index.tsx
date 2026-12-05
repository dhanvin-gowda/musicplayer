import { LinearGradient } from 'expo-linear-gradient';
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
  HOME_SECTIONS,
  MOCK_COLLECTIONS,
  QUICK_PICK_IDS,
  type SpotifyCollection,
} from '@/data/mock-spotify';

type HomeFilter = 'All' | 'Music' | 'Podcasts';

const FILTERS: HomeFilter[] = ['All', 'Music', 'Podcasts'];

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [activeFilter, setActiveFilter] = useState<HomeFilter>('All');

  const quickPicks = useMemo(() => {
    return QUICK_PICK_IDS.map((id) => MOCK_COLLECTIONS[id]).filter(
      (item): item is SpotifyCollection =>
        Boolean(item) && item.filterTags.includes(activeFilter)
    );
  }, [activeFilter]);

  const sections = useMemo(() => {
    return HOME_SECTIONS.filter((section) =>
      section.filterTags.includes(activeFilter)
    );
  }, [activeFilter]);

  const openCollection = (id: string) => {
    router.push({ pathname: '/playlist/[id]', params: { id } });
  };

  return (
    <View style={styles.root}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: BOTTOM_OVERLAY_HEIGHT + insets.bottom + 16,
        }}>
        {/* Subtle Spotify top color wash */}
        <LinearGradient
          colors={['rgba(30, 215, 96, 0.18)', 'rgba(18, 18, 18, 0.0)']}
          locations={[0, 1]}
          style={[
            styles.topWash,
            { height: 220 + insets.top },
          ]}
        />

        {/* Header: Avatar + Filter Pills */}
        <View
          style={[
            styles.headerRow,
            { paddingTop: Math.max(insets.top, 14) + 8 },
          ]}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>A</Text>
          </View>

          <View style={styles.filterRow}>
            {FILTERS.map((filter) => {
              const selected = activeFilter === filter;
              return (
                <Pressable
                  key={filter}
                  onPress={() => setActiveFilter(filter)}
                  style={[
                    styles.filterPill,
                    selected ? styles.filterPillActive : styles.filterPillInactive,
                  ]}>
                  <Text
                    style={[
                      styles.filterText,
                      selected ? styles.filterTextActive : styles.filterTextInactive,
                    ]}>
                    {filter}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* 2-Column Quick Picks Grid */}
        <View style={styles.quickGrid}>
          {quickPicks.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => openCollection(item.id)}
              style={({ pressed }) => [
                styles.quickCard,
                pressed && styles.quickCardPressed,
              ]}>
              <Artwork cover={item.cover} size={56} borderRadius={0} />
              <Text numberOfLines={2} style={styles.quickTitle}>
                {item.title}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Horizontal Carousels */}
        {sections.map((section) => {
          const cardSize = section.compact ? 118 : 148;
          return (
            <View key={section.id} style={styles.section}>
              <Text style={styles.sectionTitle}>{section.title}</Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.carouselContent}>
                {section.itemIds.map((itemId) => {
                  const item = MOCK_COLLECTIONS[itemId];
                  if (!item) return null;
                  const isArtist = item.kind === 'artist';

                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => openCollection(item.id)}
                      style={({ pressed }) => [
                        styles.carouselCard,
                        { width: cardSize },
                        pressed && styles.cardPressed,
                      ]}>
                      <Artwork
                        cover={item.cover}
                        size={cardSize}
                        rounded={isArtist}
                        borderRadius={isArtist ? cardSize / 2 : 4}
                      />
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.cardTitle,
                          isArtist && styles.artistTitle,
                        ]}>
                        {item.title}
                      </Text>
                      {!isArtist && !section.compact ? (
                        <Text numberOfLines={2} style={styles.cardSubtitle}>
                          {item.subtitle}
                        </Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: SpotifyColors.background,
  },
  topWash: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 10,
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
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterPill: {
    height: 32,
    paddingHorizontal: 15,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPillActive: {
    backgroundColor: SpotifyColors.greenBright,
  },
  filterPillInactive: {
    backgroundColor: SpotifyColors.chipInactive,
  },
  filterText: {
    fontSize: 13,
    fontWeight: '600',
  },
  filterTextActive: {
    color: '#000000',
  },
  filterTextInactive: {
    color: SpotifyColors.textPrimary,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 24,
  },
  quickCard: {
    width: '48.7%',
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SpotifyColors.surfaceHighlight,
    borderRadius: 4,
    overflow: 'hidden',
  },
  quickCardPressed: {
    backgroundColor: SpotifyColors.surfacePressed,
  },
  quickTitle: {
    flex: 1,
    color: SpotifyColors.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
    paddingHorizontal: 10,
    lineHeight: 16,
  },
  section: {
    marginBottom: 26,
  },
  sectionTitle: {
    color: SpotifyColors.textPrimary,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  carouselContent: {
    paddingHorizontal: 16,
    gap: 14,
  },
  carouselCard: {
    gap: 7,
  },
  cardPressed: {
    opacity: 0.78,
  },
  cardTitle: {
    color: SpotifyColors.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  artistTitle: {
    textAlign: 'center',
  },
  cardSubtitle: {
    color: SpotifyColors.textSecondary,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
});
