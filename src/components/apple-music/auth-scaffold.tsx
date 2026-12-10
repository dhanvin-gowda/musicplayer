import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LiquidGlassSurface } from '@/components/apple-music/liquid-glass-surface';
import { AppleColors, GlassTokens } from '@/constants/apple-music-theme';

interface AuthScaffoldProps {
  mode: 'sign-in' | 'sign-up';
  title: string;
  subtitle: string;
  switchEmail?: string;
  children: React.ReactNode;
}

export function AuthScaffold({
  mode,
  title,
  subtitle,
  switchEmail,
  children,
}: AuthScaffoldProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const navigateMode = (target: 'sign-in' | 'sign-up') => {
    if (target === mode) return;
    const cleanEmail = switchEmail?.trim();
    if (cleanEmail) {
      router.replace({
        pathname: target === 'sign-in' ? '/sign-in' : '/sign-up',
        params: { email: cleanEmail },
      });
    } else {
      router.replace(target === 'sign-in' ? '/sign-in' : '/sign-up');
    }
  };

  return (
    <View style={styles.root}>
      <LinearGradient
        pointerEvents="none"
        colors={[
          'rgba(250, 36, 60, 0.34)',
          'rgba(120, 18, 48, 0.16)',
          AppleColors.background,
        ]}
        locations={[0, 0.36, 0.78]}
        style={styles.topGlow}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: Math.max(insets.top, 24) + 18,
              paddingBottom: Math.max(insets.bottom, 24) + 24,
            },
          ]}>
          <View style={styles.container}>
            {/* Brand Header */}
            <View style={styles.brandBlock}>
              <LinearGradient
                colors={[AppleColors.accentBright, '#A80B26']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.logoBadge}>
                <Ionicons name="musical-notes" size={30} color="#FFFFFF" />
              </LinearGradient>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.subtitle}>{subtitle}</Text>
            </View>

            {/* Segmented Mode Switcher */}
            <LiquidGlassSurface
              borderRadius={16}
              variant="pill"
              style={styles.segmentWrap}
              contentStyle={styles.segmentRow}>
              <Pressable
                onPress={() => navigateMode('sign-in')}
                style={[
                  styles.segmentBtn,
                  mode === 'sign-in' && styles.segmentBtnActive,
                ]}>
                <Text
                  style={[
                    styles.segmentLabel,
                    mode === 'sign-in' && styles.segmentLabelActive,
                  ]}>
                  Sign In
                </Text>
              </Pressable>
              <Pressable
                onPress={() => navigateMode('sign-up')}
                style={[
                  styles.segmentBtn,
                  mode === 'sign-up' && styles.segmentBtnActive,
                ]}>
                <Text
                  style={[
                    styles.segmentLabel,
                    mode === 'sign-up' && styles.segmentLabelActive,
                  ]}>
                  Sign Up
                </Text>
              </Pressable>
            </LiquidGlassSurface>

            {/* Main Liquid Glass Auth Card */}
            <LiquidGlassSurface
              borderRadius={26}
              variant="regular"
              style={styles.card}
              contentStyle={styles.cardContent}>
              {children}
            </LiquidGlassSurface>

            <View style={styles.securityFooter}>
              <Ionicons
                name="shield-checkmark-outline"
                size={14}
                color={AppleColors.textMuted}
              />
              <Text style={styles.securityText}>
                Protected by 7-day JWT session authentication
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

interface AuthInputProps {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  secureTextEntry?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: TextInputProps['autoCapitalize'];
  autoComplete?: TextInputProps['autoComplete'];
  textContentType?: TextInputProps['textContentType'];
  returnKeyType?: TextInputProps['returnKeyType'];
  onSubmitEditing?: () => void;
  editable?: boolean;
}

