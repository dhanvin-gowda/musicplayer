import '@/polyfills/innertube-polyfills';

import {
  DarkTheme,
  ThemeProvider,
  Stack,
  useRouter,
  useSegments,
} from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { NowPlayingModal } from '@/components/apple-music/now-playing-modal';
import { PoTokenBridge } from '@/components/player/po-token-bridge';
import { YouTubePlayerBridge } from '@/components/spotify/youtube-player-bridge';
import { AppleColors } from '@/constants/apple-music-theme';
import { startActivityTracking } from '@/services/activityHistoryService';
import { warmSearchEngine } from '@/services/search-service';
import { warmAudioEngine } from '@/services/youtubeAudioExtractor';
import { useAuthStore } from '@/store/authStore';
import { usePlayerStore } from '@/store/playerStore';

const AppleMusicDarkTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: AppleColors.background,
    card: AppleColors.tabBar,
    text: AppleColors.textPrimary,
    border: AppleColors.borderSubtle,
    primary: AppleColors.accent,
  },
};

export default function RootLayout() {
  const router = useRouter();
  const segments = useSegments();
  const isAuthInitialized = useAuthStore((s) => s.isInitialized);
  const jwtToken = useAuthStore((s) => s.jwtToken);

  useEffect(() => {
    void useAuthStore.getState().initialize();
  }, []);

  useEffect(() => {
    if (!jwtToken) return;
    void usePlayerStore.getState().initialize();
    warmSearchEngine();
    warmAudioEngine();
    const stopTracking = startActivityTracking();
    return () => {
      stopTracking();
    };
  }, [jwtToken]);

  useEffect(() => {
    if (!isAuthInitialized) return;

    const firstSegment = segments[0];
    const inAuthScreen =
      firstSegment === 'sign-in' || firstSegment === 'sign-up';

    if (!jwtToken && !inAuthScreen) {
      router.replace('/sign-in');
    } else if (jwtToken && inAuthScreen) {
      router.replace('/(tabs)');
    }
  }, [isAuthInitialized, jwtToken, router, segments]);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider value={AppleMusicDarkTheme}>
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: AppleColors.background },
            }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen
              name="sign-in"
              options={{ headerShown: false, animation: 'fade' }}
            />
            <Stack.Screen
              name="sign-up"
              options={{ headerShown: false, animation: 'fade' }}
            />
          </Stack>
          {!isAuthInitialized ? (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color={AppleColors.accentBright} />
            </View>
          ) : null}
          {jwtToken ? (
            <>
              <PoTokenBridge />
              <YouTubePlayerBridge />
              <NowPlayingModal />
            </>
          ) : null}
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: AppleColors.background,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: AppleColors.background,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
});
