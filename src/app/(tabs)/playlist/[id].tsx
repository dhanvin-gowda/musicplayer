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

import { Artwork } from '@/components/apple-music/artwork';
import { LiquidGlassSurface } from '@/components/apple-music/liquid-glass-surface';
import { TrackRow } from '@/components/apple-music/track-row';
import {
  AppleColors,
  BOTTOM_OVERLAY_HEIGHT,
} from '@/constants/apple-music-theme';
import {
  getTrackById,
  MOCK_COLLECTIONS,
} from '@/data/mock-spotify';
import { useAudioPlayer } from '@/hooks/useAudioPlayer';

export default function AppleMusicPlaylistDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    currentTrack,
    isPlaying,
    shuffle,
    savedSongs,
    isTrackLiked,
    toggleSaveTrack,
    playStoredLibrarySong,
    selectTrack,
    togglePlay,
    toggleShuffle,
  } = useAudioPlayer();

  const [isSaved, setIsSaved] = useState(false);

  const collection = useMemo(() => {
    if (id && MOCK_COLLECTIONS[id]) {
      return MOCK_COLLECTIONS[id];
    }
    return MOCK_COLLECTIONS['daily-mix-1'];
  }, [id]);

  const isLikedPlaylist = collection.id === 'liked';
  const tracks = useMemo(() => {
    if (isLikedPlaylist) {
      return savedSongs;
    }
    return collection.trackIds.map((trackId) => getTrackById(trackId));
  }, [collection, isLikedPlaylist, savedSongs]);

  const isCollectionActive = tracks.some((t) => t.id === currentTrack.id);
  const isAlbum = collection.kind === 'album';
  const isArtist = collection.kind === 'artist';

  const handlePlayPress = () => {
    if (isCollectionActive) {
      togglePlay();
    } else if (tracks.length > 0) {
      selectTrack(tracks[0], collection.title, tracks);
    }
  };

  const handleShufflePress = () => {
    if (!shuffle) {
      toggleShuffle();
    }
    if (tracks.length > 0) {
      const randomIndex = Math.floor(Math.random() * tracks.length);
      selectTrack(tracks[randomIndex], collection.title, tracks);
    }
  };

  return (
    <View style={styles.root}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: BOTTOM_OVERLAY_HEIGHT + insets.bottom + 24,
        }}>
        {/* Top Ambient Header */}
        <LinearGradient
          colors={[collection.cover.accentColor, '#17171B', AppleColors.background]}
          locations={[0, 0.56, 1]}
          style={[
            styles.heroSection,
            { paddingTop: Math.max(insets.top, 14) + 6 },
          ]}>
          {/* Top Navigation Actions */}
          <View style={styles.navBar}>
            <Pressable hitSlop={10} onPress={() => router.back()}>
              <LiquidGlassSurface
                borderRadius={18}
                variant="clear"
                interactive
                style={styles.navCircle}
                contentStyle={styles.navCircleContent}>
                <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
              </LiquidGlassSurface>
            </Pressable>

            <View style={styles.navRightGroup}>
              <Pressable hitSlop={10} onPress={() => setIsSaved((prev) => !prev)}>
                <LiquidGlassSurface
                  borderRadius={18}
                  variant="clear"
                  interactive
                  style={styles.navCircle}
                  contentStyle={styles.navCircleContent}>
                  <Ionicons
                    name={isSaved ? 'checkmark' : 'add'}
                    size={21}
                    color={isSaved ? AppleColors.accentBright : '#FFFFFF'}
                  />
                </LiquidGlassSurface>
              </Pressable>

              <Pressable hitSlop={10} onPress={handlePlayPress}>
                <LiquidGlassSurface
                  borderRadius={18}
                  variant="clear"
                  interactive
                  style={styles.navCircle}
                  contentStyle={styles.navCircleContent}>
                  <Ionicons name="ellipsis-horizontal" size={18} color="#FFFFFF" />
                </LiquidGlassSurface>
              </Pressable>
            </View>
          </View>

          {/* Centered Hero Artwork */}
          <View style={styles.coverWrap}>
            <View style={styles.coverShadow}>
              <Artwork
                cover={collection.cover}
                size={236}
                rounded={isArtist}
                borderRadius={isArtist ? 118 : 12}
              />
            </View>
          </View>

          {/* Centered Apple Music Metadata */}
          <View style={styles.centeredMeta}>
            <Text style={styles.title}>{collection.title}</Text>
            <Text style={styles.creatorLink}>{collection.creator}</Text>
            <Text style={styles.metaEyebrow}>
              {(collection.genre ?? collection.kind).toUpperCase()} • {collection.year ?? '2026'}
            </Text>
          </View>

          {/* Split Play & Shuffle Pills */}
          <View style={styles.splitActions}>
            <Pressable
              onPress={handlePlayPress}
              style={({ pressed }) => [
                styles.actionPill,
                pressed && styles.actionPillPressed,
              ]}>
              <Ionicons
                name={isCollectionActive && isPlaying ? 'pause' : 'play'}
                size={18}
                color={AppleColors.accentBright}
              />
              <Text style={styles.actionPillText}>
                {isCollectionActive && isPlaying ? 'Pause' : 'Play'}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleShufflePress}
              style={({ pressed }) => [
                styles.actionPill,
                pressed && styles.actionPillPressed,
              ]}>
              <Ionicons
                name="shuffle"
                size={19}
                color={AppleColors.accentBright}
              />
              <Text style={styles.actionPillText}>Shuffle</Text>
            </Pressable>
          </View>

          <Text style={styles.description}>{collection.description}</Text>
        </LinearGradient>

        {/* Track List */}
        <View style={styles.trackList}>
          {tracks.map((track, idx) => (
            <TrackRow
              key={`${collection.id}-${track.id}-${idx}`}
              track={track}
              trackNumber={isAlbum ? idx + 1 : undefined}
              showArtwork={!isAlbum}
              isActive={track.id === currentTrack.id}
              isPlaying={isPlaying && track.id === currentTrack.id}
              isSaved={isTrackLiked(track.id)}
              onSavePress={() => void toggleSaveTrack(track)}
              onPress={() => {
                if (isLikedPlaylist) {
                  void playStoredLibrarySong(track, tracks);
                } else {
                  selectTrack(track, collection.title, tracks);
                }
              }}
            />
          ))}
        </View>

        <View style={styles.footerMeta}>
          <Text style={styles.footerText}>
            {tracks.length} Songs • {collection.runtimeLabel}
          </Text>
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
  heroSection: {
    paddingHorizontal: 18,
    paddingBottom: 16,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  navRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  navCircle: {
    width: 36,
    height: 36,
  },
  navCircleContent: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverWrap: {
    alignItems: 'center',
    marginBottom: 18,
  },
  coverShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.52,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 14 },
    elevation: 16,
  },
  centeredMeta: {
    alignItems: 'center',
    gap: 4,
  },
  title: {
    color: AppleColors.textPrimary,
    fontSize: 23,
    fontWeight: '800',
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  creatorLink: {
    color: AppleColors.accentBright,
    fontSize: 18,
    fontWeight: '500',
    textAlign: 'center',
  },
  metaEyebrow: {
    color: AppleColors.textSecondary,
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginTop: 2,
  },
  splitActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 18,
  },
  actionPill: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: AppleColors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: AppleColors.borderSubtle,
  },
  actionPillPressed: {
    opacity: 0.72,
    transform: [{ scale: 0.985 }],
  },
  actionPillText: {
    color: AppleColors.accentBright,
    fontSize: 16,
    fontWeight: '700',
  },
  description: {
    color: AppleColors.textSecondary,
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 14,
    paddingHorizontal: 8,
  },
  trackList: {
    marginTop: 6,
  },
  footerMeta: {
    paddingHorizontal: 18,
    paddingTop: 18,
  },
  footerText: {
    color: AppleColors.textMuted,
    fontSize: 13,
    fontWeight: '500',
  },
});
