import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: config.name ?? 'MusicPlayer',
  slug: config.slug ?? 'MusicPlayer',
  extra: {
    ...config.extra,
    jamendoClientId:
      process.env.JAMENDO_CLIENT_ID ??
      process.env.EXPO_PUBLIC_JAMENDO_CLIENT_ID ??
      '',
    potProviderUrl:
      process.env.POT_PROVIDER_URL ??
      process.env.EXPO_PUBLIC_POT_PROVIDER_URL ??
      '',
  },
});

