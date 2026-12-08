import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  LiquidGlassGroup,
  LiquidGlassSurface,
} from '@/components/spotify/liquid-glass-surface';
import { MiniPlayer } from '@/components/spotify/mini-player';
import { GlassTokens, TAB_BAR_CONTENT_HEIGHT } from '@/constants/spotify-theme';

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
        colors={['rgba(12,12,16,0)', 'rgba(10,10,14,0.62)', 'rgba(8,8,10,0.92)']}
        locations={[0, 0.42, 0.85]}
        pointerEvents="box-none"
        style={[styles.gradient, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        <LiquidGlassGroup spacing={8} style={styles.dockStack} pointerEvents="box-none">
          <MiniPlayer />

          <LiquidGlassSurface
            borderRadius={30}
            tintColor={GlassTokens.darkTint}
            interactive
            style={styles.tabDock}>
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
                    style={({ pressed }) => [
                      styles.tabItem,
                      isFocused && styles.tabItemActive,
                      pressed && !isFocused && styles.tabItemPressed,
                    ]}>
                    <Ionicons
                      name={isFocused ? cfg.activeIcon : cfg.inactiveIcon}
                      size={21}
                      color={isFocused ? '#FFFFFF' : 'rgba(255,255,255,0.62)'}
                    />
                    <Text
                      style={[
                        styles.tabLabel,
                        {
                          color: isFocused ? '#FFFFFF' : 'rgba(255,255,255,0.62)',
                          fontWeight: isFocused ? '700' : '600',
                        },
                      ]}>
                      {cfg.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </LiquidGlassSurface>
        </LiquidGlassGroup>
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
    paddingTop: 18,
  },
  dockStack: {
    gap: 8,
  },
  tabDock: {
    marginHorizontal: 10,
    height: TAB_BAR_CONTENT_HEIGHT,
    paddingHorizontal: 6,
    justifyContent: 'center',
  },
  tabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  tabItem: {
    flex: 1,
    height: TAB_BAR_CONTENT_HEIGHT - 12,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabItemActive: {
    backgroundColor: GlassTokens.luminousSoftFill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  tabItemPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  tabLabel: {
    fontSize: 10.5,
    letterSpacing: -0.1,
  },
});
