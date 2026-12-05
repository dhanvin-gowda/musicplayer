/**
 * Spotify visual design tokens (dark-first).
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

export const TAB_BAR_CONTENT_HEIGHT = 56;
export const MINI_PLAYER_HEIGHT = 58;
export const BOTTOM_OVERLAY_HEIGHT = TAB_BAR_CONTENT_HEIGHT + MINI_PLAYER_HEIGHT + 18;
