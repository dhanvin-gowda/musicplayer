import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountModal } from '@/components/apple-music/account-modal';
import { Artwork } from '@/components/apple-music/artwork';
import {
  AppleColors,
  BOTTOM_OVERLAY_HEIGHT,
} from '@/constants/apple-music-theme';
import {
  getTrackById,
  HOME_SECTIONS,
  MOCK_COLLECTIONS,
  TOP_PICKS_IDS,
} from '@/data/mock-spotify';
import { useAudioPlayer } from '@/hooks/useAudioPlayer';
import { useAuthStore } from '@/store/authStore';

export default function AppleMusicHomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { selectTrack } = useAudioPlayer();
  const user = useAuthStore((s) => s.user);
  const [accountOpen, setAccountOpen] = useState(false);

  const userInitial = (
    user?.fullName?.trim() ||
    user?.email?.trim() ||
    'A'
  )
    .charAt(0)
    .toUpperCase();

  const openCollection = (collectionId: string) => {
    router.push({
      pathname: '/playlist/[id]',
      params: { id: collectionId },
    });
  };

  const quickPlayCollection = (collectionId: string) => {
    const item = MOCK_COLLECTIONS[collectionId];
    if (!item || item.trackIds.length === 0) return;
    const queue = item.trackIds.map((tid) => getTrackById(tid));
    selectTrack(queue[0], item.title, queue);
  };

  return (
    <View style={styles.root}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, 14) + 8,
          paddingBottom: BOTTOM_OVERLAY_HEIGHT + insets.bottom + 20,
        }}>
        {/* Large Apple Music Header */}
        <View style={styles.headerRow}>
          <Text style={styles.largeTitle}>Home</Text>
          <Pressable
            onPress={() => setAccountOpen(true)}
            style={({ pressed }) => [styles.avatarBtn, pressed && styles.pressedFade]}>
            <LinearGradient
              colors={[AppleColors.accentBright, '#9E0B22']}
              style={styles.avatarCircle}>
              <Text style={styles.avatarInitial}>{userInitial}</Text>
            </LinearGradient>
          </Pressable>
        </View>

        {/* Top Picks for You (Apple Music Signature Tall Cards) */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Top Picks for You</Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.topPicksRow}>
            {TOP_PICKS_IDS.map((id) => {
              const item = MOCK_COLLECTIONS[id];
              if (!item) return null;

              return (
                <View key={item.id} style={styles.topPickWrapper}>
                  <Text numberOfLines={1} style={styles.topPickEyebrow}>
                    {item.eyebrow ?? item.savesLabel}
                  </Text>
                  <Pressable
                    onPress={() => openCollection(item.id)}
                    style={({ pressed }) => [
                      styles.topPickCard,
                      pressed && styles.cardPressed,
                    ]}>
                    <View style={styles.topPickArtStage}>
                      <Artwork
                        cover={item.cover}
                        size={252}
                        borderRadius={0}
                      />
                    </View>

                    <LinearGradient
                      colors={[
                        'rgba(28, 28, 30, 0.25)',
                        item.cover.accentColor,
                        'rgba(18, 18, 22, 0.96)',
                      ]}
                      locations={[0, 0.45, 1]}
                      style={styles.topPickFooter}>
                      <View style={styles.topPickFooterText}>
                        <Text numberOfLines={1} style={styles.topPickTitle}>
                          {item.title}
                        </Text>
                        <Text numberOfLines={2} style={styles.topPickSub}>
                          {item.subtitle}
                        </Text>
                      </View>
                      <Pressable
                        hitSlop={10}
                        onPress={(e) => {
                          e.stopPropagation();
                          quickPlayCollection(item.id);
                        }}
                        style={styles.topPickPlayBtn}>
                        <Ionicons
                          name="play"
                          size={15}
                          color="#FFFFFF"
                          style={{ marginLeft: 2 }}
                        />
                      </Pressable>
                    </LinearGradient>
                  </Pressable>
                </View>
              );
            })}
          </ScrollView>
        </View>

        {/* Horizontal Apple Music Shelves */}
        {HOME_SECTIONS.map((section) => (
          <View key={section.id} style={styles.sectionBlock}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={AppleColors.textSecondary}
              />
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.carouselRow}>
              {section.itemIds.map((itemId) => {
                const item = MOCK_COLLECTIONS[itemId];
                if (!item) return null;
                const isArtist = item.kind === 'artist';
                const cardSize = section.compact ? 142 : 164;

                return (
                  <Pressable
                    key={`${section.id}-${item.id}`}
                    onPress={() => openCollection(item.id)}
                    style={({ pressed }) => [
                      styles.carouselCard,
                      { width: cardSize },
                      pressed && styles.cardPressed,
                    ]}>
                    <View style={styles.cardArtWrap}>
                      <Artwork
                        cover={item.cover}
                        size={cardSize}
                        rounded={isArtist}
                        borderRadius={isArtist ? cardSize / 2 : 10}
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.cardTitle,
                        isArtist && styles.cardTitleCentered,
                      ]}>
                      {item.title}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.cardSubtitle,
                        isArtist && styles.cardTitleCentered,
                      ]}>
                      {item.creator}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ))}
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
    paddingBottom: 14,
  },
  largeTitle: {
    color: AppleColors.textPrimary,
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  avatarBtn: {
    padding: 2,
  },
  avatarCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  pressedFade: {
    opacity: 0.72,
  },
  sectionBlock: {
    marginTop: 18,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 18,
    marginBottom: 12,
  },
  sectionTitle: {
    color: AppleColors.textPrimary,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
    paddingHorizontal: 18,
    marginBottom: 10,
  },
  topPicksRow: {
    paddingHorizontal: 18,
    gap: 14,
  },
  topPickWrapper: {
    width: 252,
    gap: 6,
  },
  topPickEyebrow: {
    color: AppleColors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  topPickCard: {
    width: 252,
    height: 316,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: AppleColors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: AppleColors.borderSubtle,
  },
  topPickArtStage: {
    flex: 1,
    overflow: 'hidden',
  },
  topPickFooter: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 10,
  },
  topPickFooterText: {
    flex: 1,
    gap: 2,
  },
  topPickTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  topPickSub: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 12.5,
    lineHeight: 16,
  },
  topPickPlayBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  carouselRow: {
    paddingHorizontal: 18,
    gap: 12,
  },
  carouselCard: {
    gap: 5,
  },
  cardArtWrap: {
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  cardPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.985 }],
  },
  cardTitle: {
    color: AppleColors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    marginTop: 2,
    letterSpacing: -0.1,
  },
  cardTitleCentered: {
    textAlign: 'center',
  },
  cardSubtitle: {
    color: AppleColors.textSecondary,
    fontSize: 12.5,
  },
});
