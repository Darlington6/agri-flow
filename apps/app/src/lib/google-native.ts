// "Continue with Google" on iOS and Android: Google's own sign-in on the
// device (@react-native-google-signin/google-signin), which hands the app an
// ID token straight away, with no redirect. On Android the token is made out
// to the web client (`webClientId`); Android's own OAuth client is matched by
// package name and signing key, so the app never names it. On iOS it's made
// out to the iOS client (GOOGLE_IOS_CLIENT_ID, also in app.config.ts for the
// app's URL scheme), so the API lists that one too
// (GOOGLE_CLIENT_IDS).
//
// The library needs native code that Expo Go doesn't have, so it's only
// loaded in a development or store build; elsewhere the button stays hidden.
import Constants, { ExecutionEnvironment } from 'expo-constants'
import { Platform } from 'react-native'

import { GOOGLE_CLIENT_ID } from './google'

/** The Google OAuth client for iOS. Public, not a secret. */
export const GOOGLE_IOS_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ??
  '725235480256-8jkbmt9q4fevk0qf5cimoqg9qd38f99r.apps.googleusercontent.com'

type Library = typeof import('@react-native-google-signin/google-signin')

// undefined: not tried yet; null: not in this build.
let library: Library | null | undefined

function load(): Library | null {
  if (library !== undefined) return library
  try {
    // Throws at import when the native module isn't in the build.
    library = require('@react-native-google-signin/google-signin') as Library
    library.GoogleSignin.configure({
      webClientId: GOOGLE_CLIENT_ID,
      iosClientId: GOOGLE_IOS_CLIENT_ID || undefined,
    })
  } catch {
    library = null
  }
  return library
}

/** Whether this build can sign in with Google on the device. */
export function nativeGoogleAvailable(os: string = Platform.OS): boolean {
  if (os !== 'ios' && os !== 'android') return false
  if (os === 'ios' && !GOOGLE_IOS_CLIENT_ID) return false
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return false
  return load() !== null
}

export type NativeGoogleResult =
  | { credential: string }
  /** `cancelled`: they closed the picker. `no-play-services`: an Android phone without Google Play services. */
  | { error: 'cancelled' | 'no-play-services' | 'failed' }

/** Shows Google's account picker and hands back the ID token for the API. */
export async function nativeGoogleSignIn(): Promise<NativeGoogleResult> {
  const lib = load()
  if (!lib) return { error: 'failed' }
  const { GoogleSignin, isSuccessResponse, isErrorWithCode, statusCodes } = lib
  try {
    if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true })
    const response = await GoogleSignin.signIn()
    if (!isSuccessResponse(response)) return { error: 'cancelled' }
    const credential = response.data.idToken
    // The app keeps its own session; forgetting Google's means the account
    // picker shows every time, as on the web.
    await GoogleSignin.signOut().catch(() => null)
    return credential ? { credential } : { error: 'failed' }
  } catch (err) {
    if (isErrorWithCode(err)) {
      if (err.code === statusCodes.SIGN_IN_CANCELLED) return { error: 'cancelled' }
      if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) return { error: 'no-play-services' }
    }
    return { error: 'failed' }
  }
}
