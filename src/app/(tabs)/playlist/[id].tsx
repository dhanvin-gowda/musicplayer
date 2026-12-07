import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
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
import { TrackRow } from '@/components/spotify/track-row';
import {
  BOTTOM_OVERLAY_HEIGHT,
  SpotifyColors,
} from '@/constants/spotify-theme';
import { usePlayerUI } from '@/context/player-ui-context';
import {
  getTrackById,
  MOCK_COLLECTIONS,
} from '@/data/mock-spotify';

export default function PlaylistDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    currentTrack,
    isPlaying,
    shuffle,
    selectTrack,
    togglePlay,
    toggleShuffle,
  } = usePlayerUI();

  const [isSaved, setIsSaved] = useState(false);

  const collection = useMemo(() => {
    if (id && MOCK_COLLECTIONS[id]) {
      return MOCK_COLLECTIONS[id];
    }
    return MOCK_COLLECTIONS['daily-mix-1'];
  }, [id]);

  const tracks = useMemo(
    () => collection.trackIds.map((trackId) => getTrackById(trackId)),
    [collection]
  );

  const isCollectionActive = tracks.some((t) => t.id === currentTrack.id);

  const handleMainPlayPress = () => {
    if (isCollectionActive) {
      togglePlay();
    } else if (tracks.length > 0) {
      selectTrack(tracks[0], collection.title, tracks);
    }
  };

  return (
    <View style={styles.root}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: BOTTOM_OVERLAY_HEIGHT + insets.bottom + 18,
        }}>
        {/* Top Gradient Header */}
        <LinearGradient
          colors={[collection.cover.accentColor, '#1A1A1A', SpotifyColors.background]}
          locations={[0, 0.58, 1]}
          style={[
            styles.heroSection,
            { paddingTop: Math.max(insets.top, 14) + 8 },
          ]}>
          <Pressable
            hitSlop={12}
            onPress={() => router.back()}
            style={styles.backBtn}>
            <Ionicons name="chevron-back" size={26} color="#FFFFFF" />
          </Pressable>

          <View style={styles.coverWrap}>
            <View style={styles.coverShadow}>
              <Artwork
                cover={collection.cover}
                size={220}
                rounded={collection.kind === 'artist'}
                borderRadius={collection.kind === 'artist' ? 110 : 6}
              />
            </View>
          </View>

          <Text style={styles.title}>{collection.title}</Text>
          <Text style={styles.description}>{collection.description}</Text>

          <View style={styles.creatorRow}>
            {collection.creatorBadge ? (
              <View style={styles.spotifyBadge}>
                <Ionicons name="musical-notes" size={12} color="#000000" />
              </View>
            ) : (
              <View style={styles.userBadge}>
                <Text style={styles.userBadgeText}>
                  {collection.creator.slice(0, 1).toUpperCase()}
                </Text>
              </View>
            )}
            <Text style={styles.creatorName}>{collection.creator}</Text>
          </View>

          <Text style={styles.stats}>
            {collection.savesLabel} • {collection.runtimeLabel}
          </Text>

          {/* Action Bar */}
          <View style={styles.actionRow}>
            <View style={styles.actionLeft}>
              <View style={styles.miniPreview}>
                <Artwork cover={collection.cover} size={32} borderRadius={4} />
              </View>

              <Pressable
                hitSlop={8}
                onPress={() => setIsSaved((prev) => !prev)}
                style={styles.actionIconBtn}>
                <Ionicons
                  name={isSaved ? 'checkmark-circle' : 'add-circle-outline'}
                  size={26}
                  color={isSaved ? SpotifyColors.greenBright : SpotifyColors.textSecondary}
                />
              </Pressable>

              <Pressable hitSlop={8} style={styles.actionIconBtn}>
                <Ionicons
                  name="arrow-down-circle-outline"
                  size={26}
                  color={SpotifyColors.textSecondary}
                />
              </Pressable>

              <Pressable hitSlop={8} style={styles.actionIconBtn}>
                <Ionicons
                  name="ellipsis-vertical"
                  size={20}
                  color={SpotifyColors.textSecondary}
                />
              </Pressable>
            </View>

            <View style={styles.actionRight}>
              <Pressable hitSlop={8} onPress={toggleShuffle} style={styles.shuffleBtn}>
                <Ionicons
                  name="shuffle"
                  size={24}
                  color={shuffle ? SpotifyColors.greenBright : SpotifyColors.textSecondary}
                />
                {shuffle ? <View style={styles.shuffleDot} /> : null}
              </Pressable>

              <Pressable onPress={handleMainPlayPress} style={styles.playButton}>
                <Ionicons
                  name={isCollectionActive && isPlaying ? 'pause' : 'play'}
                  size={24}
                  color="#000000"
                  style={!(isCollectionActive && isPlaying) ? styles.playOffset : undefined}
                />
              </Pressable>
            </View>
          </View>
        </LinearGradient>

        {/* Track List */}
        <View style={styles.trackList}>
          {tracks.map((track) => (
            <TrackRow
              key={track.id}
              track={track}
              isActive={currentTrack.id === track.id}
              onPress={() => selectTrack(track, collection.title, tracks)}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: SpotifyColors.background,
  },
  heroSection: {
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  coverWrap: {
    alignItems: 'center',
    marginBottom: 20,
  },
  coverShadow: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.48,
    shadowRadius: 18,
    elevation: 12,
  },
  title: {
    color: SpotifyColors.textPrimary,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  description: {
    color: SpotifyColors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 6,
  },
  creatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  spotifyBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: SpotifyColors.greenBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userBadgeText: {
    color: '#000000',
    fontSize: 11,
    fontWeight: '800',
  },
  creatorName: {
    color: SpotifyColors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  stats: {
    color: SpotifyColors.textSecondary,
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 8,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  actionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  miniPreview: {
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.45)',
    borderRadius: 6,
    padding: 2,
  },
  actionIconBtn: {
    padding: 2,
  },
  actionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  shuffleBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 36,
  },
  shuffleDot: {
    position: 'absolute',
    bottom: 1,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: SpotifyColors.greenBright,
  },
  playButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: SpotifyColors.greenBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playOffset: {
    marginLeft: 3,
  },
  trackList: {
    paddingTop: 4,
  },
});
