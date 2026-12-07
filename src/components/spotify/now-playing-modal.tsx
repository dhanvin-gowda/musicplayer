import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Artwork } from '@/components/spotify/artwork';
import { SpotifyColors } from '@/constants/spotify-theme';
import { usePlayerUI } from '@/context/player-ui-context';

function formatSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

export function NowPlayingModal() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [barWidth, setBarWidth] = useState(1);

  const {
    currentTrack,
    currentSourceTitle,
    isPlaying,
    isBuffering,
    elapsedSec,
    totalSec,
    progressRatio,
    shuffle,
    repeatMode,
    isNowPlayingOpen,
    isTrackLiked,
    togglePlay,
    toggleLike,
    toggleShuffle,
    cycleRepeat,
    setProgressRatio,
    skipNext,
    skipPrevious,
    closeNowPlaying,
  } = usePlayerUI();

  const liked = isTrackLiked(currentTrack.id);
  const artworkSize = Math.min(width - 48, 380);
  const remainingSec = Math.max(0, totalSec - elapsedSec);

  return (
    <Modal
      visible={isNowPlayingOpen}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={closeNowPlaying}>
      <View style={styles.root}>
        <LinearGradient
          colors={[currentTrack.cover.accentColor, '#191414', '#0E0E0E']}
          locations={[0, 0.58, 1]}
          style={StyleSheet.absoluteFill}
        />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: Math.max(insets.top, 16) + 4,
              paddingBottom: Math.max(insets.bottom, 24) + 16,
            },
          ]}>
          {/* Top header */}
          <View style={styles.header}>
            <Pressable hitSlop={12} onPress={closeNowPlaying} style={styles.headerBtn}>
              <Ionicons name="chevron-down" size={26} color="#FFFFFF" />
            </Pressable>

            <View style={styles.headerCenter}>
              <Text style={styles.playingFromLabel}>PLAYING FROM PLAYLIST</Text>
              <Text numberOfLines={1} style={styles.sourceTitle}>
                {currentSourceTitle}
              </Text>
            </View>

            <Pressable hitSlop={12} style={styles.headerBtn}>
              <Ionicons name="ellipsis-horizontal" size={22} color="#FFFFFF" />
            </Pressable>
          </View>

          {/* Large Artwork */}
          <View style={styles.artworkWrap}>
            <View style={styles.artworkShadow}>
              <Artwork cover={currentTrack.cover} size={artworkSize} borderRadius={8} />
            </View>
          </View>

          {/* Song Metadata & Liked button */}
          <View style={styles.metaRow}>
            <View style={styles.metaText}>
              <Text numberOfLines={1} style={styles.trackTitle}>
                {currentTrack.title}
              </Text>
              <Text numberOfLines={1} style={styles.artistName}>
                {currentTrack.artist}
              </Text>
            </View>

            <Pressable hitSlop={10} onPress={() => toggleLike(currentTrack.id)}>
              <Ionicons
                name={liked ? 'checkmark-circle' : 'add-circle-outline'}
                size={30}
                color={liked ? SpotifyColors.greenBright : '#FFFFFF'}
              />
            </Pressable>
          </View>

          {/* Interactive Scrubber */}
          <View style={styles.scrubberSection}>
            <Pressable
              onLayout={(e) => setBarWidth(Math.max(1, e.nativeEvent.layout.width))}
              onPress={(e) => {
                const ratio = e.nativeEvent.locationX / barWidth;
                setProgressRatio(ratio);
              }}
              style={styles.scrubberHitArea}>
              <View style={styles.scrubberTrack}>
                <View
                  style={[
                    styles.scrubberFill,
                    { width: `${Math.round(progressRatio * 100)}%` },
                  ]}
                />
                <View
                  style={[
                    styles.scrubberThumb,
                    { left: `${Math.round(progressRatio * 100)}%` },
                  ]}
                />
              </View>
            </Pressable>

            <View style={styles.timeRow}>
              <Text style={styles.timeText}>{formatSeconds(elapsedSec)}</Text>
              <Text style={styles.timeText}>-{formatSeconds(remainingSec)}</Text>
            </View>
          </View>

          {/* Playback Controls */}
          <View style={styles.controlsRow}>
            <Pressable hitSlop={10} onPress={toggleShuffle} style={styles.controlSideBtn}>
              <Ionicons
                name="shuffle"
                size={24}
                color={shuffle ? SpotifyColors.greenBright : '#FFFFFF'}
              />
              {shuffle ? <View style={styles.activeDot} /> : null}
            </Pressable>

            <Pressable hitSlop={10} onPress={skipPrevious} style={styles.controlBtn}>
              <Ionicons name="play-skip-back" size={32} color="#FFFFFF" />
            </Pressable>

            <Pressable onPress={togglePlay} style={styles.playCircle}>
              {isBuffering ? (
                <ActivityIndicator size="small" color="#000000" />
              ) : (
                <Ionicons
                  name={isPlaying ? 'pause' : 'play'}
                  size={30}
                  color="#000000"
                  style={!isPlaying ? styles.playIconOffset : undefined}
                />
              )}
            </Pressable>

            <Pressable hitSlop={10} onPress={skipNext} style={styles.controlBtn}>
              <Ionicons name="play-skip-forward" size={32} color="#FFFFFF" />
            </Pressable>

            <Pressable hitSlop={10} onPress={cycleRepeat} style={styles.controlSideBtn}>
              <Ionicons
                name="repeat"
                size={24}
                color={repeatMode !== 'off' ? SpotifyColors.greenBright : '#FFFFFF'}
              />
              {repeatMode === 'one' ? (
                <Text style={styles.repeatOneTag}>1</Text>
              ) : repeatMode === 'all' ? (
                <View style={styles.activeDot} />
              ) : null}
            </Pressable>
          </View>

          {/* Utility Footer */}
          <View style={styles.utilityRow}>
            <Pressable hitSlop={10} style={styles.utilityBtn}>
              <MaterialCommunityIcons
                name="speaker-wireless"
                size={20}
                color="rgba(255,255,255,0.85)"
              />
            </Pressable>

            <View style={styles.utilityRight}>
              <Pressable hitSlop={10} style={styles.utilityBtn}>
                <Ionicons name="share-outline" size={20} color="rgba(255,255,255,0.85)" />
              </Pressable>
              <Pressable hitSlop={10} style={styles.utilityBtn}>
                <MaterialCommunityIcons
                  name="playlist-play"
                  size={24}
                  color="rgba(255,255,255,0.85)"
                />
              </Pressable>
            </View>
          </View>

          {/* Spotify Lyrics Preview Card */}
          <View
            style={[
              styles.lyricsCard,
              { backgroundColor: currentTrack.cover.accentColor },
            ]}>
            <View style={styles.lyricsHeader}>
              <Text style={styles.lyricsHeading}>Lyrics</Text>
              <View style={styles.lyricsPill}>
                <Ionicons name="expand-outline" size={14} color="#FFFFFF" />
              </View>
            </View>
            <View style={styles.lyricsLines}>
              {currentTrack.lyricsPreview.map((line, i) => (
                <Text
                  key={line}
                  style={[
                    styles.lyricLine,
                    i === 0 ? styles.lyricActive : styles.lyricDim,
                  ]}>
                  {line}
                </Text>
              ))}
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#121212',
  },
  scrollContent: {
    paddingHorizontal: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  headerBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  playingFromLabel: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  sourceTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  artworkWrap: {
    alignItems: 'center',
    marginBottom: 28,
  },
  artworkShadow: {
    borderRadius: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.45,
    shadowRadius: 20,
    elevation: 14,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    marginBottom: 16,
  },
  metaText: {
    flex: 1,
  },
  trackTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  artistName: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 16,
    fontWeight: '500',
    marginTop: 3,
  },
  scrubberSection: {
    marginBottom: 16,
  },
  scrubberHitArea: {
    paddingVertical: 10,
  },
  scrubberTrack: {
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.24)',
    borderRadius: 2,
    justifyContent: 'center',
  },
  scrubberFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 2,
  },
  scrubberThumb: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    marginLeft: -6,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  timeText: {
    color: 'rgba(255,255,255,0.68)',
    fontSize: 11.5,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  controlSideBtn: {
    width: 36,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playIconOffset: {
    marginLeft: 3,
  },
  activeDot: {
    position: 'absolute',
    bottom: 2,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: SpotifyColors.greenBright,
  },
  repeatOneTag: {
    position: 'absolute',
    bottom: 0,
    color: SpotifyColors.greenBright,
    fontSize: 9,
    fontWeight: '900',
  },
  utilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  utilityRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  utilityBtn: {
    padding: 4,
  },
  lyricsCard: {
    borderRadius: 12,
    padding: 16,
    overflow: 'hidden',
  },
  lyricsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  lyricsHeading: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  lyricsPill: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lyricsLines: {
    gap: 8,
  },
  lyricLine: {
    fontSize: 19,
    fontWeight: '800',
    lineHeight: 26,
  },
  lyricActive: {
    color: '#FFFFFF',
  },
  lyricDim: {
    color: 'rgba(0,0,0,0.65)',
  },
});