export function AuthInput({
  label,
  icon,
  value,
  onChangeText,
  placeholder,
  secureTextEntry = false,
  keyboardType = 'default',
  autoCapitalize = 'none',
  autoComplete,
  textContentType,
  returnKeyType = 'next',
  onSubmitEditing,
  editable = true,
}: AuthInputProps) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(secureTextEntry);

  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View
        style={[
          styles.inputBox,
          focused && styles.inputBoxFocused,
          !editable && styles.inputBoxDisabled,
        ]}>
        <Ionicons
          name={icon}
          size={18}
          color={focused ? AppleColors.accentBright : AppleColors.textSecondary}
        />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={AppleColors.textMuted}
          secureTextEntry={secureTextEntry && hidden}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          autoComplete={autoComplete}
          textContentType={textContentType}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          editable={editable}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={styles.input}
        />
        {secureTextEntry ? (
          <Pressable
            hitSlop={10}
            onPress={() => setHidden((prev) => !prev)}
            style={styles.eyeBtn}>
            <Ionicons
              name={hidden ? 'eye-outline' : 'eye-off-outline'}
              size={18}
              color={AppleColors.textSecondary}
            />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function AuthPrimaryButton({
  label,
  loading = false,
  disabled = false,
  onPress,
  icon,
}: {
  label: string;
  loading?: boolean;
  disabled?: boolean;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <Pressable
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primaryBtn,
        (disabled || loading) && styles.primaryBtnDisabled,
        pressed && !disabled && !loading && styles.btnPressed,
      ]}>
      <LinearGradient
        colors={[AppleColors.accentBright, '#C80F28']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.primaryBtnGradient}>
        {loading ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <>
            {icon ? <Ionicons name={icon} size={18} color="#FFFFFF" /> : null}
            <Text style={styles.primaryBtnText}>{label}</Text>
          </>
        )}
      </LinearGradient>
    </Pressable>
  );
}

export function AuthSecondaryButton({
  label,
  onPress,
  icon,
}: {
  label: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.secondaryBtn,
        pressed && styles.secondaryBtnPressed,
      ]}>
      {icon ? (
        <Ionicons name={icon} size={17} color={AppleColors.accentBright} />
      ) : null}
      <Text style={styles.secondaryBtnText}>{label}</Text>
    </Pressable>
  );
}

export function AuthBanner({
  tone = 'error',
  message,
  actionLabel,
  onAction,
}: {
  tone?: 'error' | 'info' | 'warning';
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const iconName: keyof typeof Ionicons.glyphMap =
    tone === 'info'
      ? 'mail-unread-outline'
      : tone === 'warning'
        ? 'alert-circle-outline'
        : 'warning-outline';

  const toneColor =
    tone === 'info'
      ? '#64D2FF'
      : tone === 'warning'
        ? '#FFD60A'
        : AppleColors.accentBright;

  return (
    <View
      style={[
        styles.banner,
        tone === 'info'
          ? styles.bannerInfo
          : tone === 'warning'
            ? styles.bannerWarning
            : styles.bannerError,
      ]}>
      <View style={styles.bannerHeader}>
        <Ionicons name={iconName} size={18} color={toneColor} />
        <Text style={styles.bannerText}>{message}</Text>
      </View>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} style={styles.bannerActionBtn}>
          <Text style={[styles.bannerActionText, { color: toneColor }]}>
            {actionLabel}
          </Text>
          <Ionicons name="arrow-forward" size={14} color={toneColor} />
        </Pressable>
      ) : null}
    </View>
  );
}

export interface AuthAlertDialogState {
  visible: boolean;
  title: string;
  message: string;
  primaryLabel?: string;
  onPrimary?: () => void;
  dismissLabel?: string;
}

