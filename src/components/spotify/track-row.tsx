import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Artwork } from '@/components/spotify/artwork';
import { SpotifyColors } from '@/constants/spotify-theme';
import type { SpotifyTrack } from '@/data/mock-spotify';

interface TrackRowProps {
  track: SpotifyTrack;
  isActive?: boolean;
  showArtwork?: boolean;
  onPress: () => void;
}

export function TrackRow({ track, isActive = false, showArtwork = true, onPress }: TrackRowProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      {showArtwork ? <Artwork cover={track.cover} size={48} borderRadius={4} /> : null}

      <View style={styles.meta}>
        <Text
          numberOfLines={1}
          style={[styles.title, isActive && styles.titleActive]}>
          {track.title}
        </Text>
        <View style={styles.subtitleRow}>
          {track.explicit ? (
            <View style={styles.explicitBadge}>
              <Text style={styles.explicitText}>E</Text>
            </View>
          ) : null}
          <Text numberOfLines={1} style={styles.artist}>
            {track.artist}
          </Text>
        </View>
      </View>

      <Pressable hitSlop={10} onPress={onPress} style={styles.moreBtn}>
        <Ionicons
          name="ellipsis-vertical"
          size={18}
          color={SpotifyColors.textSecondary}
        />
      </Pressable>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    gap: 12,
  },
  rowPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  meta: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    color: SpotifyColors.textPrimary,
    fontSize: 15.5,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  titleActive: {
    color: SpotifyColors.greenBright,
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  explicitBadge: {
    backgroundColor: SpotifyColors.explicitBadgeBg,
    borderRadius: 2,
    paddingHorizontal: 4,
    paddingVertical: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  explicitText: {
    color: SpotifyColors.explicitBadgeText,
    fontSize: 9,
    fontWeight: '900',
    lineHeight: 11,
  },
  artist: {
    color: SpotifyColors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
    flexShrink: 1,
  },
  moreBtn: {
    padding: 6,
  },
});
