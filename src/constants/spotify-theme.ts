/**
 * Spotify / Apple Liquid Glass visual design tokens (dark-first).
 */
export const SpotifyColors = {
  background: '#121212',
  backgroundElevated: '#181818',
  surface: '#242424',
  surfaceHighlight: '#2A2A2A',
  surfacePressed: '#333333',
  tabBar: '#000000',
  green: '#1DB954',
  greenBright: '#1ED760',
  white: '#FFFFFF',
  textPrimary: '#FFFFFF',
  textSecondary: '#B3B3B3',
  textMuted: '#727272',
  borderSubtle: 'rgba(255, 255, 255, 0.08)',
  chipInactive: 'rgba(255, 255, 255, 0.1)',
  explicitBadgeBg: 'rgba(255, 255, 255, 0.65)',
  explicitBadgeText: '#121212',
} as const;

export const GlassTokens = {
  darkTint: 'rgba(26, 26, 32, 0.62)',
  pillTint: 'rgba(36, 36, 44, 0.64)',
  clearTint: 'rgba(255, 255, 255, 0.10)',
  luminousActiveFill: 'rgba(255, 255, 255, 0.22)',
  luminousSoftFill: 'rgba(255, 255, 255, 0.14)',
  luminousBrightFill: 'rgba(255, 255, 255, 0.30)',
  borderRim: 'rgba(255, 255, 255, 0.24)',
  borderRimBright: 'rgba(255, 255, 255, 0.38)',
  borderInner: 'rgba(255, 255, 255, 0.08)',
  specularStart: 'rgba(255, 255, 255, 0.22)',
  specularMid: 'rgba(255, 255, 255, 0.03)',
  specularEnd: 'rgba(255, 255, 255, 0.11)',
} as const;

export const TAB_BAR_CONTENT_HEIGHT = 60;
export const MINI_PLAYER_HEIGHT = 62;
export const BOTTOM_OVERLAY_HEIGHT = TAB_BAR_CONTENT_HEIGHT + MINI_PLAYER_HEIGHT + 30;
