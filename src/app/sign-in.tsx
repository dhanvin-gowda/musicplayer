import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  AuthAlertDialog,
  AuthBanner,
  AuthInput,
  AuthPrimaryButton,
  AuthScaffold,
  AuthSecondaryButton,
  type AuthAlertDialogState,
} from '@/components/apple-music/auth-scaffold';
import { AppleColors } from '@/constants/apple-music-theme';
import { useAuthStore } from '@/store/authStore';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignInScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const isLoading = useAuthStore((s) => s.isLoading);
  const signInWithEmail = useAuthStore((s) => s.signInWithEmail);

  const [email, setEmail] = useState(
    typeof params.email === 'string' ? params.email : ''
  );
  const [password, setPassword] = useState('');
  const [banner, setBanner] = useState<{
    tone: 'error' | 'info' | 'warning';
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);

  const [alertDialog, setAlertDialog] = useState<AuthAlertDialogState>({
    visible: false,
    title: '',
    message: '',
  });

  useEffect(() => {
    if (typeof params.email === 'string' && params.email.trim()) {
      setEmail(params.email.trim());
    }
  }, [params.email]);

  const goToSignUp = (prefillEmail?: string) => {
    const clean = (prefillEmail ?? email).trim();
    if (clean) {
      router.replace({ pathname: '/sign-up', params: { email: clean } });
    } else {
      router.replace('/sign-up');
    }
  };

  const handleSignIn = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setBanner({
        tone: 'error',
        message: 'Please enter a valid email address.',
      });
      return;
    }

    if (!password) {
      setBanner({
        tone: 'error',
        message: 'Please enter your password.',
      });
      return;
    }

    setBanner(null);
    const result = await signInWithEmail(cleanEmail, password);

    if (result.status === 'signed_in') {
      router.replace('/(tabs)');
      return;
    }

    if (result.status === 'not_found') {
      setBanner({
        tone: 'warning',
        message: result.message,
        actionLabel: 'Go to Sign Up',
        onAction: () => goToSignUp(cleanEmail),
      });
      setAlertDialog({
        visible: true,
        title: 'Account Not Found',
        message: result.message,
        primaryLabel: 'Go to Sign Up',
        onPrimary: () => goToSignUp(cleanEmail),
        dismissLabel: 'Stay on Sign In',
      });
      return;
    }

    setBanner({
      tone: 'error',
      message: result.message,
    });
  };

  return (
    <AuthScaffold
      mode="sign-in"
      title="Welcome Back"
      subtitle="Sign in to access your music player and synced library."
      switchEmail={email}>
      {banner ? (
        <AuthBanner
          tone={banner.tone}
          message={banner.message}
          actionLabel={banner.actionLabel}
          onAction={banner.onAction}
        />
      ) : null}

      <AuthInput
        label="Email Address"
        icon="mail-outline"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        editable={!isLoading}
      />

      <AuthInput
        label="Password"
        icon="lock-closed-outline"
        value={password}
        onChangeText={setPassword}
        placeholder="Enter your password"
        secureTextEntry
        autoComplete="password"
        textContentType="password"
        returnKeyType="done"
        onSubmitEditing={() => void handleSignIn()}
        editable={!isLoading}
      />

      <AuthPrimaryButton
        label="Sign In"
        icon="log-in-outline"
        loading={isLoading}
        onPress={() => void handleSignIn()}
      />

      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>New to MusicPlayer?</Text>
        <View style={styles.dividerLine} />
      </View>

      <AuthSecondaryButton
        label="Create an Account (Sign Up)"
        icon="person-add-outline"
        onPress={() => goToSignUp()}
      />

      <AuthAlertDialog
        state={alertDialog}
        onDismiss={() => setAlertDialog((prev) => ({ ...prev, visible: false }))}
      />
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: AppleColors.separator,
  },
  dividerText: {
    color: AppleColors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
});
