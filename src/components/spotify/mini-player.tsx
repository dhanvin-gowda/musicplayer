import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Artwork } from '@/components/spotify/artwork';
import { MINI_PLAYER_HEIGHT, SpotifyColors } from '@/constants/spotify-theme';
import { usePlayerUI } from '@/context/player-ui-context';

export function MiniPlayer() {
  const {
    currentTrack,
    isPlaying,
    isBuffering,
    progressRatio,
    isTrackLiked,
    togglePlay,
    toggleLike,
    openNowPlaying,
  } = usePlayerUI();

  const liked = isTrackLiked(currentTrack.id);

  return (
    <Pressable
      onPress={openNowPlaying}
      style={[
        styles.wrapper,
        { backgroundColor: currentTrack.cover.accentColor },
      ]}>
      {/* Darkening tint overlay for Spotify-like contrast */}
      <View style={styles.tintOverlay} />

      <View style={styles.row}>
        <Artwork cover={currentTrack.cover} size={40} borderRadius={4} />

        <View style={styles.meta}>
          <Text numberOfLines={1} style={styles.title}>
            {currentTrack.title}
          </Text>
          <Text numberOfLines={1} style={styles.artist}>
            {currentTrack.artist}
          </Text>
        </View>

        <View style={styles.actions}>
          <Pressable hitSlop={8} onPress={(e) => e.stopPropagation()} style={styles.iconBtn}>
            <MaterialCommunityIcons
              name="speaker"
              size={20}
              color="rgba(255,255,255,0.8)"
            />
          </Pressable>

          <Pressable
            hitSlop={8}
            onPress={(e) => {
              e.stopPropagation();
              toggleLike(currentTrack.id);
            }}
            style={styles.iconBtn}>
            <Ionicons
              name={liked ? 'checkmark-circle' : 'add-circle-outline'}
              size={24}
              color={liked ? SpotifyColors.greenBright : '#FFFFFF'}
            />
          </Pressable>

          <Pressable
            hitSlop={8}
            onPress={(e) => {
              e.stopPropagation();
              togglePlay();
            }}
            style={styles.iconBtn}>
            {isBuffering ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons
                name={isPlaying ? 'pause' : 'play'}
                size={24}
                color="#FFFFFF"
              />
            )}
          </Pressable>
        </View>
      </View>

      {/* Thin progress track pinned at the bottom */}
      <View style={styles.progressTrack}>
        <View
          style={[
            styles.progressFill,
            { width: `${Math.round(progressRatio * 100)}%` },
          ]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    height: MINI_PLAYER_HEIGHT,
    marginHorizontal: 8,
    marginBottom: 4,
    borderRadius: 6,
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  tintOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(12, 12, 12, 0.42)',
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    gap: 10,
  },
  meta: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  artist: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 2,
    marginHorizontal: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
    borderRadius: 1,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 1,
  },
});
