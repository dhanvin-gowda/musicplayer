import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Artwork } from '@/components/apple-music/artwork';
import { TrackRow } from '@/components/apple-music/track-row';
import {
  AppleColors,
  BOTTOM_OVERLAY_HEIGHT,
} from '@/constants/apple-music-theme';
import {
  LIBRARY_ORDER,
  MOCK_COLLECTIONS,
  MOCK_TRACKS,
} from '@/data/mock-spotify';
import { useAudioPlayer } from '@/hooks/useAudioPlayer';

type LibrarySection =
  | 'overview'
  | 'Playlists'
  | 'Artists'
  | 'Albums'
  | 'Songs'
  | 'Downloaded';

const MENU_ROWS: {
  id: Exclude<LibrarySection, 'overview'>;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'Playlists', label: 'Playlists', icon: 'musical-notes-outline' },
  { id: 'Artists', label: 'Artists', icon: 'mic-outline' },
  { id: 'Albums', label: 'Albums', icon: 'disc-outline' },
  { id: 'Songs', label: 'Songs', icon: 'musical-note-outline' },
  { id: 'Downloaded', label: 'Downloaded', icon: 'arrow-down-circle-outline' },
];

export default function AppleMusicLibraryScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { currentTrack, isPlaying, selectTrack } = useAudioPlayer();

  const [section, setSection] = useState<LibrarySection>('overview');
  const [sortAZ, setSortAZ] = useState(false);

  const collections = useMemo(() => {
    const base = LIBRARY_ORDER.map((id) => MOCK_COLLECTIONS[id]).filter(Boolean);
    const filtered =
      section === 'Playlists'
        ? base.filter((c) => c.libraryType === 'Playlists')
        : section === 'Artists'
          ? base.filter((c) => c.libraryType === 'Artists')
          : section === 'Albums'
            ? base.filter((c) => c.libraryType === 'Albums')
            : base;

    if (sortAZ) {
      return [...filtered].sort((a, b) => a.title.localeCompare(b.title));
    }
    return filtered;
  }, [section, sortAZ]);

  return (
    <View style={styles.root}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, 14) + 8,
          paddingBottom: BOTTOM_OVERLAY_HEIGHT + insets.bottom + 20,
        }}>
        {/* Top Bar / Drill-down Back */}
        {section === 'overview' ? (
          <View style={styles.headerRow}>
            <Text style={styles.largeTitle}>Library</Text>
            <Pressable
              hitSlop={10}
              onPress={() => setSortAZ((prev) => !prev)}
              style={styles.editBtn}>
              <Text style={styles.editBtnText}>{sortAZ ? 'Recent' : 'Sort A-Z'}</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.drillHeader}>
            <Pressable
              hitSlop={10}
              onPress={() => setSection('overview')}
              style={styles.backToLibrary}>
              <Ionicons
                name="chevron-back"
                size={22}
                color={AppleColors.accentBright}
              />
              <Text style={styles.backToLibraryText}>Library</Text>
            </Pressable>
            <Text style={styles.drillTitle}>{section}</Text>
          </View>
        )}

        {/* Overview Mode: Apple Music Red Icon Category List + Recently Added Grid */}
        {section === 'overview' ? (
          <>
            <View style={styles.menuGroup}>
              {MENU_ROWS.map((row, index) => (
                <Pressable
                  key={row.id}
                  onPress={() => setSection(row.id)}
                  style={({ pressed }) => [
                    styles.menuRow,
                    pressed && styles.rowPressed,
                  ]}>
                  <Ionicons
                    name={row.icon}
                    size={23}
                    color={AppleColors.accentBright}
                  />
                  <View
                    style={[
                      styles.menuRowInner,
                      index < MENU_ROWS.length - 1 && styles.menuRowBorder,
                    ]}>
                    <Text style={styles.menuRowLabel}>{row.label}</Text>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={AppleColors.textMuted}
                    />
                  </View>
                </Pressable>
              ))}
            </View>

            <View style={styles.recentHeaderRow}>
              <Text style={styles.sectionTitle}>Recently Added</Text>
            </View>

            <View style={styles.gridWrap}>
              {collections.map((item) => {
                const isArtist = item.kind === 'artist';
                return (
                  <Pressable
                    key={item.id}
                    onPress={() =>
                      router.push({
                        pathname: '/playlist/[id]',
                        params: { id: item.id },
                      })
                    }
                    style={({ pressed }) => [
                      styles.gridCard,
                      pressed && styles.cardPressed,
                    ]}>
                    <View style={styles.gridArtBox}>
                      <Artwork
                        cover={item.cover}
                        size={162}
                        rounded={isArtist}
                        borderRadius={isArtist ? 81 : 10}
                      />
                    </View>
                    <Text numberOfLines={1} style={styles.gridTitle}>
                      {item.title}
                    </Text>
                    <Text numberOfLines={1} style={styles.gridSub}>
                      {item.creator}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : section === 'Songs' || section === 'Downloaded' ? (
          <View style={styles.songsList}>
            {(section === 'Downloaded' ? MOCK_TRACKS.slice(0, 6) : MOCK_TRACKS).map(
              (track) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  isActive={currentTrack.id === track.id}
                  isPlaying={isPlaying && currentTrack.id === track.id}
                  onPress={() => selectTrack(track, section, MOCK_TRACKS)}
                />
              )
            )}
          </View>
        ) : (
          <View style={styles.gridWrap}>
            {collections.map((item) => {
              const isArtist = item.kind === 'artist';
              return (
                <Pressable
                  key={item.id}
                  onPress={() =>
                    router.push({
                      pathname: '/playlist/[id]',
                      params: { id: item.id },
                    })
                  }
                  style={({ pressed }) => [
                    styles.gridCard,
                    pressed && styles.cardPressed,
                  ]}>
                  <View style={styles.gridArtBox}>
                    <Artwork
                      cover={item.cover}
                      size={162}
                      rounded={isArtist}
                      borderRadius={isArtist ? 81 : 10}
                    />
                  </View>
                  <Text numberOfLines={1} style={styles.gridTitle}>
                    {item.title}
                  </Text>
                  <Text numberOfLines={1} style={styles.gridSub}>
                    {item.creator}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: AppleColors.background,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  largeTitle: {
    color: AppleColors.textPrimary,
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  editBtn: {
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  editBtnText: {
    color: AppleColors.accentBright,
    fontSize: 16,
    fontWeight: '500',
  },
  drillHeader: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    gap: 8,
  },
  backToLibrary: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 2,
  },
  backToLibraryText: {
    color: AppleColors.accentBright,
    fontSize: 17,
    fontWeight: '500',
  },
  drillTitle: {
    paddingHorizontal: 4,
    color: AppleColors.textPrimary,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.7,
  },
  menuGroup: {
    marginTop: 4,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 18,
    gap: 14,
  },
  rowPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  menuRowInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingRight: 18,
  },
  menuRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: AppleColors.separator,
  },
  menuRowLabel: {
    color: AppleColors.textPrimary,
    fontSize: 19,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  recentHeaderRow: {
    paddingHorizontal: 18,
    paddingTop: 26,
    paddingBottom: 12,
  },
  sectionTitle: {
    color: AppleColors.textPrimary,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 18,
    justifyContent: 'space-between',
    rowGap: 18,
  },
  gridCard: {
    width: '47.5%',
    gap: 4,
  },
  gridArtBox: {
    alignItems: 'center',
    marginBottom: 2,
  },
  cardPressed: {
    opacity: 0.78,
  },
  gridTitle: {
    color: AppleColors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  gridSub: {
    color: AppleColors.textSecondary,
    fontSize: 12.5,
  },
  songsList: {
    marginTop: 4,
  },
});
