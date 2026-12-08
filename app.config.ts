import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => {
  const existingPlugins = config.plugins ?? [];
  const hasExpoAsset = existingPlugins.some((plugin) =>
    Array.isArray(plugin) ? plugin[0] === 'expo-asset' : plugin === 'expo-asset'
  );

  return {
    ...config,
    name: config.name ?? 'MusicPlayer',
    slug: config.slug ?? 'MusicPlayer',
    plugins: hasExpoAsset
      ? existingPlugins
      : [...existingPlugins, 'expo-asset'],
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
      supabaseUrl:
        process.env.NEXT_PUBLIC_SUPABASE_URL ??
        process.env.EXPO_PUBLIC_SUPABASE_URL ??
        '',
      supabasePublishableKey:
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
        process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
        '',
    },
  };
};

