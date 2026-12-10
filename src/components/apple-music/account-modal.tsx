import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { LiquidGlassSurface } from '@/components/apple-music/liquid-glass-surface';
import { AppleColors, GlassTokens } from '@/constants/apple-music-theme';
import { useAudioPlayer } from '@/hooks/useAudioPlayer';
import { useAuthStore } from '@/store/authStore';

interface AccountModalProps {
  visible: boolean;
  onClose: () => void;
}

function formatRemainingJwtTime(expiresAt: number | null): string {
  if (!expiresAt) return 'Active session';
  const remainingMs = Math.max(0, expiresAt - Date.now());
  if (remainingMs === 0) return 'Expired';

  const totalHours = Math.floor(remainingMs / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;

  if (days > 0) {
    return `JWT valid • ${days}d ${hours}h left`;
  }
  const mins = Math.max(1, Math.floor((remainingMs / (1000 * 60)) % 60));
  return `JWT valid • ${hours}h ${mins}m left`;
}

export function AccountModal({ visible, onClose }: AccountModalProps) {
  const user = useAuthStore((s) => s.user);
  const tokenExpiresAt = useAuthStore((s) => s.tokenExpiresAt);
  const isLoading = useAuthStore((s) => s.isLoading);
  const signOut = useAuthStore((s) => s.signOut);
  const { savedSongs } = useAudioPlayer();

  const displayName =
    user?.fullName?.trim() || user?.email?.split('@')[0] || 'Music Lover';
  const initial = displayName.charAt(0).toUpperCase();

  const validityLabel = useMemo(
    () => formatRemainingJwtTime(tokenExpiresAt),
    [tokenExpiresAt]
  );

  const handleSignOut = async () => {
    await signOut();
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable onPress={(e) => e.stopPropagation()} style={styles.cardWrap}>
          <LiquidGlassSurface
            borderRadius={26}
            variant="regular"
            style={styles.card}
            contentStyle={styles.content}>
            <View style={styles.topRow}>
              <Text style={styles.sheetTitle}>Account</Text>
              <Pressable hitSlop={10} onPress={onClose} style={styles.closeBtn}>
                <Ionicons
                  name="close"
                  size={18}
                  color={AppleColors.textSecondary}
                />
              </Pressable>
            </View>

            <View style={styles.profileRow}>
              <LinearGradient
                colors={[AppleColors.accentBright, '#9E0B22']}
                style={styles.avatarCircle}>
                <Text style={styles.avatarInitial}>{initial}</Text>
              </LinearGradient>
              <View style={styles.profileMeta}>
                <Text numberOfLines={1} style={styles.profileName}>
                  {displayName}
                </Text>
                <Text numberOfLines={1} style={styles.profileEmail}>
                  {user?.email || ''}
                </Text>
              </View>
            </View>

            <View style={styles.statsGroup}>
              <View style={styles.statRow}>
                <Ionicons
                  name="shield-checkmark-outline"
                  size={17}
                  color={AppleColors.accentBright}
                />
                <Text style={styles.statLabel}>{validityLabel}</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statRow}>
                <Ionicons
                  name="musical-notes-outline"
                  size={17}
                  color={AppleColors.accentBright}
                />
                <Text style={styles.statLabel}>
                  {savedSongs.length} saved{' '}
                  {savedSongs.length === 1 ? 'track' : 'tracks'} in Supabase
                </Text>
              </View>
            </View>

            <Pressable
              disabled={isLoading}
              onPress={() => void handleSignOut()}
              style={({ pressed }) => [
                styles.signOutBtn,
                pressed && styles.signOutBtnPressed,
              ]}>
              {isLoading ? (
                <ActivityIndicator size="small" color={AppleColors.accentBright} />
              ) : (
                <>
                  <Ionicons
                    name="log-out-outline"
                    size={18}
                    color={AppleColors.accentBright}
                  />
                  <Text style={styles.signOutText}>Sign Out</Text>
                </>
              )}
            </Pressable>
          </LiquidGlassSurface>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  cardWrap: {
    width: '100%',
    maxWidth: 380,
    alignSelf: 'center',
  },
  card: {
    shadowColor: '#000',
    shadowOpacity: 0.55,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  },
  content: {
    padding: 20,
    gap: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: {
    color: AppleColors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
  },
  profileMeta: {
    flex: 1,
    gap: 2,
  },
  profileName: {
    color: AppleColors.textPrimary,
    fontSize: 17,
    fontWeight: '700',
  },
  profileEmail: {
    color: AppleColors.textSecondary,
    fontSize: 13.5,
  },
  statsGroup: {
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: GlassTokens.borderRim,
    overflow: 'hidden',
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  statDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: AppleColors.separator,
  },
  statLabel: {
    color: AppleColors.textPrimary,
    fontSize: 13.5,
    fontWeight: '500',
  },
  signOutBtn: {
    height: 46,
    borderRadius: 14,
    backgroundColor: AppleColors.accentSoft,
    borderWidth: 1,
    borderColor: 'rgba(250, 36, 60, 0.35)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  signOutBtnPressed: {
    opacity: 0.78,
  },
  signOutText: {
    color: AppleColors.accentBright,
    fontSize: 15.5,
    fontWeight: '700',
  },
});
