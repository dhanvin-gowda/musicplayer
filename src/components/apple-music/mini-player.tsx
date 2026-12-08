import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Artwork } from '@/components/apple-music/artwork';
import { LiquidGlassSurface } from '@/components/apple-music/liquid-glass-surface';
import {
  AppleColors,
  GlassTokens,
  MINI_PLAYER_HEIGHT,
} from '@/constants/apple-music-theme';
import { useAudioPlayer } from '@/hooks/useAudioPlayer';

export function MiniPlayer() {
  const {
    currentTrack,
    isPlaying,
    isBuffering,
    progressRatio,
    openNowPlaying,
    togglePlay,
    skipNext,
  } = useAudioPlayer();

  return (
    <Pressable onPress={openNowPlaying} style={styles.outerWrap}>
      <LiquidGlassSurface
        borderRadius={20}
        variant="regular"
        interactive
        tintColor={GlassTokens.darkTint}
        style={styles.glassBar}
        contentStyle={styles.glassContent}>
        <View style={styles.mainRow}>
          <View style={styles.artShadow}>
            <Artwork cover={currentTrack.cover} size={40} borderRadius={8} />
          </View>

          <View style={styles.meta}>
            <Text numberOfLines={1} style={styles.title}>
              {currentTrack.title}
            </Text>
            <Text numberOfLines={1} style={styles.artist}>
              {isBuffering ? 'Loading...' : currentTrack.artist}
            </Text>
          </View>

          <View style={styles.controls}>
            <Pressable
              hitSlop={10}
              onPress={(e) => {
                e.stopPropagation();
                togglePlay();
              }}
              style={({ pressed }) => [styles.controlBtn, pressed && styles.controlPressed]}>
              {isBuffering ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons
                  name={isPlaying ? 'pause' : 'play'}
                  size={22}
                  color="#FFFFFF"
                />
              )}
            </Pressable>

            <Pressable
              hitSlop={10}
              onPress={(e) => {
                e.stopPropagation();
                skipNext();
              }}
              style={({ pressed }) => [styles.controlBtn, pressed && styles.controlPressed]}>
              <Ionicons name="play-forward" size={20} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>

        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${Math.max(0, Math.min(100, progressRatio * 100))}%` },
            ]}
          />
        </View>
      </LiquidGlassSurface>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    height: MINI_PLAYER_HEIGHT,
  },
  glassBar: {
    height: MINI_PLAYER_HEIGHT,
    shadowColor: '#000000',
    shadowOpacity: 0.42,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  glassContent: {
    height: MINI_PLAYER_HEIGHT,
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingTop: 7,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  artShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  meta: {
    flex: 1,
    justifyContent: 'center',
    gap: 1,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  artist: {
    color: AppleColors.textSecondary,
    fontSize: 12,
    fontWeight: '400',
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  controlBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  progressTrack: {
    height: 2,
    borderRadius: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    overflow: 'hidden',
    marginBottom: 2,
    marginHorizontal: 2,
  },
  progressFill: {
    height: '100%',
    backgroundColor: AppleColors.accentBright,
  },
});
