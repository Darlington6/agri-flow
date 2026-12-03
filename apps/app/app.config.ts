import type { ConfigContext, ExpoConfig } from 'expo/config'

// app.json holds the app's settings; this adds Google's sign-in on the device
// with the iOS OAuth client (public, not a secret; the same default as
// src/lib/google-native.ts, and EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID swaps it,
// e.g. for another Google Cloud project). iOS opens the app again after
// Google's sign-in through the client ID reversed as a URL scheme.
export function iosUrlScheme(clientId: string): string {
  return `com.googleusercontent.apps.${clientId.replace(/\.apps\.googleusercontent\.com$/, '')}`
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const iosClientId =
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ??
    '725235480256-8jkbmt9q4fevk0qf5cimoqg9qd38f99r.apps.googleusercontent.com'
  return {
    ...config,
    name: config.name ?? 'AgriFlow',
    slug: config.slug ?? 'agriflow',
    plugins: [
      ...(config.plugins ?? []),
      ...(iosClientId
        ? [
            ['@react-native-google-signin/google-signin', { iosUrlScheme: iosUrlScheme(iosClientId) }] as [
              string,
              object,
            ],
          ]
        : []),
    ],
  }
}
