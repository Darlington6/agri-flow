// Google's sign-in on the device, with its native library replaced: the
// tests run without the native code, as Expo Go does.
const signIn = jest.fn()
const signOut = jest.fn(() => Promise.resolve(null))
const hasPlayServices = jest.fn(() => Promise.resolve(true))
const configure = jest.fn()
const statusCodes = { SIGN_IN_CANCELLED: '12501', PLAY_SERVICES_NOT_AVAILABLE: '2', IN_PROGRESS: '1' }

const library = {
  GoogleSignin: { configure, signIn, signOut, hasPlayServices },
  statusCodes,
  isSuccessResponse: (r: { type: string }) => r.type === 'success',
  isErrorWithCode: (e: unknown) => typeof e === 'object' && e !== null && 'code' in e,
}

let mockEnvironment = 'bare'
jest.mock('expo-constants', () => ({
  __esModule: true,
  ExecutionEnvironment: { Bare: 'bare', Standalone: 'standalone', StoreClient: 'storeClient' },
  default: {
    get executionEnvironment() {
      return mockEnvironment
    },
  },
}))

type Module = typeof import('./google-native')

/** A fresh copy of the module, with or without the native library in the build. */
function load({ native = true, iosClientId = 'ios-1.apps.googleusercontent.com' } = {}): Module {
  process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = iosClientId
  jest.resetModules()
  // Without the native code, the library throws as soon as it's used.
  const missing = {
    get GoogleSignin(): never {
      throw new Error("TurboModuleRegistry.getEnforcing(...): 'RNGoogleSignin' could not be found")
    },
  }
  jest.doMock('@react-native-google-signin/google-signin', () => (native ? library : missing))
  return require('./google-native') as Module
}

beforeEach(() => {
  mockEnvironment = 'bare'
  jest.clearAllMocks()
})
afterAll(() => {
  delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID
})

describe('Continue with Google on the device', () => {
  it('is offered in iOS and Android builds that have Google’s sign-in', () => {
    const google = load()
    expect(google.nativeGoogleAvailable('ios')).toBe(true)
    expect(google.nativeGoogleAvailable('android')).toBe(true)
    expect(google.nativeGoogleAvailable('web')).toBe(false)
  })

  it('isn’t offered in Expo Go, or in a build without the native code', () => {
    mockEnvironment = 'storeClient'
    expect(load().nativeGoogleAvailable('ios')).toBe(false)
    mockEnvironment = 'bare'
    expect(load({ native: false }).nativeGoogleAvailable('android')).toBe(false)
  })

  it('waits for the iOS client before offering it on iOS', () => {
    const google = load({ iosClientId: '' })
    expect(google.nativeGoogleAvailable('ios')).toBe(false)
    expect(google.nativeGoogleAvailable('android')).toBe(true)
  })

  it('asks for a token made out to our clients', () => {
    load().nativeGoogleAvailable('ios')
    expect(configure).toHaveBeenCalledWith(
      expect.objectContaining({
        webClientId: expect.stringMatching(/\.apps\.googleusercontent\.com$/),
        iosClientId: 'ios-1.apps.googleusercontent.com',
      }),
    )
  })

  it('hands back the ID token, and forgets Google’s session so the picker shows next time', async () => {
    signIn.mockResolvedValue({ type: 'success', data: { idToken: 'tok' } })
    expect(await load().nativeGoogleSignIn()).toEqual({ credential: 'tok' })
    expect(signOut).toHaveBeenCalled()
  })

  it('tells a closed picker apart from a failure', async () => {
    const google = load()
    signIn.mockResolvedValue({ type: 'cancelled', data: null })
    expect(await google.nativeGoogleSignIn()).toEqual({ error: 'cancelled' })
    signIn.mockRejectedValue(Object.assign(new Error('cancelled'), { code: statusCodes.SIGN_IN_CANCELLED }))
    expect(await google.nativeGoogleSignIn()).toEqual({ error: 'cancelled' })
    signIn.mockRejectedValue(new Error('network'))
    expect(await google.nativeGoogleSignIn()).toEqual({ error: 'failed' })
    signIn.mockResolvedValue({ type: 'success', data: { idToken: null } })
    expect(await google.nativeGoogleSignIn()).toEqual({ error: 'failed' })
  })

  it('says so when an Android phone has no Google Play services', async () => {
    const google = load()
    // jest-expo runs the tests as iOS; Play services are only checked on Android.
    const { Platform } = require('react-native')
    const os = Platform.OS
    Platform.OS = 'android'
    try {
      hasPlayServices.mockRejectedValueOnce(
        Object.assign(new Error('no'), { code: statusCodes.PLAY_SERVICES_NOT_AVAILABLE }),
      )
      expect(await google.nativeGoogleSignIn()).toEqual({ error: 'no-play-services' })
    } finally {
      Platform.OS = os
    }
  })
})
