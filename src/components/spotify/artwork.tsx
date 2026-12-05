import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { CoverConfig } from '@/data/mock-spotify';

interface ArtworkProps {
  cover: CoverConfig;
  size: number;
  rounded?: boolean;
  borderRadius?: number;
  imageUrl?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * 100% offline-safe stylized gradient + vector cover artwork matching Spotify's
 * Liked Songs, Daily Mixes, Top Charts, Podcasts, and Album covers.
 * Optionally layers a remote image on top when `imageUrl` or `cover.imageUrl` is present.
 */
export function Artwork({
  cover,
  size,
  rounded = false,
  borderRadius,
  imageUrl,
  style,
}: ArtworkProps) {
  const radius = rounded ? size / 2 : (borderRadius ?? (size >= 140 ? 8 : 4));
  const isCompact = size < 72;
  const iconSize = Math.round(size * (cover.variant === 'liked' || cover.variant === 'episodes' ? 0.42 : 0.34));
  const resolvedUri = imageUrl ?? cover.imageUrl;

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: radius,
        },
        style,
      ]}>
      <LinearGradient
        colors={cover.colors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Subtle decorative vinyl / light geometry */}
      <View
        style={[
          styles.glowCircle,
          {
            width: size * 0.92,
            height: size * 0.92,
            borderRadius: size * 0.46,
            top: -size * 0.32,
            right: -size * 0.28,
          },
        ]}
      />
      {cover.variant === 'album' || cover.variant === 'chart' ? (
        <View
          style={[
            styles.innerRing,
            {
              width: size * 0.68,
              height: size * 0.68,
              borderRadius: size * 0.34,
            },
          ]}
        />
      ) : null}

      {cover.variant === 'liked' ? (
        <Ionicons name="heart" size={iconSize} color="#FFFFFF" />
      ) : cover.variant === 'episodes' ? (
        <Ionicons name="bookmark" size={iconSize} color="#1ED760" />
      ) : cover.variant === 'mix' && !isCompact ? (
        <View style={styles.mixContent}>
          <View style={styles.mixHeader}>
            <View style={styles.spotifyDot} />
            {cover.subLabel ? (
              <Text style={[styles.mixNumber, { fontSize: Math.max(12, size * 0.11) }]}>
                {cover.subLabel}
              </Text>
            ) : null}
          </View>
          <View style={styles.mixCenter}>
            <Text
              numberOfLines={2}
              style={[
                styles.mixTitle,
                {
                  fontSize: Math.max(13, size * 0.14),
                  lineHeight: Math.max(16, size * 0.165),
                },
              ]}>
              {cover.label}
            </Text>
          </View>
          <View style={styles.mixStripe} />
        </View>
      ) : cover.variant === 'chart' && !isCompact ? (
        <View style={styles.chartContent}>
          <Text style={[styles.chartTitle, { fontSize: Math.max(15, size * 0.17) }]}>
            {cover.label}
          </Text>
          <View style={styles.chartDivider} />
          {cover.subLabel ? (
            <Text style={[styles.chartSubtitle, { fontSize: Math.max(9, size * 0.085) }]}>
              {cover.subLabel}
            </Text>
          ) : null}
        </View>
      ) : cover.variant === 'artist' ? (
        <View style={styles.centerContent}>
          {cover.label && !isCompact ? (
            <Text style={[styles.artistMonogram, { fontSize: size * 0.28 }]}>{cover.label}</Text>
          ) : (
            <Ionicons name={cover.iconName ?? 'person'} size={iconSize} color="rgba(255,255,255,0.9)" />
          )}
        </View>
      ) : (
        <View style={styles.centerContent}>
          <Ionicons
            name={cover.iconName ?? 'musical-notes'}
            size={iconSize}
            color="rgba(255,255,255,0.88)"
          />
          {!isCompact && cover.label ? (
            <Text
              numberOfLines={2}
              style={[
                styles.albumLabel,
                {
                  fontSize: Math.max(10, size * 0.095),
                  marginTop: Math.max(4, size * 0.04),
                },
              ]}>
              {cover.label}
            </Text>
          ) : null}
        </View>
      )}

      {resolvedUri ? (
        <Image
          source={{ uri: resolvedUri }}
          contentFit="cover"
          transition={150}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#242424',
  },
  glowCircle: {
    position: 'absolute',
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
  },
  innerRing: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  centerContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  albumLabel: {
    color: 'rgba(255,255,255,0.92)',
    fontWeight: '800',
    letterSpacing: 1.4,
    textAlign: 'center',
  },
  artistMonogram: {
    color: '#FFFFFF',
    fontWeight: '800',
    letterSpacing: 1,
  },
  mixContent: {
    width: '100%',
    height: '100%',
    padding: '10%',
    justifyContent: 'space-between',
  },
  mixHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  spotifyDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#1ED760',
  },
  mixNumber: {
    color: 'rgba(255,255,255,0.9)',
    fontWeight: '800',
  },
  mixCenter: {
    justifyContent: 'center',
  },
  mixTitle: {
    color: '#FFFFFF',
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  mixStripe: {
    height: 4,
    width: '55%',
    borderRadius: 2,
    backgroundColor: '#1ED760',
  },
  chartContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  chartTitle: {
    color: '#FFFFFF',
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  chartDivider: {
    width: 28,
    height: 2,
    backgroundColor: 'rgba(255,255,255,0.7)',
    marginVertical: 5,
  },
  chartSubtitle: {
    color: 'rgba(255,255,255,0.9)',
    fontWeight: '700',
    letterSpacing: 2,
  },
});
