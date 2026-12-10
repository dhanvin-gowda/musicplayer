import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountModal } from '@/components/apple-music/account-modal';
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
import { useAuthStore } from '@/store/authStore';
import {
  clearActivityHistory,
  formatActiveDuration,
  formatSessionTimestamp,
  getActivitySnapshot,
  subscribeActivity,
  type ActivitySnapshot,
} from '@/services/activityHistoryService';

type LibrarySection =
  | 'overview'
  | 'Playlists'
  | 'Artists'
  | 'Albums'
  | 'Songs'
  | 'Downloaded'
  | 'History';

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
  { id: 'History', label: 'History', icon: 'time-outline' },
];

export default function AppleMusicLibraryScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    currentTrack,
    isPlaying,
    userId,
    savedSongs,
    isLoadingLibrary,
    isTrackLiked,
    playStoredLibrarySong,
    refreshSavedSongs,
    toggleSaveTrack,
    selectTrack,
  } = useAudioPlayer();

  const user = useAuthStore((s) => s.user);
  const [accountOpen, setAccountOpen] = useState(false);
  const [section, setSection] = useState<LibrarySection>('overview');
  const [sortAZ, setSortAZ] = useState(false);
  const [activity, setActivity] = useState<ActivitySnapshot>(() =>
    getActivitySnapshot()
  );

  useEffect(() => {
    const unsubscribe = subscribeActivity(setActivity);
    return () => {
      unsubscribe();
    };
  }, []);

  const maxDailySec = useMemo(
    () =>
      activity.dailyEntries.reduce(
        (max, entry) => Math.max(max, entry.seconds),
        1
      ),
    [activity.dailyEntries]
  );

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

  const sortedSavedSongs = useMemo(() => {
    if (!sortAZ) return savedSongs;
    return [...savedSongs].sort((a, b) => a.title.localeCompare(b.title));
  }, [savedSongs, sortAZ]);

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
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.largeTitle}>Library</Text>
              {user || userId ? (
                <Text numberOfLines={1} style={styles.userIdLabel}>
                  {user?.fullName || user?.email || `ID: ${userId?.slice(0, 8)}`} •{' '}
                  {savedSongs.length} Saved
                </Text>
              ) : null}
            </View>
            <View style={styles.headerActions}>
              <Pressable
                hitSlop={10}
                onPress={() => setAccountOpen(true)}
                style={styles.iconBtn}>
                <Ionicons
                  name="person-circle-outline"
                  size={22}
                  color={AppleColors.accentBright}
                />
              </Pressable>
              <Pressable
                hitSlop={10}
                onPress={() => void refreshSavedSongs()}
                style={styles.iconBtn}>
                {isLoadingLibrary ? (
                  <ActivityIndicator size="small" color={AppleColors.accentBright} />
                ) : (
                  <Ionicons
                    name="refresh"
                    size={19}
                    color={AppleColors.accentBright}
                  />
                )}
              </Pressable>
              <Pressable
                hitSlop={10}
                onPress={() => setSortAZ((prev) => !prev)}
                style={styles.editBtn}>
                <Text style={styles.editBtnText}>{sortAZ ? 'Recent' : 'Sort A-Z'}</Text>
              </Pressable>
            </View>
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
            <View style={styles.drillTitleRow}>
              <Text style={styles.drillTitle}>{section}</Text>
              {section === 'History' ? (
                <Pressable
                  hitSlop={10}
                  onPress={() => void clearActivityHistory()}
                  style={styles.editBtn}>
                  <Text style={styles.editBtnText}>Clear</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        )}

        {/* Overview Mode: Category Menu + Stored Songs + Recently Added Grid */}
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
                    <View style={styles.menuRightMeta}>
                      {row.id === 'Songs' && savedSongs.length > 0 ? (
                        <Text style={styles.countBadge}>{savedSongs.length}</Text>
                      ) : row.id === 'History' ? (
                        <Text style={styles.countBadge}>
                          {formatActiveDuration(activity.todayActiveSec)}
                        </Text>
                      ) : null}
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={AppleColors.textMuted}
                      />
                    </View>
                  </View>
                </Pressable>
              ))}
            </View>

            {/* Stored Songs from Supabase */}
            <View style={styles.savedSection}>
              <View style={styles.sectionHeaderInline}>
                <Text style={styles.sectionTitle}>Saved Music</Text>
                {savedSongs.length > 0 ? (
                  <Pressable onPress={() => setSection('Songs')}>
                    <Text style={styles.seeAllText}>See All</Text>
                  </Pressable>
                ) : null}
              </View>

              {savedSongs.length > 0 ? (
                <View style={styles.songsList}>
                  {sortedSavedSongs.slice(0, 6).map((track) => (
                    <TrackRow
                      key={track.id}
                      track={track}
                      isActive={currentTrack.id === track.id}
                      isPlaying={isPlaying && currentTrack.id === track.id}
                      isSaved={isTrackLiked(track.id)}
                      onSavePress={() => void toggleSaveTrack(track)}
                      onPress={() =>
                        void playStoredLibrarySong(track, sortedSavedSongs)
                      }
                    />
                  ))}
                </View>
              ) : (
                <View style={styles.emptySavedCard}>
                  <Ionicons
                    name="star-outline"
                    size={22}
                    color={AppleColors.accentBright}
                  />
                  <View style={styles.emptySavedText}>
                    <Text style={styles.emptySavedTitle}>No saved music yet</Text>
                    <Text style={styles.emptySavedSub}>
                      Tap the star icon on any song in Search or Now Playing to store its metadata & URL here.
                    </Text>
                  </View>
                </View>
              )}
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
                      {item.id === 'liked' && savedSongs.length > 0
                        ? `${savedSongs.length} saved songs`
                        : item.creator}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : section === 'Songs' ? (
          <View style={styles.songsList}>
            {sortedSavedSongs.length > 0 ? (
              sortedSavedSongs.map((track) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  isActive={currentTrack.id === track.id}
                  isPlaying={isPlaying && currentTrack.id === track.id}
                  isSaved={isTrackLiked(track.id)}
                  onSavePress={() => void toggleSaveTrack(track)}
                  onPress={() =>
                    void playStoredLibrarySong(track, sortedSavedSongs)
                  }
                />
              ))
            ) : (
              <View style={styles.emptySavedCard}>
                <Ionicons
                  name="musical-notes-outline"
                  size={22}
                  color={AppleColors.accentBright}
                />
                <View style={styles.emptySavedText}>
                  <Text style={styles.emptySavedTitle}>No stored songs yet</Text>
                  <Text style={styles.emptySavedSub}>
                    Search and star songs to store their playable URL in Supabase.
                  </Text>
                </View>
              </View>
            )}
          </View>
        ) : section === 'History' ? (
          <View style={styles.historyWrap}>
            {/* Top Live Timers */}
            <View style={styles.historyStatsRow}>
              <View style={styles.historyStatCard}>
                <Text style={styles.historyStatLabel}>ACTIVE TODAY</Text>
                <Text style={styles.historyStatValue}>
                  {formatActiveDuration(activity.todayActiveSec)}
                </Text>
              </View>

              <View style={styles.historyStatCard}>
                <Text style={styles.historyStatLabel}>TOTAL APP TIME</Text>
                <Text style={styles.historyStatValue}>
                  {formatActiveDuration(activity.totalActiveSec)}
                </Text>
              </View>
            </View>

            <View style={styles.currentSessionBanner}>
              <View style={styles.liveDot} />
              <Text style={styles.currentSessionLabel}>Current Session</Text>
              <Text style={styles.currentSessionValue}>
                {formatActiveDuration(activity.currentSessionSec)}
              </Text>
            </View>

            {/* Daily Breakdown */}
            <View style={styles.historySection}>
              <Text style={styles.historySectionTitle}>Daily Breakdown</Text>
              {activity.dailyEntries.length > 0 ? (
                <View style={styles.historyCardGroup}>
                  {activity.dailyEntries.map((entry, idx) => {
                    const ratio = Math.max(
                      0.06,
                      Math.min(1, entry.seconds / maxDailySec)
                    );
                    return (
                      <View
                        key={entry.dateKey}
                        style={[
                          styles.dailyRow,
                          idx < activity.dailyEntries.length - 1 &&
                            styles.historyRowBorder,
                        ]}>
                        <View style={styles.dailyTopRow}>
                          <Text style={styles.dailyDate}>{entry.label}</Text>
                          <Text style={styles.dailyTime}>
                            {formatActiveDuration(entry.seconds)}
                          </Text>
                        </View>
                        <View style={styles.dailyBarTrack}>
                          <View
                            style={[
                              styles.dailyBarFill,
                              { width: `${Math.round(ratio * 100)}%` },
                            ]}
                          />
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : (
                <Text style={styles.historyEmptyText}>
                  Daily active timings will appear here as you use the app.
                </Text>
              )}
            </View>

            {/* Recent App Sessions */}
            <View style={styles.historySection}>
              <Text style={styles.historySectionTitle}>Recent Sessions</Text>
              {activity.sessions.length > 0 ? (
                <View style={styles.historyCardGroup}>
                  {activity.sessions.map((session, idx) => (
                    <View
                      key={session.id}
                      style={[
                        styles.sessionRow,
                        idx < activity.sessions.length - 1 &&
                          styles.historyRowBorder,
                      ]}>
                      <View style={styles.sessionMeta}>
                        <View style={styles.sessionTitleRow}>
                          <Text style={styles.sessionTime}>
                            {formatSessionTimestamp(session.startedAt)}
                          </Text>
                          {session.isActive ? (
                            <View style={styles.activeBadge}>
                              <Text style={styles.activeBadgeText}>LIVE</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={styles.sessionSub}>
                          {session.isActive
                            ? 'Currently active in app'
                            : `Ended ${formatSessionTimestamp(session.endedAt)}`}
                        </Text>
                      </View>
                      <Text style={styles.sessionDuration}>
                        {formatActiveDuration(session.durationSec)}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.historyEmptyText}>
                  No recorded sessions yet.
                </Text>
              )}
            </View>
          </View>
        ) : section === 'Downloaded' ? (
          <View style={styles.songsList}>
            {MOCK_TRACKS.slice(0, 6).map((track) => (
              <TrackRow
                key={track.id}
                track={track}
                isActive={currentTrack.id === track.id}
                isPlaying={isPlaying && currentTrack.id === track.id}
                isSaved={isTrackLiked(track.id)}
                onSavePress={() => void toggleSaveTrack(track)}
                onPress={() => selectTrack(track, section, MOCK_TRACKS)}
              />
            ))}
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
      <AccountModal
        visible={accountOpen}
        onClose={() => setAccountOpen(false)}
      />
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
  userIdLabel: {
    color: AppleColors.textMuted,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBtn: {
    padding: 4,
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
  drillTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: 4,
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
  menuRightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  countBadge: {
    color: AppleColors.textSecondary,
    fontSize: 15,
    fontWeight: '500',
  },
  savedSection: {
    paddingTop: 22,
  },
  sectionHeaderInline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    marginBottom: 8,
  },
  seeAllText: {
    color: AppleColors.accentBright,
    fontSize: 15,
    fontWeight: '600',
  },
  emptySavedCard: {
    marginHorizontal: 18,
    padding: 14,
    borderRadius: 12,
    backgroundColor: AppleColors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: AppleColors.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  emptySavedText: {
    flex: 1,
    gap: 2,
  },
  emptySavedTitle: {
    color: AppleColors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  emptySavedSub: {
    color: AppleColors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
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
  historyWrap: {
    paddingHorizontal: 18,
    gap: 18,
  },
  historyStatsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  historyStatCard: {
    flex: 1,
    backgroundColor: AppleColors.surface,
    borderRadius: 14,
    padding: 14,
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: AppleColors.borderSubtle,
  },
  historyStatLabel: {
    color: AppleColors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  historyStatValue: {
    color: AppleColors.textPrimary,
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  currentSessionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: AppleColors.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: AppleColors.borderSubtle,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: AppleColors.accentBright,
  },
  currentSessionLabel: {
    flex: 1,
    color: AppleColors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  currentSessionValue: {
    color: AppleColors.accentBright,
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  historySection: {
    gap: 10,
  },
  historySectionTitle: {
    color: AppleColors.textPrimary,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  historyCardGroup: {
    backgroundColor: AppleColors.surface,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: AppleColors.borderSubtle,
    overflow: 'hidden',
  },
  historyRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: AppleColors.separator,
  },
  dailyRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  dailyTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dailyDate: {
    color: AppleColors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  dailyTime: {
    color: AppleColors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  dailyBarTrack: {
    height: 5,
    borderRadius: 2.5,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    overflow: 'hidden',
  },
  dailyBarFill: {
    height: '100%',
    borderRadius: 2.5,
    backgroundColor: AppleColors.accentBright,
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  sessionMeta: {
    flex: 1,
    gap: 2,
  },
  sessionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sessionTime: {
    color: AppleColors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  activeBadge: {
    backgroundColor: AppleColors.accentSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  activeBadgeText: {
    color: AppleColors.accentBright,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  sessionSub: {
    color: AppleColors.textSecondary,
    fontSize: 12.5,
  },
  sessionDuration: {
    color: AppleColors.textPrimary,
    fontSize: 14.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  historyEmptyText: {
    color: AppleColors.textSecondary,
    fontSize: 13.5,
  },
});
