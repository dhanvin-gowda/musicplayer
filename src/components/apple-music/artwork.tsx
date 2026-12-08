import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppleColors } from '@/constants/apple-music-theme';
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
 * Apple Music artwork card with smooth corners, editorial gradient covers,
 * and remote thumbnail support when `imageUrl` or `cover.imageUrl` is present.
 */
export function Artwork({
  cover,
  size,
  rounded = false,
  borderRadius,
  imageUrl,
  style,
}: ArtworkProps) {
  const radius = rounded ? size / 2 : (borderRadius ?? (size >= 140 ? 10 : 6));
  const isCompact = size < 72;
  const iconSize = Math.round(
    size * (cover.variant === 'liked' || cover.variant === 'episodes' ? 0.42 : 0.34)
  );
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

      {/* Subtle Apple Music ambient radial glow */}
      <View
        style={[
          styles.glowCircle,
          {
            width: size * 0.95,
            height: size * 0.95,
            borderRadius: size * 0.475,
            top: -size * 0.3,
            right: -size * 0.25,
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
        <Ionicons name="star" size={iconSize} color="#FFFFFF" />
      ) : cover.variant === 'episodes' ? (
        <Ionicons name="mic" size={iconSize} color="#FFFFFF" />
      ) : cover.variant === 'mix' && !isCompact ? (
        <View style={styles.mixContent}>
          <View style={styles.mixHeader}>
            <View style={styles.appleBadgePill}>
              <Ionicons name="musical-note" size={Math.max(10, size * 0.08)} color="#FFFFFF" />
            </View>
            {cover.subLabel ? (
              <Text style={[styles.mixNumber, { fontSize: Math.max(11, size * 0.095) }]}>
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
                  fontSize: Math.max(13, size * 0.135),
                  lineHeight: Math.max(16, size * 0.16),
                },
              ]}>
              {cover.label}
            </Text>
          </View>
          <View style={styles.mixStripe} />
        </View>
      ) : cover.variant === 'chart' && !isCompact ? (
        <View style={styles.chartContent}>
          <Text style={[styles.chartTitle, { fontSize: Math.max(15, size * 0.165) }]}>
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
            color="rgba(255,255,255,0.9)"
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

      {/* Fine specular border for crisp Apple Music dark-mode cover separation */}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: radius,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: 'rgba(255,255,255,0.16)',
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppleColors.surface,
  },
  glowCircle: {
    position: 'absolute',
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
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
    color: 'rgba(255,255,255,0.95)',
    fontWeight: '800',
    letterSpacing: 1.2,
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
  appleBadgePill: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.20)',
  },
  mixNumber: {
    color: 'rgba(255,255,255,0.92)',
    fontWeight: '700',
  },
  mixCenter: {
    justifyContent: 'center',
  },
  mixTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  mixStripe: {
    height: 3,
    width: '42%',
    borderRadius: 2,
    backgroundColor: AppleColors.accentBright,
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
    backgroundColor: 'rgba(255,255,255,0.75)',
    marginVertical: 5,
  },
  chartSubtitle: {
    color: 'rgba(255,255,255,0.92)',
    fontWeight: '700',
    letterSpacing: 2,
  },
});
