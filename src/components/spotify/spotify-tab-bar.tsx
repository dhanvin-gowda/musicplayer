import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MiniPlayer } from '@/components/spotify/mini-player';
import { SpotifyColors, TAB_BAR_CONTENT_HEIGHT } from '@/constants/spotify-theme';

const TAB_CONFIG: Record<
  string,
  {
    label: string;
    activeIcon: keyof typeof Ionicons.glyphMap;
    inactiveIcon: keyof typeof Ionicons.glyphMap;
  }
> = {
  index: {
    label: 'Home',
    activeIcon: 'home',
    inactiveIcon: 'home-outline',
  },
  search: {
    label: 'Search',
    activeIcon: 'search',
    inactiveIcon: 'search-outline',
  },
  library: {
    label: 'Your Library',
    activeIcon: 'library',
    inactiveIcon: 'library-outline',
  },
};

export function SpotifyTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: BottomTabBarProps) {
  const visibleRoutes = state.routes.filter((route) => route.name in TAB_CONFIG);

  return (
    <View style={styles.outer} pointerEvents="box-none">
      <LinearGradient
        colors={['rgba(18,18,18,0)', 'rgba(10,10,10,0.92)', '#000000']}
        locations={[0, 0.36, 0.78]}
        style={[styles.gradient, { paddingBottom: Math.max(insets.bottom, 6) }]}>
        <MiniPlayer />

        <View style={styles.tabRow}>
          {visibleRoutes.map((route) => {
            const routeIndex = state.routes.findIndex((r) => r.key === route.key);
            const isFocused = state.index === routeIndex;
            const cfg = TAB_CONFIG[route.name];
            const descriptor = descriptors[route.key];

            const onPress = () => {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!isFocused && !event.defaultPrevented) {
                navigateToTab(route.key);
              }
            };

            return (
              <Pressable
                key={route.key}
                accessibilityRole="button"
                accessibilityState={isFocused ? { selected: true } : {}}
                accessibilityLabel={descriptor.options.tabBarAccessibilityLabel ?? cfg.label}
                onPress={onPress}
                style={styles.tabItem}>
                <Ionicons
                  name={isFocused ? cfg.activeIcon : cfg.inactiveIcon}
                  size={23}
                  color={isFocused ? SpotifyColors.white : SpotifyColors.textSecondary}
                />
                <Text
                  style={[
                    styles.tabLabel,
                    { color: isFocused ? SpotifyColors.white : SpotifyColors.textSecondary },
                  ]}>
                  {cfg.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  gradient: {
    paddingTop: 14,
  },
  tabRow: {
    height: TAB_BAR_CONTENT_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 4,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
});