export function AuthAlertDialog({
  state,
  onDismiss,
}: {
  state: AuthAlertDialogState;
  onDismiss: () => void;
}) {
  if (!state.visible) return null;

  return (
    <Modal
      visible={state.visible}
      transparent
      animationType="fade"
      onRequestClose={onDismiss}>
      <View style={styles.modalBackdrop}>
        <LiquidGlassSurface
          borderRadius={24}
          variant="regular"
          style={styles.modalCard}
          contentStyle={styles.modalContent}>
          <View style={styles.modalIconCircle}>
            <Ionicons
              name="notifications-outline"
              size={24}
              color={AppleColors.accentBright}
            />
          </View>
          <Text style={styles.modalTitle}>{state.title}</Text>
          <Text style={styles.modalMessage}>{state.message}</Text>

          <View style={styles.modalActions}>
            {state.primaryLabel && state.onPrimary ? (
              <AuthPrimaryButton
                label={state.primaryLabel}
                onPress={() => {
                  onDismiss();
                  state.onPrimary?.();
                }}
              />
            ) : null}
            <Pressable
              onPress={onDismiss}
              style={({ pressed }) => [
                styles.modalDismissBtn,
                pressed && styles.secondaryBtnPressed,
              ]}>
              <Text style={styles.modalDismissText}>
                {state.dismissLabel ?? (state.primaryLabel ? 'Stay Here' : 'OK')}
              </Text>
            </Pressable>
          </View>
        </LiquidGlassSurface>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: AppleColors.background,
  },
  flex: {
    flex: 1,
  },
  topGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 380,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  container: {
    width: '100%',
    maxWidth: 430,
    alignSelf: 'center',
    gap: 18,
  },
  brandBlock: {
    alignItems: 'center',
    gap: 8,
  },
  logoBadge: {
    width: 62,
    height: 62,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: AppleColors.accent,
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    marginBottom: 4,
  },
  title: {
    color: AppleColors.textPrimary,
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.7,
    textAlign: 'center',
  },
  subtitle: {
    color: AppleColors.textSecondary,
    fontSize: 14.5,
    lineHeight: 20,
    textAlign: 'center',
    paddingHorizontal: 10,
  },
  segmentWrap: {
    height: 46,
  },
  segmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
    gap: 4,
    height: 46,
  },
  segmentBtn: {
    flex: 1,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: GlassTokens.luminousActiveFill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: GlassTokens.borderRimBright,
  },
  segmentLabel: {
    color: AppleColors.textSecondary,
    fontSize: 14.5,
    fontWeight: '600',
  },
  segmentLabelActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  card: {
    shadowColor: '#000000',
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  },
  cardContent: {
    padding: 20,
    gap: 16,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    color: AppleColors.textSecondary,
    fontSize: 12.5,
    fontWeight: '600',
    letterSpacing: 0.2,
    marginLeft: 2,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  inputBoxFocused: {
    borderColor: AppleColors.accentBright,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
  },
  inputBoxDisabled: {
    opacity: 0.6,
  },
  input: {
    flex: 1,
    color: AppleColors.textPrimary,
    fontSize: 15.5,
    paddingVertical: 0,
  },
  eyeBtn: {
    padding: 4,
  },
  primaryBtn: {
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 2,
  },
  primaryBtnDisabled: {
    opacity: 0.6,
  },
  primaryBtnGradient: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  btnPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },
  secondaryBtn: {
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: GlassTokens.borderRim,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryBtnPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  secondaryBtnText: {
    color: AppleColors.textPrimary,
    fontSize: 14.5,
    fontWeight: '600',
  },
  banner: {
    borderRadius: 14,
    padding: 12,
    gap: 8,
    borderWidth: 1,
  },
  bannerError: {
    backgroundColor: 'rgba(250, 36, 60, 0.14)',
    borderColor: 'rgba(252, 60, 68, 0.40)',
  },
  bannerWarning: {
    backgroundColor: 'rgba(255, 214, 10, 0.10)',
    borderColor: 'rgba(255, 214, 10, 0.35)',
  },
  bannerInfo: {
    backgroundColor: 'rgba(100, 210, 255, 0.12)',
    borderColor: 'rgba(100, 210, 255, 0.36)',
  },
  bannerHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bannerText: {
    flex: 1,
    color: AppleColors.textPrimary,
    fontSize: 13.5,
    lineHeight: 19,
  },
  bannerActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    marginLeft: 26,
    paddingVertical: 2,
  },
  bannerActionText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  securityFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  securityText: {
    color: AppleColors.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    alignSelf: 'center',
  },
  modalContent: {
    padding: 22,
    alignItems: 'center',
    gap: 12,
  },
  modalIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: AppleColors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    color: AppleColors.textPrimary,
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
  },
  modalMessage: {
    color: AppleColors.textSecondary,
    fontSize: 14.5,
    lineHeight: 20,
    textAlign: 'center',
  },
  modalActions: {
    width: '100%',
    gap: 8,
    marginTop: 4,
  },
  modalDismissBtn: {
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
  },
  modalDismissText: {
    color: AppleColors.textSecondary,
    fontSize: 14.5,
    fontWeight: '600',
  },
});
