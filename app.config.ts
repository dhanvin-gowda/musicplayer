
import type { ConfigContext, ExpoConfig } from 'expo/config';

const REQUIRED_PLUGINS = ['expo-asset', 'expo-status-bar'] as const;

function withRequiredPlugins(
  existingPlugins: NonNullable<ExpoConfig['plugins']>
): NonNullable<ExpoConfig['plugins']> {
  const plugins = [...existingPlugins];
  for (const required of REQUIRED_PLUGINS) {
    const alreadyPresent = plugins.some((plugin) =>
      Array.isArray(plugin) ? plugin[0] === required : plugin === required
    );
    if (!alreadyPresent) {
      plugins.push(required);
    }
  }
  return plugins;
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const existingPlugins = config.plugins ?? [];

  return {
    ...config,
    name: config.name ?? 'MusicPlayer',
    slug: config.slug ?? 'MusicPlayer',

    android: {
      ...config.android,
      package: 'com.dhanvingowda.musicplayer',
    },

    plugins: withRequiredPlugins(existingPlugins),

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
