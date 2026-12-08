import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Artwork } from '@/components/spotify/artwork';
import { LiquidGlassSurface } from '@/components/spotify/liquid-glass-surface';
import { GlassTokens, MINI_PLAYER_HEIGHT } from '@/constants/spotify-theme';
import { useAudioPlayer } from '@/hooks/useAudioPlayer';

export function MiniPlayer() {
  const {
    currentTrack,
    isPlaying,
    isBuffering,
    progressRatio,
    error,
    isTrackLiked,
    togglePlay,
    toggleLike,
    openNowPlaying,
  } = useAudioPlayer();

  const liked = isTrackLiked(currentTrack.id);

  return (
    <Pressable
      onPress={openNowPlaying}
      style={({ pressed }) => [
        styles.outerPressable,
        pressed && styles.pressedScale,
      ]}>
      <LiquidGlassSurface
        borderRadius={24}
        tintColor={GlassTokens.darkTint}
        accentTintColor={currentTrack.cover.accentColor}
        accentTintAlpha={0.26}
        interactive
        style={styles.wrapper}>
        <View style={styles.row}>
          <Artwork cover={currentTrack.cover} size={42} borderRadius={14} />

          <View style={styles.meta}>
            <Text numberOfLines={1} style={styles.title}>
              {currentTrack.title}
            </Text>
            <Text numberOfLines={1} style={[styles.artist, error ? styles.errorText : null]}>
              {error ? `${error}` : currentTrack.artist}
            </Text>
          </View>

          <View style={styles.actions}>
            <Pressable
              hitSlop={8}
              onPress={(e) => e.stopPropagation()}
              style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}>
              <MaterialCommunityIcons
                name="speaker"
                size={19}
                color="rgba(255,255,255,0.76)"
              />
            </Pressable>

            <Pressable
              hitSlop={8}
              onPress={(e) => {
                e.stopPropagation();
                toggleLike(currentTrack.id);
              }}
              style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}>
              <Ionicons
                name={liked ? 'checkmark-circle' : 'add-circle-outline'}
                size={23}
                color={liked ? '#FFFFFF' : 'rgba(255,255,255,0.82)'}
              />
            </Pressable>

            <Pressable
              hitSlop={8}
              onPress={(e) => {
                e.stopPropagation();
                togglePlay();
              }}
              style={({ pressed }) => [
                styles.playGlassBtn,
                pressed && styles.playGlassBtnPressed,
              ]}>
              {isBuffering ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : error ? (
                <Ionicons name="alert-circle-outline" size={22} color="#FCA5A5" />
              ) : (
                <Ionicons
                  name={isPlaying ? 'pause' : 'play'}
                  size={20}
                  color="#FFFFFF"
                  style={!isPlaying ? styles.playOffset : undefined}
                />
              )}
            </Pressable>
          </View>
        </View>

        {/* Inset glass progress pill */}
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${Math.round(progressRatio * 100)}%` },
            ]}
          />
        </View>
      </LiquidGlassSurface>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outerPressable: {
    marginHorizontal: 10,
  },
  pressedScale: {
    opacity: 0.94,
    transform: [{ scale: 0.99 }],
  },
  wrapper: {
    height: MINI_PLAYER_HEIGHT,
    justifyContent: 'space-between',
    paddingTop: 5,
    paddingBottom: 5,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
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
    letterSpacing: -0.15,
  },
  artist: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
  errorText: {
    color: '#FCA5A5',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  playGlassBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playGlassBtnPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.26)',
  },
  playOffset: {
    marginLeft: 2,
  },
  progressTrack: {
    height: 2.5,
    marginHorizontal: 18,
    marginTop: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderRadius: 2,
  },
});
