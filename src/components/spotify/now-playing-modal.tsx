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
import {
  LiquidGlassGroup,
  LiquidGlassSurface,
  hexWithAlpha,
} from '@/components/spotify/liquid-glass-surface';
import { GlassTokens } from '@/constants/spotify-theme';
import { useAudioPlayer } from '@/hooks/useAudioPlayer';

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
  const [volumeWidth, setVolumeWidth] = useState(1);

  const {
    currentTrack,
    currentSourceTitle,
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
  const artworkSize = Math.min(width - 52, 372);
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
          colors={[
            hexWithAlpha(currentTrack.cover.accentColor, 0.9),
            '#18181D',
            '#0B0B0E',
          ]}
          locations={[0, 0.56, 1]}
          style={StyleSheet.absoluteFill}
        />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: Math.max(insets.top, 14) + 6,
              paddingBottom: Math.max(insets.bottom, 24) + 16,
            },
          ]}>
          {/* iPhone modal grabber pill */}
          <View style={styles.grabberWrap}>
            <View style={styles.grabberPill} />
          </View>

          {/* Top Liquid Glass header */}
          <LiquidGlassGroup spacing={10} style={styles.header}>
            <Pressable
              hitSlop={10}
              onPress={closeNowPlaying}
              style={({ pressed }) => [pressed && styles.pressedFade]}>
              <LiquidGlassSurface
                borderRadius={20}
                tintColor={GlassTokens.darkTint}
                interactive
                style={styles.headerGlassCircle}>
                <Ionicons name="chevron-down" size={22} color="#FFFFFF" />
              </LiquidGlassSurface>
            </Pressable>

            <LiquidGlassSurface
              borderRadius={18}
              tintColor={GlassTokens.darkTint}
              style={styles.headerSourcePill}>
              <Text style={styles.playingFromLabel}>PLAYING FROM</Text>
              <Text numberOfLines={1} style={styles.sourceTitle}>
                {currentSourceTitle}
              </Text>
            </LiquidGlassSurface>

            <Pressable
              hitSlop={10}
              style={({ pressed }) => [pressed && styles.pressedFade]}>
              <LiquidGlassSurface
                borderRadius={20}
                tintColor={GlassTokens.darkTint}
                interactive
                style={styles.headerGlassCircle}>
                <Ionicons name="ellipsis-horizontal" size={20} color="#FFFFFF" />
              </LiquidGlassSurface>
            </Pressable>
          </LiquidGlassGroup>

          {/* Large Rounded iPhone Artwork */}
          <View style={styles.artworkWrap}>
            <View
              style={[
                styles.artworkShadow,
                !isPlaying && styles.artworkPausedScale,
              ]}>
              <Artwork cover={currentTrack.cover} size={artworkSize} borderRadius={20} />
            </View>
          </View>

          {/* Song Metadata & Monochrome Liked pill */}
          <View style={styles.metaRow}>
            <View style={styles.metaText}>
              <Text numberOfLines={1} style={styles.trackTitle}>
                {currentTrack.title}
              </Text>
              <Text numberOfLines={1} style={styles.artistName}>
                {currentTrack.artist}
              </Text>
            </View>

            <Pressable
              hitSlop={10}
              onPress={() => toggleLike(currentTrack.id)}
              style={({ pressed }) => [pressed && styles.pressedFade]}>
              <LiquidGlassSurface
                borderRadius={20}
                tintColor={
                  liked ? GlassTokens.luminousActiveFill : GlassTokens.darkTint
                }
                borderColor={
                  liked ? GlassTokens.borderRimBright : GlassTokens.borderRim
                }
                interactive
                style={styles.likeCircle}>
                <Ionicons
                  name={liked ? 'checkmark' : 'add'}
                  size={22}
                  color="#FFFFFF"
                />
              </LiquidGlassSurface>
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

          {/* Liquid Glass Playback Controls */}
          <LiquidGlassGroup spacing={12} style={styles.controlsRow}>
            <Pressable
              hitSlop={10}
              onPress={toggleShuffle}
              style={({ pressed }) => [
                styles.controlSideBtn,
                shuffle && styles.controlPillActive,
                pressed && styles.pressedFade,
              ]}>
              <Ionicons
                name="shuffle"
                size={21}
                color={shuffle ? '#FFFFFF' : 'rgba(255,255,255,0.68)'}
              />
              {shuffle ? <View style={styles.activeDot} /> : null}
            </Pressable>

            <Pressable
              hitSlop={10}
              onPress={skipPrevious}
              style={({ pressed }) => [
                styles.controlBtn,
                pressed && styles.controlBtnPressed,
              ]}>
              <Ionicons name="play-skip-back" size={30} color="#FFFFFF" />
            </Pressable>

            <Pressable
              onPress={togglePlay}
              style={({ pressed }) => [pressed && styles.playOrbPressed]}>
              <LiquidGlassSurface
                borderRadius={36}
                tintColor={GlassTokens.luminousBrightFill}
                borderColor={GlassTokens.borderRimBright}
                interactive
                style={styles.playCircle}>
                {isBuffering ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons
                    name={isPlaying ? 'pause' : 'play'}
                    size={30}
                    color="#FFFFFF"
                    style={!isPlaying ? styles.playIconOffset : undefined}
                  />
                )}
              </LiquidGlassSurface>
            </Pressable>

            <Pressable
              hitSlop={10}
              onPress={skipNext}
              style={({ pressed }) => [
                styles.controlBtn,
                pressed && styles.controlBtnPressed,
              ]}>
              <Ionicons name="play-skip-forward" size={30} color="#FFFFFF" />
            </Pressable>

            <Pressable
              hitSlop={10}
              onPress={cycleRepeat}
              style={({ pressed }) => [
                styles.controlSideBtn,
                repeatMode !== 'off' && styles.controlPillActive,
                pressed && styles.pressedFade,
              ]}>
              <Ionicons
                name="repeat"
                size={21}
                color={repeatMode !== 'off' ? '#FFFFFF' : 'rgba(255,255,255,0.68)'}
              />
              {repeatMode === 'one' ? (
                <Text style={styles.repeatOneTag}>1</Text>
              ) : repeatMode === 'all' ? (
                <View style={styles.activeDot} />
              ) : null}
            </Pressable>
          </LiquidGlassGroup>

          {/* Error feedback banner */}
          {error ? (
            <Pressable onPress={clearError}>
              <LiquidGlassSurface
                borderRadius={16}
                tintColor="rgba(185, 28, 28, 0.36)"
                borderColor="rgba(248, 113, 113, 0.45)"
                style={styles.errorBanner}>
                <Ionicons name="alert-circle-outline" size={16} color="#FCA5A5" />
                <Text numberOfLines={2} style={styles.errorText}>
                  {error}
                </Text>
                <Ionicons name="close" size={16} color="rgba(255,255,255,0.78)" />
              </LiquidGlassSurface>
            </Pressable>
          ) : null}

          {/* Frosted Glass Volume Capsule */}
          <LiquidGlassSurface
            borderRadius={20}
            tintColor={GlassTokens.darkTint}
            style={styles.volumeCard}>
            <Pressable
              hitSlop={8}
              onPress={() => setVolume(volume > 0 ? 0 : 1)}>
              <Ionicons
                name={
                  volume === 0
                    ? 'volume-mute'
                    : volume < 0.5
                      ? 'volume-low'
                      : 'volume-high'
                }
                size={18}
                color="rgba(255,255,255,0.86)"
              />
            </Pressable>
            <Pressable
              onLayout={(e) => setVolumeWidth(Math.max(1, e.nativeEvent.layout.width))}
              onPress={(e) => setVolume(e.nativeEvent.locationX / volumeWidth)}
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
          </LiquidGlassSurface>

          {/* Utility Glass Pills */}
          <LiquidGlassGroup spacing={10} style={styles.utilityRow}>
            <Pressable
              hitSlop={8}
              style={({ pressed }) => [pressed && styles.pressedFade]}>
              <LiquidGlassSurface
                borderRadius={18}
                tintColor={GlassTokens.darkTint}
                interactive
                style={styles.utilityPill}>
                <MaterialCommunityIcons
                  name="speaker-wireless"
                  size={18}
                  color="rgba(255,255,255,0.88)"
                />
              </LiquidGlassSurface>
            </Pressable>

            <View style={styles.utilityRight}>
              <Pressable
                hitSlop={8}
                style={({ pressed }) => [pressed && styles.pressedFade]}>
                <LiquidGlassSurface
                  borderRadius={18}
                  tintColor={GlassTokens.darkTint}
                  interactive
                  style={styles.utilityPill}>
                  <Ionicons name="share-outline" size={18} color="rgba(255,255,255,0.88)" />
                </LiquidGlassSurface>
              </Pressable>
              <Pressable
                hitSlop={8}
                style={({ pressed }) => [pressed && styles.pressedFade]}>
                <LiquidGlassSurface
                  borderRadius={18}
                  tintColor={GlassTokens.darkTint}
                  interactive
                  style={styles.utilityPill}>
                  <MaterialCommunityIcons
                    name="playlist-play"
                    size={21}
                    color="rgba(255,255,255,0.88)"
                  />
                </LiquidGlassSurface>
              </Pressable>
            </View>
          </LiquidGlassGroup>

          {/* Translucent Glass Lyrics Card */}
          <LiquidGlassSurface
            borderRadius={22}
            tintColor={GlassTokens.darkTint}
            accentTintColor={currentTrack.cover.accentColor}
            accentTintAlpha={0.28}
            style={styles.lyricsCard}>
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
          </LiquidGlassSurface>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0E0E12',
  },
  scrollContent: {
    paddingHorizontal: 24,
  },
  grabberWrap: {
    alignItems: 'center',
    marginBottom: 10,
  },
  grabberPill: {
    width: 38,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.34)',
  },
  pressedFade: {
    opacity: 0.78,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 24,
  },
  headerGlassCircle: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSourcePill: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playingFromLabel: {
    color: 'rgba(255, 255, 255, 0.62)',
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  sourceTitle: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 1,
  },
  artworkWrap: {
    alignItems: 'center',
    marginBottom: 28,
  },
  artworkShadow: {
    borderRadius: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.5,
    shadowRadius: 28,
    elevation: 16,
  },
  artworkPausedScale: {
    transform: [{ scale: 0.95 }],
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
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 16,
    fontWeight: '500',
    marginTop: 3,
  },
  likeCircle: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrubberSection: {
    marginBottom: 18,
  },
  scrubberHitArea: {
    paddingVertical: 10,
  },
  scrubberTrack: {
    height: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderRadius: 3,
    justifyContent: 'center',
  },
  scrubberFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 3,
  },
  scrubberThumb: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    marginLeft: -7,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  timeText: {
    color: 'rgba(255, 255, 255, 0.68)',
    fontSize: 11.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  controlSideBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlPillActive: {
    backgroundColor: GlassTokens.luminousSoftFill,
    borderWidth: 1,
    borderColor: GlassTokens.borderRim,
  },
  controlBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlBtnPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  playCircle: {
    width: 70,
    height: 70,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playOrbPressed: {
    transform: [{ scale: 0.96 }],
  },
  playIconOffset: {
    marginLeft: 3,
  },
  activeDot: {
    position: 'absolute',
    bottom: 3,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
  repeatOneTag: {
    position: 'absolute',
    bottom: 1,
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
  errorText: {
    flex: 1,
    color: '#FECACA',
    fontSize: 12.5,
    fontWeight: '600',
  },
  volumeCard: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  volumeHitArea: {
    flex: 1,
    paddingVertical: 8,
  },
  volumeTrack: {
    height: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  volumeFill: {
    height: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderRadius: 3,
  },
  utilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  utilityRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  utilityPill: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lyricsCard: {
    padding: 18,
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
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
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
    color: 'rgba(255, 255, 255, 0.56)',
  },
});
