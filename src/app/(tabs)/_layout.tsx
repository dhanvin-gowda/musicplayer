import { Tabs } from 'expo-router/js-tabs';
import React from 'react';

import { AppleTabBar } from '@/components/apple-music/apple-tab-bar';
import { AppleColors } from '@/constants/apple-music-theme';

export default function TabLayout() {
  return (
    <Tabs
      tabBar={(props) => <AppleTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: {
          backgroundColor: AppleColors.background,
        },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="new" options={{ title: 'New' }} />
      <Tabs.Screen name="room" options={{ title: 'Room' }} />
      <Tabs.Screen name="library" options={{ title: 'Library' }} />
      <Tabs.Screen name="search" options={{ title: 'Search' }} />
      <Tabs.Screen name="playlist/[id]" options={{ href: null }} />
    </Tabs>
  );
}
