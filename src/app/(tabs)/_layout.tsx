import { Tabs } from 'expo-router/js-tabs';
import React from 'react';

import { SpotifyTabBar } from '@/components/spotify/spotify-tab-bar';
import { SpotifyColors } from '@/constants/spotify-theme';

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <SpotifyTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: SpotifyColors.background },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="search" options={{ title: 'Search' }} />
      <Tabs.Screen name="library" options={{ title: 'Your Library' }} />
      <Tabs.Screen name="playlist/[id]" options={{ href: null }} />
    </Tabs>
  );
}
