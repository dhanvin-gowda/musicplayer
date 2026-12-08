import {
  GlassContainer,
  GlassView,
  isLiquidGlassAvailable,
  type GlassStyle,
} from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Platform, StyleSheet, View, type ViewProps, type ViewStyle } from 'react-native';

import { GlassTokens } from '@/constants/spotify-theme';

export interface LiquidGlassSurfaceProps extends ViewProps {
  borderRadius?: number;
  glassEffectStyle?: GlassStyle;
  tintColor?: string;
  accentTintColor?: string;
  accentTintAlpha?: number;
  interactive?: boolean;
  borderColor?: string;
}

export interface LiquidGlassGroupProps extends ViewProps {
  spacing?: number;
}

export function hexWithAlpha(color: string, alpha: number): string {
  const safeAlpha = Math.max(0, Math.min(1, alpha));
  const trimmed = color.trim();
  const hexMatch = /^#([0-9a-fA-F]{6})$/.exec(trimmed);
  if (hexMatch) {
    const hex = hexMatch[1];
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${safeAlpha})`;
  }
  const shortHexMatch = /^#([0-9a-fA-F]{3})$/.exec(trimmed);
  if (shortHexMatch) {
    const h = shortHexMatch[1];
    const r = parseInt(h[0] + h[0], 16);
    const g = parseInt(h[1] + h[1], 16);
    const b = parseInt(h[2] + h[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${safeAlpha})`;
  }
  return trimmed;
}

const WEB_BACKDROP_STYLE =
  Platform.OS === 'web'
    ? ({
        backdropFilter: 'blur(26px) saturate(180%)',
        WebkitBackdropFilter: 'blur(26px) saturate(180%)',
      } as unknown as ViewStyle)
    : undefined;

/**
 * Groups nearby Liquid Glass pills so they morph seamlessly on iOS 26+ while acting
 * as a clean flex container on Android and Web.
 */
export function LiquidGlassGroup({
  spacing = 10,
  children,
  ...rest
}: LiquidGlassGroupProps) {
  if (isLiquidGlassAvailable()) {
    return (
      <GlassContainer spacing={spacing} {...rest}>
        {children}
      </GlassContainer>
    );
  }
  return <View {...rest}>{children}</View>;
}

/**
 * Renders native Apple Liquid Glass on iOS 26+ and a layered specular frosted-glass
 * surface on Android and Web.
 */
export function LiquidGlassSurface({
  borderRadius = 24,
  glassEffectStyle = 'regular',
  tintColor = GlassTokens.darkTint,
  accentTintColor,
  accentTintAlpha = 0.28,
  interactive = false,
  borderColor = GlassTokens.borderRim,
  style,
  children,
  ...rest
}: LiquidGlassSurfaceProps) {
  const effectiveTint = accentTintColor
    ? hexWithAlpha(accentTintColor, accentTintAlpha)
    : tintColor;

  if (isLiquidGlassAvailable()) {
    return (
      <GlassView
        glassEffectStyle={glassEffectStyle}
        tintColor={effectiveTint}
        isInteractive={interactive}
        colorScheme="dark"
        style={[
          styles.nativeGlass,
          { borderRadius },
          style,
        ]}
        {...rest}>
        {children}
      </GlassView>
    );
  }

  return (
    <View style={[styles.fallbackShadow, { borderRadius }, style]} {...rest}>
      <View
        pointerEvents="none"
        style={[
          styles.clipLayer,
          WEB_BACKDROP_STYLE,
          {
            borderRadius,
            backgroundColor: tintColor,
            borderColor,
          },
        ]}>
        {accentTintColor ? (
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: hexWithAlpha(accentTintColor, accentTintAlpha) },
            ]}
          />
        ) : null}

        <LinearGradient
          colors={[
            GlassTokens.specularStart,
            GlassTokens.specularMid,
            GlassTokens.specularEnd,
          ]}
          locations={[0, 0.42, 1]}
          start={{ x: 0.15, y: 0 }}
          end={{ x: 0.85, y: 1 }}
          style={StyleSheet.absoluteFill}
        />

        {/* Crisp top inner edge catch-light */}
        <View
          style={[
            styles.innerHighlight,
            {
              borderTopLeftRadius: borderRadius,
              borderTopRightRadius: borderRadius,
            },
          ]}
        />
      </View>

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  nativeGlass: {
    overflow: 'hidden',
  },
  fallbackShadow: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.36,
    shadowRadius: 18,
    elevation: 10,
  },
  clipLayer: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    borderWidth: 1,
  },
  innerHighlight: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.34)',
  },
});
