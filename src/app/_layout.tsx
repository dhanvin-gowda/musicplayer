import '@/polyfills/innertube-polyfills';

import { DarkTheme, ThemeProvider, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { NowPlayingModal } from '@/components/spotify/now-playing-modal';
import { SpotifyColors } from '@/constants/spotify-theme';
import { PlayerUIProvider } from '@/context/player-ui-context';

const SpotifyDarkTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: SpotifyColors.background,
    card: SpotifyColors.tabBar,
    text: SpotifyColors.textPrimary,
    border: SpotifyColors.borderSubtle,
    primary: SpotifyColors.green,
  },
};

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <PlayerUIProvider>
          <ThemeProvider value={SpotifyDarkTheme}>
            <StatusBar style="light" />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: SpotifyColors.background } }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            </Stack>
            <NowPlayingModal />
          </ThemeProvider>
        </PlayerUIProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: SpotifyColors.background,
  },
});
