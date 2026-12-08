import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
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
  getTrackById,
  MOCK_COLLECTIONS,
  MOCK_TRACKS,
  NEW_FEATURED_IDS,
} from '@/data/mock-spotify';
import { useAudioPlayer } from '@/hooks/useAudioPlayer';

export default function AppleMusicNewScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const router = useRouter();
  const { currentTrack, isPlaying, selectTrack } = useAudioPlayer();

  const chartColumnWidth = Math.min(width - 48, 326);
  const topSongs = MOCK_TRACKS.slice(0, 6);
  const chartColumns = [topSongs.slice(0, 3), topSongs.slice(3, 6)];

  return (
    <View style={styles.root}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, 14) + 8,
          paddingBottom: BOTTOM_OVERLAY_HEIGHT + insets.bottom + 20,
        }}>
        {/* Header */}
        <View style={styles.headerRow}>
          <Text style={styles.largeTitle}>New</Text>
          <View style={styles.appleTag}>
            <Ionicons name="musical-notes" size={14} color={AppleColors.accentBright} />
            <Text style={styles.appleTagText}>Music</Text>
          </View>
        </View>

        {/* Featured Editorial Banners */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.featuredRow}>
          {NEW_FEATURED_IDS.map((id) => {
            const item = MOCK_COLLECTIONS[id];
            if (!item) return null;

            return (
              <View key={item.id} style={styles.featuredWrapper}>
                <Text style={styles.featuredEyebrow}>
                  {item.eyebrow ?? 'FEATURED'}
                </Text>
                <Text numberOfLines={1} style={styles.featuredHeadline}>
                  {item.title}
                </Text>
                <Text numberOfLines={1} style={styles.featuredSubhead}>
                  {item.creator}
                </Text>

                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/playlist/[id]',
                      params: { id: item.id },
                    })
                  }
                  style={({ pressed }) => [
                    styles.featuredCard,
                    pressed && styles.pressedCard,
                  ]}>
                  <LinearGradient
                    colors={item.cover.colors}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={StyleSheet.absoluteFill}
                  />
                  <View style={styles.featuredInner}>
                    <Artwork cover={item.cover} size={118} borderRadius={10} />
                    <View style={styles.featuredCaptionCol}>
                      <Text numberOfLines={3} style={styles.featuredDesc}>
                        {item.description}
                      </Text>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          const queue = item.trackIds.map((tid) => getTrackById(tid));
                          if (queue.length > 0) {
                            selectTrack(queue[0], item.title, queue);
                          }
                        }}
                        style={styles.featuredPlayPill}>
                        <Ionicons name="play" size={12} color="#FFFFFF" />
                        <Text style={styles.featuredPlayText}>Play Now</Text>
                      </Pressable>
                    </View>
                  </View>
                </Pressable>
              </View>
            );
          })}
        </ScrollView>

        {/* Apple Music Style Ranked Top Songs Columns */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Top Songs</Text>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={AppleColors.textSecondary}
            />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chartsScroll}>
            {chartColumns.map((col, colIndex) => (
              <View
                key={`chart-col-${colIndex}`}
                style={[styles.chartColumn, { width: chartColumnWidth }]}>
                {col.map((track, rowIndex) => {
                  const rank = colIndex * 3 + rowIndex + 1;
                  const active = currentTrack.id === track.id;

                  return (
                    <Pressable
                      key={track.id}
                      onPress={() => selectTrack(track, 'Top Songs', topSongs)}
                      style={({ pressed }) => [
                        styles.chartRow,
                        pressed && styles.rowPressed,
                      ]}>
                      <Artwork cover={track.cover} size={48} borderRadius={6} />
                      <View
                        style={[
                          styles.chartMeta,
                          rowIndex < col.length - 1 && styles.chartMetaBorder,
                        ]}>
                        <Text
                          style={[
                            styles.rankNum,
                            active && { color: AppleColors.accentBright },
                          ]}>
                          {rank}
                        </Text>
                        <View style={styles.chartTextCol}>
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.chartSongTitle,
                              active && { color: AppleColors.accentBright },
                            ]}>
                            {track.title}
                          </Text>
                          <Text numberOfLines={1} style={styles.chartArtist}>
                            {track.artist}
                          </Text>
                        </View>
                        <Ionicons
                          name={active && isPlaying ? 'stats-chart' : 'ellipsis-horizontal'}
                          size={18}
                          color={
                            active && isPlaying
                              ? AppleColors.accentBright
                              : AppleColors.textSecondary
                          }
                        />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </ScrollView>
        </View>

        {/* Browse by Mood */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitleStandalone}>Browse by Mood</Text>
          <View style={styles.moodGrid}>
            {BROWSE_CATEGORIES.slice(0, 6).map((cat) => (
              <Pressable
                key={cat.id}
                onPress={() => router.push('/search')}
                style={({ pressed }) => [
                  styles.moodTile,
                  pressed && styles.pressedCard,
                ]}>
                <LinearGradient
                  colors={cat.tileColors}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
                <Text numberOfLines={1} style={styles.moodTitle}>
                  {cat.title}
                </Text>
                <Ionicons
                  name={cat.iconName ?? 'musical-notes'}
                  size={20}
                  color="rgba(255,255,255,0.85)"
                />
              </Pressable>
            ))}
          </View>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 14,
  },
  largeTitle: {
    color: AppleColors.textPrimary,
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  appleTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: AppleColors.surface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: AppleColors.borderSubtle,
  },
  appleTagText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  featuredRow: {
    paddingHorizontal: 18,
    gap: 14,
  },
  featuredWrapper: {
    width: 306,
    gap: 2,
  },
  featuredEyebrow: {
    color: AppleColors.textSecondary,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  featuredHeadline: {
    color: AppleColors.textPrimary,
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  featuredSubhead: {
    color: AppleColors.textSecondary,
    fontSize: 15,
    marginBottom: 8,
  },
  featuredCard: {
    height: 176,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: AppleColors.borderSubtle,
  },
  pressedCard: {
    opacity: 0.82,
    transform: [{ scale: 0.985 }],
  },
  featuredInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.22)',
  },
  featuredCaptionCol: {
    flex: 1,
    justifyContent: 'space-between',
    height: 118,
  },
  featuredDesc: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '600',
    lineHeight: 18,
  },
  featuredPlayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  featuredPlayText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  sectionBlock: {
    marginTop: 26,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 18,
    marginBottom: 10,
  },
  sectionTitle: {
    color: AppleColors.textPrimary,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  sectionTitleStandalone: {
    color: AppleColors.textPrimary,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
    paddingHorizontal: 18,
    marginBottom: 12,
  },
  chartsScroll: {
    paddingHorizontal: 18,
    gap: 16,
  },
  chartColumn: {
    gap: 2,
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowPressed: {
    opacity: 0.72,
  },
  chartMeta: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    gap: 10,
  },
  chartMetaBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: AppleColors.separator,
  },
  rankNum: {
    width: 18,
    color: AppleColors.textPrimary,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  chartTextCol: {
    flex: 1,
    gap: 2,
  },
  chartSongTitle: {
    color: AppleColors.textPrimary,
    fontSize: 15.5,
    fontWeight: '600',
  },
  chartArtist: {
    color: AppleColors.textSecondary,
    fontSize: 13,
  },
  moodGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 18,
    gap: 10,
  },
  moodTile: {
    width: '48.4%',
    height: 60,
    borderRadius: 12,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  moodTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
