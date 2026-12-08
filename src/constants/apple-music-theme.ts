/**
 * Apple Music (iOS 26 Liquid Glass) visual design tokens — dark-first.
 */
export const AppleColors = {
  background: '#000000',
  backgroundElevated: '#1C1C1E',
  surface: '#1C1C1E',
  surfaceSecondary: '#2C2C2E',
  surfaceHighlight: '#3A3A3C',
  surfacePressed: '#2C2C2E',
  tabBar: '#000000',
  accent: '#FA243C',
  accentBright: '#FC3C44',
  accentSoft: 'rgba(250, 36, 60, 0.18)',
  white: '#FFFFFF',
  textPrimary: '#FFFFFF',
  textSecondary: 'rgba(235, 235, 245, 0.64)',
  textMuted: 'rgba(235, 235, 245, 0.40)',
  separator: 'rgba(255, 255, 255, 0.12)',
  borderSubtle: 'rgba(255, 255, 255, 0.10)',
  pillSurface: 'rgba(255, 255, 255, 0.11)',
  explicitBadgeBg: 'rgba(235, 235, 245, 0.42)',
  explicitBadgeText: '#000000',
} as const;

export const GlassTokens = {
  darkTint: 'rgba(28, 28, 32, 0.68)',
  pillTint: 'rgba(38, 38, 44, 0.72)',
  clearTint: 'rgba(255, 255, 255, 0.12)',
  luminousActiveFill: 'rgba(255, 255, 255, 0.20)',
  luminousSoftFill: 'rgba(255, 255, 255, 0.14)',
  luminousBrightFill: 'rgba(255, 255, 255, 0.28)',
  borderRim: 'rgba(255, 255, 255, 0.22)',
  borderRimBright: 'rgba(255, 255, 255, 0.34)',
  borderInner: 'rgba(255, 255, 255, 0.08)',
  specularStart: 'rgba(255, 255, 255, 0.20)',
  specularMid: 'rgba(255, 255, 255, 0.03)',
  specularEnd: 'rgba(255, 255, 255, 0.10)',
} as const;

export const TAB_BAR_CONTENT_HEIGHT = 56;
export const MINI_PLAYER_HEIGHT = 56;
export const BOTTOM_OVERLAY_HEIGHT = TAB_BAR_CONTENT_HEIGHT + MINI_PLAYER_HEIGHT + 34;
