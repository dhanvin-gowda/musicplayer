import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LiquidGlassSurface } from '@/components/apple-music/liquid-glass-surface';
import {
  AppleColors,
  BOTTOM_OVERLAY_HEIGHT,
  GlassTokens,
} from '@/constants/apple-music-theme';
import {
  createRoom,
  joinRoomByCode,
  type RoomRecord,
} from '@/services/roomService';
import { useAuthStore } from '@/store/authStore';

type RoomMode = 'idle' | 'create' | 'join';

const EMPTY_DIGITS = ['', '', '', '', '', ''];

function formatExpiryLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Valid for 6 hours';
  return `Valid for 6 hours (until ${date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })})`;
}

export default function RoomScreen() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const jwtToken = useAuthStore((s) => s.jwtToken);

  const [mode, setMode] = useState<RoomMode>('idle');
  const [isCreating, setIsCreating] = useState(false);
  const [createdRoom, setCreatedRoom] = useState<RoomRecord | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [digits, setDigits] = useState<string[]>(EMPTY_DIGITS);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinedRoom, setJoinedRoom] = useState<RoomRecord | null>(null);
  const [joinedModalVisible, setJoinedModalVisible] = useState(false);

  const inputRefs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);

  const handleCreatePress = async () => {
    setMode('create');
    setCreateError(null);
    setCopied(false);

    const uid = user?.id?.trim();
    if (!uid) {
      setCreateError('Please sign in first to generate a room code.');
      return;
    }

    setIsCreating(true);
    try {
      const room = await createRoom(uid, jwtToken);
      setCreatedRoom(room);
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : 'Unable to create room.'
      );
    } finally {
      setIsCreating(false);
    }
  };

  const handleOpenJoinPress = () => {
    setMode('join');
    setJoinError(null);
    setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 80);
  };

  const handleCopyCode = async () => {
    if (!createdRoom?.code) return;
    try {
      if (
        Platform.OS === 'web' &&
        typeof navigator !== 'undefined' &&
        navigator.clipboard?.writeText
      ) {
        await navigator.clipboard.writeText(createdRoom.code);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDigitChange = (index: number, rawText: string) => {
    setJoinError(null);
    const numeric = rawText.replace(/\D/g, '');

    if (!numeric) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    // Handle pasting multiple digits (e.g., 6-digit code)
    if (numeric.length > 1) {
      const chars = numeric.slice(0, 6).split('');
      setDigits((prev) => {
        const next = [...prev];
        for (let i = 0; i < 6; i += 1) {
          if (i < chars.length) {
            next[i] = chars[i];
          }
        }
        return next;
      });
      const focusIdx = Math.min(5, chars.length);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[index] = numeric;
      return next;
    });

    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyPress = (index: number, key: string) => {
    if (key === 'Backspace' && !digits[index] && index > 0) {
      setDigits((prev) => {
        const next = [...prev];
        next[index - 1] = '';
        return next;
      });
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleJoinSubmit = async () => {
    const code = digits.join('');
    if (!/^\d{6}$/.test(code)) {
      setJoinError('Please enter all 6 numbers.');
      return;
    }

    setJoinError(null);
    setIsJoining(true);
    try {
      const room = await joinRoomByCode(code);
      setJoinedRoom(room);
      setJoinedModalVisible(true);
      if (Platform.OS !== 'web') {
        Alert.alert('Joined', `Successfully joined room ${room.code}.`);
      }
    } catch (err) {
      setJoinError(
        err instanceof Error
          ? err.message
          : 'Invalid or expired 6-digit room code.'
      );
    } finally {
      setIsJoining(false);
    }
  };

  return (
    <View style={styles.root}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, 14) + 8,
          paddingBottom: BOTTOM_OVERLAY_HEIGHT + insets.bottom + 24,
          paddingHorizontal: 18,
        }}>
        <Text style={styles.largeTitle}>Room</Text>
        <Text style={styles.subtitle}>
          Create a 6-digit room code valid for 6 hours or join an active room.
        </Text>

        {/* Primary Create & Join Buttons */}
        <View style={styles.actionsWrap}>
          <Pressable
            disabled={isCreating}
            onPress={() => void handleCreatePress()}
            style={({ pressed }) => [
              styles.primaryBtn,
              pressed && styles.pressed,
            ]}>
            <LinearGradient
              colors={[AppleColors.accentBright, '#C80F28']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.primaryGradient}>
              {isCreating ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons
                    name="add-circle-outline"
                    size={20}
                    color="#FFFFFF"
                  />
                  <Text style={styles.primaryLabel}>Create</Text>
                </>
              )}
            </LinearGradient>
          </Pressable>

          <Pressable
            onPress={handleOpenJoinPress}
            style={({ pressed }) => [pressed && styles.pressed]}>
            <LiquidGlassSurface
              borderRadius={16}
              variant="pill"
              interactive
              style={[
                styles.joinCard,
                mode === 'join' && styles.joinCardActive,
              ]}
              contentStyle={styles.joinContent}>
              <Ionicons
                name="enter-outline"
                size={20}
                color={
                  mode === 'join'
                    ? AppleColors.accentBright
                    : AppleColors.textPrimary
                }
              />
              <Text
                style={[
                  styles.joinLabel,
                  mode === 'join' && styles.joinLabelActive,
                ]}>
                Join
              </Text>
            </LiquidGlassSurface>
          </Pressable>
        </View>

        {/* Create Mode Output */}
        {mode === 'create' ? (
          <LiquidGlassSurface
            borderRadius={22}
            variant="regular"
            style={styles.panelCard}
            contentStyle={styles.panelContent}>
            <View style={styles.panelHeader}>
              <Text style={styles.panelTitle}>Your Room Code</Text>
              {createdRoom ? (
                <View style={styles.ttlBadge}>
                  <Ionicons
                    name="time-outline"
                    size={13}
                    color={AppleColors.accentBright}
                  />
                  <Text style={styles.ttlBadgeText}>6 Hours</Text>
                </View>
              ) : null}
            </View>

            {isCreating ? (
              <View style={styles.loadingState}>
                <ActivityIndicator
                  size="large"
                  color={AppleColors.accentBright}
                />
                <Text style={styles.loadingText}>
                  Generating 6-digit code...
                </Text>
              </View>
            ) : createError ? (
              <View style={styles.errorBanner}>
                <Ionicons
                  name="warning-outline"
                  size={18}
                  color={AppleColors.accentBright}
                />
                <Text style={styles.errorText}>{createError}</Text>
              </View>
            ) : createdRoom ? (
              <>
                <View style={styles.codeTilesRow}>
                  {createdRoom.code.split('').map((digit, idx) => (
                    <View key={`code-${idx}`} style={styles.codeTile}>
                      <Text style={styles.codeDigit}>{digit}</Text>
                    </View>
                  ))}
                </View>

                <Text style={styles.expiryMeta}>
                  {formatExpiryLabel(createdRoom.expiresAt)}
                </Text>
                <Text style={styles.hostMeta}>
                  Host ID: {createdRoom.hostUserId.slice(0, 8)}...
                </Text>

                {Platform.OS === 'web' ? (
                  <Pressable
                    onPress={() => void handleCopyCode()}
                    style={({ pressed }) => [
                      styles.copyBtn,
                      pressed && styles.pressed,
                    ]}>
                    <Ionicons
                      name={copied ? 'checkmark-outline' : 'copy-outline'}
                      size={16}
                      color={AppleColors.accentBright}
                    />
                    <Text style={styles.copyBtnText}>
                      {copied ? 'Copied Code' : 'Copy 6-Digit Code'}
                    </Text>
                  </Pressable>
                ) : null}
              </>
            ) : null}
          </LiquidGlassSurface>
        ) : null}

        {/* Join Mode: 6 Input Boxes + Join Button Below */}
        {mode === 'join' ? (
          <LiquidGlassSurface
            borderRadius={22}
            variant="regular"
            style={styles.panelCard}
            contentStyle={styles.panelContent}>
            <Text style={styles.panelTitle}>Enter 6-Digit Room Code</Text>
            <Text style={styles.panelSub}>
              Enter the 6 numbers shared by the room host.
            </Text>

            <View style={styles.otpRow}>
              {digits.map((digit, index) => (
                <TextInput
                  key={`otp-${index}`}
                  ref={(el) => {
                    inputRefs.current[index] = el;
                  }}
                  value={digit}
                  onChangeText={(text) => handleDigitChange(index, text)}
                  onKeyPress={({ nativeEvent }) =>
                    handleDigitKeyPress(index, nativeEvent.key)
                  }
                  onFocus={() => setFocusedIndex(index)}
                  onBlur={() => setFocusedIndex(null)}
                  keyboardType="number-pad"
                  maxLength={6}
                  selectTextOnFocus
                  textAlign="center"
                  placeholder="•"
                  placeholderTextColor={AppleColors.textMuted}
                  returnKeyType={index === 5 ? 'done' : 'next'}
                  onSubmitEditing={() => {
                    if (index === 5) void handleJoinSubmit();
                  }}
                  style={[
                    styles.otpBox,
                    focusedIndex === index && styles.otpBoxFocused,
                    Boolean(digit) && styles.otpBoxFilled,
                  ]}
                />
              ))}
            </View>

            {joinError ? (
              <View style={styles.errorBanner}>
                <Ionicons
                  name="warning-outline"
                  size={18}
                  color={AppleColors.accentBright}
                />
                <Text style={styles.errorText}>{joinError}</Text>
              </View>
            ) : null}

            {/* Single Join Button Below Six Boxes */}
            <Pressable
              disabled={isJoining}
              onPress={() => void handleJoinSubmit()}
              style={({ pressed }) => [
                styles.primaryBtn,
                isJoining && styles.disabledBtn,
                pressed && !isJoining && styles.pressed,
              ]}>
              <LinearGradient
                colors={[AppleColors.accentBright, '#C80F28']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.primaryGradient}>
                {isJoining ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={20}
                      color="#FFFFFF"
                    />
                    <Text style={styles.primaryLabel}>Join</Text>
                  </>
                )}
              </LinearGradient>
            </Pressable>
          </LiquidGlassSurface>
        ) : null}
      </ScrollView>

      {/* Cross-Platform Joined Alert Modal */}
      <Modal
        visible={joinedModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setJoinedModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <LiquidGlassSurface
            borderRadius={24}
            variant="regular"
            style={styles.modalCard}
            contentStyle={styles.modalContent}>
            <View style={styles.modalIconCircle}>
              <Ionicons
                name="checkmark-circle"
                size={30}
                color={AppleColors.accentBright}
              />
            </View>
            <Text style={styles.modalTitle}>Joined</Text>
            <Text style={styles.modalMessage}>
              {joinedRoom
                ? `You joined room ${joinedRoom.code}. ${formatExpiryLabel(joinedRoom.expiresAt)}.`
                : 'Successfully joined room.'}
            </Text>
            <Pressable
              onPress={() => setJoinedModalVisible(false)}
              style={({ pressed }) => [
                styles.modalOkBtn,
                pressed && styles.pressed,
              ]}>
              <LinearGradient
                colors={[AppleColors.accentBright, '#C80F28']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.modalOkGradient}>
                <Text style={styles.modalOkText}>OK</Text>
              </LinearGradient>
            </Pressable>
          </LiquidGlassSurface>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: AppleColors.background,
  },
  largeTitle: {
    color: AppleColors.textPrimary,
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  subtitle: {
    color: AppleColors.textSecondary,
    fontSize: 14,
    marginTop: 6,
    lineHeight: 20,
  },
  actionsWrap: {
    marginTop: 22,
    gap: 12,
  },
  primaryBtn: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  disabledBtn: {
    opacity: 0.65,
  },
  primaryGradient: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  primaryLabel: {
    color: '#FFFFFF',
    fontSize: 16.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  joinCard: {
    height: 52,
    borderColor: GlassTokens.borderRimBright,
  },
  joinCardActive: {
    borderColor: AppleColors.accentBright,
  },
  joinContent: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  joinLabel: {
    color: AppleColors.textPrimary,
    fontSize: 16.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  joinLabelActive: {
    color: AppleColors.accentBright,
  },
  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.99 }],
  },
  panelCard: {
    marginTop: 22,
  },
  panelContent: {
    padding: 18,
    gap: 14,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  panelTitle: {
    color: AppleColors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  panelSub: {
    color: AppleColors.textSecondary,
    fontSize: 13.5,
    marginTop: -6,
  },
  ttlBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: AppleColors.accentSoft,
  },
  ttlBadgeText: {
    color: AppleColors.accentBright,
    fontSize: 12,
    fontWeight: '700',
  },
  loadingState: {
    alignItems: 'center',
    paddingVertical: 18,
    gap: 10,
  },
  loadingText: {
    color: AppleColors.textSecondary,
    fontSize: 13.5,
    fontWeight: '500',
  },
  codeTilesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 4,
  },
  codeTile: {
    flex: 1,
    height: 56,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    borderWidth: 1,
    borderColor: GlassTokens.borderRimBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeDigit: {
    color: AppleColors.textPrimary,
    fontSize: 24,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  expiryMeta: {
    color: AppleColors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
  },
  hostMeta: {
    color: AppleColors.textMuted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: -8,
  },
  copyBtn: {
    height: 42,
    borderRadius: 12,
    backgroundColor: AppleColors.accentSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  copyBtnText: {
    color: AppleColors.accentBright,
    fontSize: 14,
    fontWeight: '700',
  },
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginVertical: 4,
  },
  otpBox: {
    flex: 1,
    height: 56,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    color: AppleColors.textPrimary,
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  otpBoxFocused: {
    borderColor: AppleColors.accentBright,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  otpBoxFilled: {
    borderColor: GlassTokens.borderRimBright,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: AppleColors.accentSoft,
    borderWidth: 1,
    borderColor: 'rgba(252, 60, 68, 0.4)',
  },
  errorText: {
    flex: 1,
    color: AppleColors.textPrimary,
    fontSize: 13,
    lineHeight: 18,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    alignSelf: 'center',
  },
  modalContent: {
    padding: 22,
    alignItems: 'center',
    gap: 12,
  },
  modalIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: AppleColors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    color: AppleColors.textPrimary,
    fontSize: 21,
    fontWeight: '800',
  },
  modalMessage: {
    color: AppleColors.textSecondary,
    fontSize: 14.5,
    lineHeight: 20,
    textAlign: 'center',
  },
  modalOkBtn: {
    width: '100%',
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 4,
  },
  modalOkGradient: {
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOkText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
  },
});
