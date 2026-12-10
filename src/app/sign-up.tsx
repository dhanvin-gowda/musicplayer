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

export default function SignUpScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const isLoading = useAuthStore((s) => s.isLoading);
  const jwtToken = useAuthStore((s) => s.jwtToken);
  const signUpWithEmail = useAuthStore((s) => s.signUpWithEmail);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(
    typeof params.email === 'string' ? params.email : ''
  );
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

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

  useEffect(() => {
    if (jwtToken) {
      router.replace('/(tabs)');
    }
  }, [jwtToken, router]);

  const goToSignIn = (prefillEmail?: string) => {
    const clean = (prefillEmail ?? email).trim();
    if (clean) {
      router.replace({ pathname: '/sign-in', params: { email: clean } });
    } else {
      router.replace('/sign-in');
    }
  };

  const handleSignUp = async () => {
    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      setBanner({
        tone: 'error',
        message: 'Please enter your full name.',
      });
      return;
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
      setBanner({
        tone: 'error',
        message: 'Please enter a valid email address.',
      });
      return;
    }

    if (password.length < 6) {
      setBanner({
        tone: 'error',
        message: 'Password must be at least 6 characters long.',
      });
      return;
    }

    if (password !== confirmPassword) {
      setBanner({
        tone: 'error',
        message: 'Passwords do not match.',
      });
      return;
    }

    setBanner(null);
    const result = await signUpWithEmail({
      fullName: cleanName,
      email: cleanEmail,
      password,
    });

    if (result.status === 'signed_in') {
      router.replace('/(tabs)');
      return;
    }

    if (result.status === 'already_exists') {
      setBanner({
        tone: 'warning',
        message: result.message,
        actionLabel: 'Go to Sign In',
        onAction: () => goToSignIn(cleanEmail),
      });
      setAlertDialog({
        visible: true,
        title: 'Email Already Registered',
        message: result.message,
        primaryLabel: 'Go to Sign In',
        onPrimary: () => goToSignIn(cleanEmail),
        dismissLabel: 'Stay on Sign Up',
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
      mode="sign-up"
      title="Create Account"
      subtitle="Sign up to sync your saved music library across devices."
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
        label="Full Name"
        icon="person-outline"
        value={fullName}
        onChangeText={setFullName}
        placeholder="Alex Rivera"
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        editable={!isLoading}
      />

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
        placeholder="At least 6 characters"
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
        editable={!isLoading}
      />

      <AuthInput
        label="Confirm Password"
        icon="checkmark-circle-outline"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        placeholder="Re-enter your password"
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="done"
        onSubmitEditing={() => void handleSignUp()}
        editable={!isLoading}
      />

      <AuthPrimaryButton
        label="Create Account"
        icon="person-add-outline"
        loading={isLoading}
        onPress={() => void handleSignUp()}
      />

      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>Already have an account?</Text>
        <View style={styles.dividerLine} />
      </View>

      <AuthSecondaryButton
        label="Sign In Instead"
        icon="log-in-outline"
        onPress={() => goToSignIn()}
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
