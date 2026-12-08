import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Artwork } from '@/components/apple-music/artwork';
import { AppleColors } from '@/constants/apple-music-theme';
import type { SpotifyTrack } from '@/data/mock-spotify';

interface TrackRowProps {
  track: SpotifyTrack;
  isActive?: boolean;
  isPlaying?: boolean;
  isSaved?: boolean;
  showArtwork?: boolean;
  trackNumber?: number;
  showDivider?: boolean;
  onPress: () => void;
  onSavePress?: () => void;
  onMorePress?: () => void;
}

/**
 * Apple Music style track row with rounded artwork (or index number),
 * inset hairline divider, crimson active state, and horizontal ellipsis trigger.
 */
export function TrackRow({
  track,
  isActive = false,
  isPlaying = false,
  isSaved = false,
  showArtwork = true,
  trackNumber,
  showDivider = true,
  onPress,
  onSavePress,
  onMorePress,
}: TrackRowProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.outer, pressed && styles.rowPressed]}>
      <View style={styles.row}>
        {trackNumber != null ? (
          <View style={styles.numberCol}>
            {isActive ? (
              <Ionicons
                name={isPlaying ? 'stats-chart' : 'volume-high'}
                size={15}
                color={AppleColors.accent}
              />
            ) : (
              <Text style={styles.trackNumber}>{trackNumber}</Text>
            )}
          </View>
        ) : null}

        {showArtwork ? (
          <View style={styles.artWrap}>
            <Artwork cover={track.cover} size={48} borderRadius={6} />
            {isActive ? (
              <View style={styles.activeArtOverlay}>
                <Ionicons
                  name={isPlaying ? 'stats-chart' : 'play'}
                  size={16}
                  color="#FFFFFF"
                />
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={[styles.meta, showDivider && styles.metaBorder]}>
          <View style={styles.metaTextCol}>
            <View style={styles.titleRow}>
              <Text
                numberOfLines={1}
                style={[styles.title, isActive && styles.titleActive]}>
                {track.title}
              </Text>
              {track.explicit ? (
                <View style={styles.explicitBadge}>
                  <Text style={styles.explicitText}>E</Text>
                </View>
              ) : null}
            </View>
            <Text numberOfLines={1} style={styles.artist}>
              {track.artist}
            </Text>
          </View>

          {onSavePress ? (
            <Pressable
              hitSlop={10}
              onPress={(e) => {
                e.stopPropagation();
                onSavePress();
              }}
              style={styles.moreBtn}>
              <Ionicons
                name={isSaved ? 'star' : 'star-outline'}
                size={18}
                color={isSaved ? AppleColors.accentBright : AppleColors.textSecondary}
              />
            </Pressable>
          ) : null}

          <Pressable
            hitSlop={10}
            onPress={onMorePress ?? onPress}
            style={styles.moreBtn}>
            <Ionicons
              name="ellipsis-horizontal"
              size={18}
              color={AppleColors.textSecondary}
            />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outer: {
    paddingLeft: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  numberCol: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackNumber: {
    color: AppleColors.textSecondary,
    fontSize: 15,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  artWrap: {
    position: 'relative',
    marginVertical: 7,
  },
  activeArtOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingRight: 16,
    gap: 8,
  },
  metaBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: AppleColors.separator,
  },
  metaTextCol: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    flexShrink: 1,
    color: AppleColors.textPrimary,
    fontSize: 16,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  titleActive: {
    color: AppleColors.accentBright,
    fontWeight: '600',
  },
  explicitBadge: {
    width: 14,
    height: 14,
    borderRadius: 3,
    backgroundColor: AppleColors.explicitBadgeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  explicitText: {
    color: AppleColors.explicitBadgeText,
    fontSize: 9,
    fontWeight: '800',
  },
  artist: {
    color: AppleColors.textSecondary,
    fontSize: 13.5,
  },
  moreBtn: {
    padding: 4,
  },
});
