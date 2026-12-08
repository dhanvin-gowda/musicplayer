import { GlassContainer, GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useMemo } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { GlassTokens } from '@/constants/apple-music-theme';

export type GlassVariant = 'regular' | 'clear' | 'pill';

interface LiquidGlassGroupProps {
  children: React.ReactNode;
  spacing?: number;
  style?: StyleProp<ViewStyle>;
}

interface LiquidGlassSurfaceProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  borderRadius?: number;
  variant?: GlassVariant;
  interactive?: boolean;
  tintColor?: string;
  showBorder?: boolean;
}

/**
 * Coordinates nearby Liquid Glass capsules on iOS 26+ so adjacent pills
 * (such as the floating Mini-Player and floating Tab Bar) blend smoothly.
 */
export function LiquidGlassGroup({
  children,
  spacing = 10,
  style,
}: LiquidGlassGroupProps) {
  const canUseNativeGlass = useMemo(() => {
    try {
      return Platform.OS === 'ios' && isLiquidGlassAvailable();
    } catch {
      return false;
    }
  }, []);

  if (canUseNativeGlass) {
    return (
      <GlassContainer spacing={spacing} style={style}>
        {children}
      </GlassContainer>
    );
  }

  return <View style={style}>{children}</View>;
}

/**
 * Cross-platform Apple Music Liquid Glass surface:
 * - Native `GlassView` on iOS 26+ when Liquid Glass is available
 * - Translucent frosted backdrop + diagonal specular highlight on iOS <26, Android & Web
 */
export function LiquidGlassSurface({
  children,
  style,
  contentStyle,
  borderRadius = 24,
  variant = 'regular',
  interactive = false,
  tintColor,
  showBorder = true,
}: LiquidGlassSurfaceProps) {
  const canUseNativeGlass = useMemo(() => {
    try {
      return Platform.OS === 'ios' && isLiquidGlassAvailable();
    } catch {
      return false;
    }
  }, []);

  const resolvedTint =
    tintColor ??
    (variant === 'clear'
      ? GlassTokens.clearTint
      : variant === 'pill'
        ? GlassTokens.pillTint
        : GlassTokens.darkTint);

  const webBlurStyle =
    Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(26px) saturate(180%)',
          WebkitBackdropFilter: 'blur(26px) saturate(180%)',
        } as unknown as ViewStyle)
      : undefined;

  if (canUseNativeGlass) {
    return (
      <View
        style={[
          styles.nativeOuter,
          { borderRadius },
          showBorder && styles.nativeBorder,
          style,
        ]}>
        <GlassView
          glassEffectStyle={variant === 'clear' ? 'clear' : 'regular'}
          isInteractive={interactive}
          tintColor={resolvedTint}
          style={[StyleSheet.absoluteFill, { borderRadius }]}
        />
        <View style={[styles.contentWrap, contentStyle]}>{children}</View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.fallbackOuter,
        {
          borderRadius,
          backgroundColor: resolvedTint,
        },
        webBlurStyle,
        showBorder && styles.fallbackBorder,
        style,
      ]}>
      <LinearGradient
        pointerEvents="none"
        colors={[
          GlassTokens.specularStart,
          GlassTokens.specularMid,
          GlassTokens.specularEnd,
        ]}
        locations={[0, 0.45, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[StyleSheet.absoluteFill, { borderRadius }]}
      />
      <View
        pointerEvents="none"
        style={[
          styles.innerHighlight,
          { borderRadius: Math.max(0, borderRadius - 1) },
        ]}
      />
      <View style={[styles.contentWrap, contentStyle]}>{children}</View>
    </View>
  );
}

/**
 * Helper to create a translucent hex tint for dynamic Now Playing liquid-glass buttons.
 */
export function hexWithAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return `rgba(28, 28, 32, ${alpha})`;
}

const styles = StyleSheet.create({
  nativeOuter: {
    overflow: 'hidden',
    position: 'relative',
  },
  nativeBorder: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: GlassTokens.borderRim,
  },
  fallbackOuter: {
    overflow: 'hidden',
    position: 'relative',
  },
  fallbackBorder: {
    borderWidth: 1,
    borderColor: GlassTokens.borderRim,
  },
  innerHighlight: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: GlassTokens.borderInner,
  },
  contentWrap: {
    position: 'relative',
    zIndex: 2,
  },
});
