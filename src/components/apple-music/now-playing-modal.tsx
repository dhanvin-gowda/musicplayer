import { Ionicons } from '@expo/vector-icons';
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

import { Artwork } from '@/components/apple-music/artwork';
import {
  LiquidGlassSurface,
  hexWithAlpha,
} from '@/components/apple-music/liquid-glass-surface';
import { TrackRow } from '@/components/apple-music/track-row';
import { AppleColors, GlassTokens } from '@/constants/apple-music-theme';
import { useAudioPlayer } from '@/hooks/useAudioPlayer';

type SheetMode = 'music' | 'lyrics' | 'queue';

function formatSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

function formatRemaining(elapsed: number, total: number): string {
  const remaining = Math.max(0, Math.floor(total - elapsed));
  return `-${formatSeconds(remaining)}`;
}

export function NowPlayingModal() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [barWidth, setBarWidth] = useState(1);
  const [volumeWidth, setVolumeWidth] = useState(1);
  const [mode, setMode] = useState<SheetMode>('music');

  const {
    currentTrack,
    currentSourceTitle,
    queue,
    isPlaying,
    isBuffering,
    elapsedSec,
    totalSec,
    progressRatio,
    volume,
    shuffle,
    repeatMode,
    isNowPlayingOpen,
    error,
    isTrackLiked,
    selectTrack,
    togglePlay,
    toggleLike,
    toggleShuffle,
    cycleRepeat,
    setProgressRatio,
    setVolume,
    skipNext,
    skipPrevious,
    closeNowPlaying,
    clearError,
  } = useAudioPlayer();

  const liked = isTrackLiked(currentTrack.id);
  const baseArtSize = Math.min(width - 56, 338);
  const artSize = isPlaying ? baseArtSize : Math.round(baseArtSize * 0.88);
  const primaryGlow = currentTrack.cover.colors[0] ?? '#FA243C';
  const secondaryGlow = currentTrack.cover.colors[1] ?? '#1C1C1E';

  const sourceQualityLabel = currentTrack.youtubeVideoId
    ? 'YOUTUBE AUDIO'
    : currentTrack.audioUrl
      ? 'JAMENDO STREAM'
      : 'LOSSLESS';

  const handleScrub = (locationX: number) => {
    const ratio = Math.max(0, Math.min(1, locationX / Math.max(barWidth, 1)));
    setProgressRatio(ratio);
  };

  const handleVolumeTouch = (locationX: number) => {
    const ratio = Math.max(0, Math.min(1, locationX / Math.max(volumeWidth, 1)));
    setVolume(ratio);
  };

  const toggleMode = (target: SheetMode) => {
    setMode((prev) => (prev === target ? 'music' : target));
  };

  return (
    <Modal
      visible={isNowPlayingOpen}
      animationType="slide"
      presentationStyle="overFullScreen"
      statusBarTranslucent
      onRequestClose={closeNowPlaying}>
      <LinearGradient
        colors={[primaryGlow, secondaryGlow, '#121216', '#050507']}
        locations={[0, 0.35, 0.72, 1]}
        style={styles.root}>
        {/* Ambient darkened scrim for authentic Apple Music readability */}
        <View style={styles.ambientScrim} />

        <View
          style={[
            styles.innerRoot,
            {
              paddingTop: Math.max(insets.top, 14) + 6,
              paddingBottom: Math.max(insets.bottom, 16) + 8,
            },
          ]}>
          {/* Top Grabber */}
          <Pressable hitSlop={16} onPress={closeNowPlaying} style={styles.grabberHit}>
            <View style={styles.grabberPill} />
          </Pressable>

          {/* Compact Header when in Lyrics or Queue mode */}
          {mode !== 'music' ? (
            <View style={styles.compactHeader}>
              <View style={styles.compactArtShadow}>
                <Artwork cover={currentTrack.cover} size={50} borderRadius={8} />
              </View>
              <View style={styles.compactMeta}>
                <Text numberOfLines={1} style={styles.compactTitle}>
                  {currentTrack.title}
                </Text>
                <Text numberOfLines={1} style={styles.compactArtist}>
                  {currentTrack.artist}
                </Text>
              </View>
              <Pressable
                hitSlop={10}
                onPress={() => toggleLike(currentTrack.id)}
                style={styles.compactCircleBtn}>
                <Ionicons
                  name={liked ? 'star' : 'star-outline'}
                  size={18}
                  color={liked ? AppleColors.accentBright : '#FFFFFF'}
                />
              </Pressable>
              <Pressable
                hitSlop={10}
                onPress={closeNowPlaying}
                style={styles.compactCircleBtn}>
                <Ionicons name="chevron-down" size={20} color="#FFFFFF" />
              </Pressable>
            </View>
          ) : null}

          {/* Mode Body */}
          {mode === 'music' ? (
            <View style={styles.musicBody}>
              {/* Artwork Showcase */}
              <View style={[styles.artworkStage, { height: baseArtSize + 10 }]}>
                <View
                  style={[
                    styles.artworkShadow,
                    {
                      width: artSize,
                      height: artSize,
                      borderRadius: 14,
                    },
                  ]}>
                  <Artwork cover={currentTrack.cover} size={artSize} borderRadius={14} />
                </View>
              </View>

              {/* Title & Actions */}
              <View style={styles.titleSection}>
                <View style={styles.titleTextWrap}>
                  <View style={styles.titleBadgeRow}>
                    <Text numberOfLines={1} style={styles.trackTitle}>
                      {currentTrack.title}
                    </Text>
                    {currentTrack.explicit ? (
                      <View style={styles.explicitBadge}>
                        <Text style={styles.explicitText}>E</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text numberOfLines={1} style={styles.trackArtist}>
                    {currentTrack.artist}
                    {currentSourceTitle ? `  •  ${currentSourceTitle}` : ''}
                  </Text>
                </View>

                <View style={styles.titleActions}>
                  <Pressable
                    hitSlop={8}
                    onPress={() => toggleLike(currentTrack.id)}>
                    <LiquidGlassSurface
                      borderRadius={18}
                      variant="clear"
                      interactive
                      tintColor={hexWithAlpha(primaryGlow, 0.28)}
                      style={styles.actionCircleGlass}
                      contentStyle={styles.actionCircleContent}>
                      <Ionicons
                        name={liked ? 'star' : 'star-outline'}
                        size={17}
                        color={liked ? AppleColors.accentBright : '#FFFFFF'}
                      />
                    </LiquidGlassSurface>
                  </Pressable>

                  <Pressable hitSlop={8} onPress={() => toggleMode('queue')}>
                    <LiquidGlassSurface
                      borderRadius={18}
                      variant="clear"
                      interactive
                      tintColor={hexWithAlpha(primaryGlow, 0.28)}
                      style={styles.actionCircleGlass}
                      contentStyle={styles.actionCircleContent}>
                      <Ionicons name="ellipsis-horizontal" size={18} color="#FFFFFF" />
                    </LiquidGlassSurface>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : mode === 'lyrics' ? (
            <ScrollView
              style={styles.lyricsScroll}
              contentContainerStyle={styles.lyricsContent}
              showsVerticalScrollIndicator={false}>
              <Text style={styles.modeEyebrow}>LYRICS & NOTES</Text>
              {currentTrack.lyricsPreview.length > 0 ? (
                currentTrack.lyricsPreview.map((line, index) => (
                  <Text
                    key={`${currentTrack.id}-lyric-${index}`}
                    style={[
                      styles.lyricLine,
                      index === 0 ? styles.lyricLineActive : styles.lyricLineMuted,
                    ]}>
                    {line}
                  </Text>
                ))
              ) : (
                <Text style={styles.lyricEmpty}>
                  Synced lyrics are not available for this stream yet.
                </Text>
              )}
              <Text style={styles.lyricFooter}>
                {currentTrack.album} • {currentTrack.artist}
              </Text>
            </ScrollView>
          ) : (
            <View style={styles.queueWrap}>
              <View style={styles.queueTopBar}>
                <Text style={styles.queueTitle}>Playing Next</Text>
                <View style={styles.queueModePills}>
                  <Pressable
                    onPress={toggleShuffle}
                    style={[styles.queueModeBtn, shuffle && styles.queueModeBtnActive]}>
                    <Ionicons
                      name="shuffle"
                      size={17}
                      color={shuffle ? AppleColors.accentBright : '#FFFFFF'}
                    />
                  </Pressable>
                  <Pressable
                    onPress={cycleRepeat}
                    style={[
                      styles.queueModeBtn,
                      repeatMode !== 'off' && styles.queueModeBtnActive,
                    ]}>
                    <Ionicons
                      name="repeat"
                      size={17}
                      color={repeatMode !== 'off' ? AppleColors.accentBright : '#FFFFFF'}
                    />
                    {repeatMode === 'one' ? (
                      <Text style={styles.repeatOneLabel}>1</Text>
                    ) : null}
                  </Pressable>
                </View>
              </View>

              <ScrollView
                style={styles.queueScroll}
                showsVerticalScrollIndicator={false}>
                {queue.map((track, idx) => (
                  <TrackRow
                    key={`${track.id}-${idx}`}
                    track={track}
                    isActive={track.id === currentTrack.id}
                    isPlaying={isPlaying && track.id === currentTrack.id}
                    onPress={() => selectTrack(track, currentSourceTitle, queue)}
                  />
                ))}
              </ScrollView>
            </View>
          )}

          {/* Error Pill */}
          {error ? (
            <Pressable onPress={clearError} style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={16} color="#FFB4A2" />
              <Text numberOfLines={2} style={styles.errorText}>
                {error}
              </Text>
            </Pressable>
          ) : null}

          {/* Persistent Apple Music Controls Footer */}
          <View style={styles.controlsFooter}>
            {/* Scrubber */}
            <View style={styles.scrubberSection}>
              <Pressable
                onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
                onPress={(e) => handleScrub(e.nativeEvent.locationX)}
                style={styles.progressHitArea}>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${Math.max(0, Math.min(100, progressRatio * 100))}%` },
                    ]}
                  />
                </View>
              </Pressable>

              <View style={styles.timeRow}>
                <Text style={styles.timeText}>{formatSeconds(elapsedSec)}</Text>
                <View style={styles.qualityPill}>
                  <Ionicons name="radio" size={10} color="rgba(255,255,255,0.78)" />
                  <Text style={styles.qualityText}>{sourceQualityLabel}</Text>
                </View>
                <Text style={styles.timeText}>
                  {formatRemaining(elapsedSec, totalSec)}
                </Text>
              </View>
            </View>

            {/* Primary Transport */}
            <View style={styles.transportRow}>
              <Pressable
                hitSlop={14}
                onPress={skipPrevious}
                style={({ pressed }) => [styles.transportBtn, pressed && styles.transportPressed]}>
                <Ionicons name="play-back" size={34} color="#FFFFFF" />
              </Pressable>

              <Pressable
                hitSlop={12}
                onPress={togglePlay}
                style={({ pressed }) => [styles.playMainBtn, pressed && styles.transportPressed]}>
                {isBuffering ? (
                  <ActivityIndicator size="large" color="#FFFFFF" />
                ) : (
                  <Ionicons
                    name={isPlaying ? 'pause' : 'play'}
                    size={46}
                    color="#FFFFFF"
                    style={!isPlaying ? { marginLeft: 4 } : undefined}
                  />
                )}
              </Pressable>

              <Pressable
                hitSlop={14}
                onPress={skipNext}
                style={({ pressed }) => [styles.transportBtn, pressed && styles.transportPressed]}>
                <Ionicons name="play-forward" size={34} color="#FFFFFF" />
              </Pressable>
            </View>

            {/* Volume Slider */}
            <View style={styles.volumeRow}>
              <Ionicons name="volume-low" size={16} color="rgba(255,255,255,0.58)" />
              <Pressable
                onLayout={(e) => setVolumeWidth(e.nativeEvent.layout.width)}
                onPress={(e) => handleVolumeTouch(e.nativeEvent.locationX)}
                style={styles.volumeHitArea}>
                <View style={styles.volumeTrack}>
                  <View
                    style={[
                      styles.volumeFill,
                      { width: `${Math.round(volume * 100)}%` },
                    ]}
                  />
                </View>
              </Pressable>
              <Ionicons name="volume-high" size={16} color="rgba(255,255,255,0.58)" />
            </View>

            {/* Bottom Utility Row: Lyrics • Output • Playing Next */}
            <View style={styles.utilityRow}>
              <Pressable
                hitSlop={10}
                onPress={() => toggleMode('lyrics')}
                style={[
                  styles.utilityBtn,
                  mode === 'lyrics' && styles.utilityBtnActive,
                ]}>
                <Ionicons
                  name={mode === 'lyrics' ? 'chatbox-ellipses' : 'chatbox-ellipses-outline'}
                  size={20}
                  color={mode === 'lyrics' ? '#000000' : 'rgba(255,255,255,0.82)'}
                />
              </Pressable>

              <View style={styles.outputStatus}>
                <Ionicons name="headset-outline" size={16} color="rgba(255,255,255,0.72)" />
                <Text style={styles.outputText}>iPhone Audio</Text>
              </View>

              <Pressable
                hitSlop={10}
                onPress={() => toggleMode('queue')}
                style={[
                  styles.utilityBtn,
                  mode === 'queue' && styles.utilityBtnActive,
                ]}>
                <Ionicons
                  name="list"
                  size={22}
                  color={mode === 'queue' ? '#000000' : 'rgba(255,255,255,0.82)'}
                />
              </Pressable>
            </View>
          </View>
        </View>
      </LinearGradient>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  ambientScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(8, 8, 12, 0.34)',
  },
  innerRoot: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'space-between',
  },
  grabberHit: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  grabberPill: {
    width: 38,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.36)',
  },
  compactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
    marginBottom: 12,
  },
  compactArtShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  compactMeta: {
    flex: 1,
    gap: 2,
  },
  compactTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  compactArtist: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 14,
  },
  compactCircleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  musicBody: {
    flex: 1,
    justifyContent: 'center',
    gap: 26,
  },
  artworkStage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  artworkShadow: {
    shadowColor: '#000000',
    shadowOpacity: 0.55,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 18 },
    elevation: 18,
  },
  titleSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  titleTextWrap: {
    flex: 1,
    gap: 2,
  },
  titleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  trackTitle: {
    flexShrink: 1,
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  explicitBadge: {
    width: 16,
    height: 16,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  explicitText: {
    color: '#111',
    fontSize: 10,
    fontWeight: '800',
  },
  trackArtist: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 17,
    fontWeight: '500',
  },
  titleActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionCircleGlass: {
    width: 34,
    height: 34,
  },
  actionCircleContent: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lyricsScroll: {
    flex: 1,
  },
  lyricsContent: {
    paddingVertical: 14,
    gap: 20,
  },
  modeEyebrow: {
    color: 'rgba(255, 255, 255, 0.56)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  lyricLine: {
    fontSize: 27,
    lineHeight: 35,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  lyricLineActive: {
    color: '#FFFFFF',
  },
  lyricLineMuted: {
    color: 'rgba(255, 255, 255, 0.58)',
  },
  lyricEmpty: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '700',
  },
  lyricFooter: {
    marginTop: 12,
    color: 'rgba(255, 255, 255, 0.50)',
    fontSize: 13,
    fontWeight: '600',
  },
  queueWrap: {
    flex: 1,
    marginHorizontal: -24,
  },
  queueTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingBottom: 10,
  },
  queueTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  queueModePills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  queueModeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: 36,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  queueModeBtnActive: {
    backgroundColor: 'rgba(250, 36, 60, 0.24)',
    borderWidth: 1,
    borderColor: AppleColors.accentBright,
  },
  repeatOneLabel: {
    color: AppleColors.accentBright,
    fontSize: 10,
    fontWeight: '800',
    marginLeft: 1,
  },
  queueScroll: {
    flex: 1,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(250, 36, 60, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(250, 36, 60, 0.45)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    marginBottom: 8,
  },
  errorText: {
    flex: 1,
    color: '#FFE5E5',
    fontSize: 12,
    fontWeight: '500',
  },
  controlsFooter: {
    gap: 16,
    paddingTop: 6,
  },
  scrubberSection: {
    gap: 6,
  },
  progressHitArea: {
    paddingVertical: 8,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeText: {
    color: 'rgba(255, 255, 255, 0.58)',
    fontSize: 11.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  qualityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  qualityText: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  transportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 44,
    paddingVertical: 2,
  },
  transportBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playMainBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  transportPressed: {
    opacity: 0.65,
    transform: [{ scale: 0.94 }],
  },
  volumeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  volumeHitArea: {
    flex: 1,
    paddingVertical: 8,
  },
  volumeTrack: {
    height: 5,
    borderRadius: 2.5,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    overflow: 'hidden',
  },
  volumeFill: {
    height: '100%',
    borderRadius: 2.5,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
  },
  utilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  utilityBtn: {
    width: 38,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  utilityBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  outputStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  outputText: {
    color: 'rgba(255, 255, 255, 0.68)',
    fontSize: 12,
    fontWeight: '600',
  },
});
