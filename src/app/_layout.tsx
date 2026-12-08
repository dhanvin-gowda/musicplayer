import '@/polyfills/innertube-polyfills';

import { DarkTheme, ThemeProvider, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { NowPlayingModal } from '@/components/apple-music/now-playing-modal';
import { PoTokenBridge } from '@/components/player/po-token-bridge';
import { YouTubePlayerBridge } from '@/components/spotify/youtube-player-bridge';
import { AppleColors } from '@/constants/apple-music-theme';
import { startActivityTracking } from '@/services/activityHistoryService';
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
  useEffect(() => {
    void usePlayerStore.getState().initialize();
    const stopTracking = startActivityTracking();
    return () => {
      stopTracking();
    };
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider value={AppleMusicDarkTheme}>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: AppleColors.background } }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          </Stack>
          <PoTokenBridge />
          <YouTubePlayerBridge />
          <NowPlayingModal />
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
});
