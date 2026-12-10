import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  LiquidGlassGroup,
  LiquidGlassSurface,
} from '@/components/apple-music/liquid-glass-surface';
import { MiniPlayer } from '@/components/apple-music/mini-player';
import {
  AppleColors,
  GlassTokens,
  TAB_BAR_CONTENT_HEIGHT,
} from '@/constants/apple-music-theme';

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
  new: {
    label: 'New',
    activeIcon: 'grid',
    inactiveIcon: 'grid-outline',
  },
  room: {
    label: 'Room',
    activeIcon: 'people',
    inactiveIcon: 'people-outline',
  },
  library: {
    label: 'Library',
    activeIcon: 'albums',
    inactiveIcon: 'albums-outline',
  },
  search: {
    label: 'Search',
    activeIcon: 'search',
    inactiveIcon: 'search-outline',
  },
};

export function AppleTabBar({
  state,
  emitter,
  navigateToTab,
  insets,
}: BottomTabBarProps) {
  const bottomInset = Math.max(insets.bottom, 10);

  return (
    <View style={[styles.wrapper, { paddingBottom: bottomInset }]} pointerEvents="box-none">
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.68)', 'rgba(0,0,0,0.94)']}
        locations={[0, 0.45, 1]}
        style={styles.bottomFade}
      />

      <LiquidGlassGroup spacing={8} style={styles.stack}>
        <MiniPlayer />

        <LiquidGlassSurface
          borderRadius={28}
          variant="pill"
          interactive
          tintColor={GlassTokens.pillTint}
          style={styles.pillBar}
          contentStyle={styles.tabRow}>
          {state.routes.map((route, index) => {
            const config = TAB_CONFIG[route.name];
            if (!config) {
              return null;
            }

            const isFocused = state.index === index;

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

            const onLongPress = () => {
              emitter.emit({
                type: 'tabLongPress',
                target: route.key,
              });
            };

            return (
              <Pressable
                key={route.key}
                accessibilityRole="button"
                accessibilityState={isFocused ? { selected: true } : {}}
                onPress={onPress}
                onLongPress={onLongPress}
                style={({ pressed }) => [
                  styles.tabItem,
                  isFocused && styles.tabItemActive,
                  pressed && !isFocused && styles.tabItemPressed,
                ]}>
                <Ionicons
                  name={isFocused ? config.activeIcon : config.inactiveIcon}
                  size={21}
                  color={isFocused ? AppleColors.accentBright : 'rgba(235, 235, 245, 0.72)'}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.tabLabel,
                    isFocused ? styles.tabLabelActive : styles.tabLabelInactive,
                  ]}>
                  {config.label}
                </Text>
              </Pressable>
            );
          })}
        </LiquidGlassSurface>
      </LiquidGlassGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
  },
  bottomFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 158,
  },
  stack: {
    gap: 8,
  },
  pillBar: {
    height: TAB_BAR_CONTENT_HEIGHT,
    shadowColor: '#000000',
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 14,
  },
  tabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: TAB_BAR_CONTENT_HEIGHT,
    paddingHorizontal: 6,
    gap: 4,
  },
  tabItem: {
    flex: 1,
    height: TAB_BAR_CONTENT_HEIGHT - 10,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabItemActive: {
    backgroundColor: GlassTokens.luminousActiveFill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: GlassTokens.borderRimBright,
  },
  tabItemPressed: {
    backgroundColor: GlassTokens.luminousSoftFill,
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  tabLabelActive: {
    color: AppleColors.accentBright,
  },
  tabLabelInactive: {
    color: 'rgba(235, 235, 245, 0.72)',
  },
});
