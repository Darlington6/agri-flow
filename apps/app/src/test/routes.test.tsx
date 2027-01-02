import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { renderRouter } from 'expo-router/testing-library'

import { fakeApi, saveSession, storage, USER } from '@/test/fake-api'

jest.mock('@/lib/secure-storage', () => jest.requireActual('@/test/fake-api').secureStorageMock)
jest.mock('@/lib/config', () => ({ API_URL: 'http://api.test' }))
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }))

// The real route files (src/app; tests live here because every file there is a route).
const TABS = '(tabs)/(home,jobs,members,farmers,marketplace,contracts,orders)'
// Each tab's first screen (the group's layout checks every tab's is here).
const tab = (name: string) =>
  require(`@/app/(tabs)/(home,jobs,members,farmers,marketplace,contracts,orders)/${name}`).default
const routes = {
  _layout: require('@/app/_layout').default,
  index: require('@/app/index').default,
  'sign-in': require('@/app/sign-in').default,
  '(tabs)/_layout': require('@/app/(tabs)/_layout').default,
  '(tabs)/more': require('@/app/(tabs)/more').default,
  [`${TABS}/_layout`]: require('@/app/(tabs)/(home,jobs,members,farmers,marketplace,contracts,orders)/_layout'),
  [`${TABS}/home`]: tab('home'),
  [`${TABS}/account`]: tab('account'),
  [`${TABS}/notifications`]: tab('notifications'),
  [`${TABS}/members`]: tab('members'),
  [`${TABS}/set-up-farmers`]: tab('set-up-farmers'),
  [`${TABS}/marketplace/index`]: tab('marketplace/index'),
  [`${TABS}/contracts/index`]: tab('contracts/index'),
  [`${TABS}/orders/index`]: tab('orders/index'),
  [`${TABS}/deliveries/index`]: tab('deliveries/index'),
  welcome: require('@/app/welcome').default,
  'auth/google': require('@/app/auth/google').default,
}

afterEach(() => storage.clear())

describe('routes', () => {
  it('opens on the start screen when signed out, and home can’t be reached', async () => {
    fakeApi({})
    await renderRouter(routes, { initialUrl: '/home' })
    expect(await screen.findByRole('button', { name: 'Sign in or create an account' })).toBeOnTheScreen()
    expect(screen.queryByText('Sign out')).toBeNull()
  })

  it('opens on home when signed in, even offline, and goes back to the start after signing out', async () => {
    saveSession()
    fakeApi({ '/api/v1/auth/me/': () => 'offline', '/api/v1/auth/token/logout/': () => 'offline' })
    await renderRouter(routes, { initialUrl: '/' })
    expect(await screen.findByRole('heading', { name: `Welcome, ${USER.display_name}` })).toBeOnTheScreen()
    expect(screen.getByText(/You’re offline. You’re still signed in/)).toBeOnTheScreen()

    // Signing out is in the account, behind the top bar's initial (every tab
    // has a top bar; the tests mount them all, Home's first).
    await fireEvent.press(screen.getAllByRole('button', { name: 'Your account' })[0])
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }))
    })
    expect(await screen.findByRole('button', { name: 'Sign in or create an account' })).toBeOnTheScreen()
  })

  it('opens the menu from the top bar with everything in it, and notifications from the bell', async () => {
    saveSession()
    fakeApi({ '/api/v1/auth/me/': () => 'offline' })
    await renderRouter(routes, { initialUrl: '/' })
    expect(await screen.findByRole('heading', { name: `Welcome, ${USER.display_name}` })).toBeOnTheScreen()

    await fireEvent.press(screen.getAllByRole('button', { name: 'Open the menu' })[0])
    expect(screen.getByRole('link', { name: 'Marketplace' })).toBeOnTheScreen()
    expect(screen.getByRole('link', { name: 'Deliveries' })).toBeOnTheScreen()
    expect(screen.getByRole('link', { name: 'Settings' })).toBeOnTheScreen()
    expect(screen.getByRole('link', { name: 'Help, Soon' })).toBeDisabled()
    await fireEvent.press(screen.getByRole('button', { name: 'Close the menu' }))
    // It slides shut, then goes.
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Marketplace' })).toBeNull())

    await fireEvent.press(screen.getAllByRole('button', { name: 'Notifications' })[0])
    expect(await screen.findByText('Nothing yet')).toBeOnTheScreen()
  })

  it('clears “You’re offline” by itself once AgriFlow answers again', async () => {
    jest.useFakeTimers()
    try {
      saveSession()
      let online = false
      fakeApi({ '/api/v1/auth/me/': () => (online ? { status: 200, body: USER } : 'offline') })
      await renderRouter(routes, { initialUrl: '/' })
      expect(await screen.findByText(/You’re offline/)).toBeOnTheScreen()
      online = true
      await act(async () => {
        await jest.advanceTimersByTimeAsync(10_000)
      })
      expect(screen.queryByText(/You’re offline/)).toBeNull()
    } finally {
      jest.useRealTimers()
    }
  })

  it('takes a new account to the welcome steps, and home can’t be reached until they’re done', async () => {
    saveSession({ ...USER, display_name: '', needs_onboarding: true, onboarded_at: null })
    fakeApi({
      '/api/v1/auth/me/': () => 'offline',
      '/api/v1/onboarding/': () => 'offline',
      '/api/v1/network/profiles/': () => 'offline',
    })
    await renderRouter(routes, { initialUrl: '/home' })
    expect(await screen.findByRole('heading', { name: 'Welcome to AgriFlow' })).toBeOnTheScreen()
    expect(
      await screen.findByText('We can’t reach AgriFlow. Check your internet connection and try again.'),
    ).toBeOnTheScreen()
    expect(screen.queryByText('Sign out')).toBeNull()
  })
})
