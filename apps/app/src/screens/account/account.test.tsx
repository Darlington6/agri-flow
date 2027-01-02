import { fireEvent, render, screen } from '@testing-library/react-native'
import { router } from 'expo-router'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import { AuthProvider } from '@/auth'
import { I18nProvider } from '@/i18n'
import { fakeApi, saveSession, storage, USER } from '@/test/fake-api'
import { ThemePreferenceProvider } from '@/theme'

import { AddRole } from './add-role'
import { Account } from './index'

jest.mock('@/lib/secure-storage', () => jest.requireActual('@/test/fake-api').secureStorageMock)
jest.mock('@/lib/config', () => ({ API_URL: 'http://api.test' }))
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  // Opened from Home, not as a tab's first screen: it keeps its Back link.
  useSegments: () => ['(tabs)', '(home)', 'orders'],
}))

const OPTIONS = {
  country: 'RW',
  regions: [{ name: 'Kigali', districts: ['Gasabo', 'Kicukiro'] }],
  crops: [
    { value: 'maize', label: 'Maize' },
    { value: 'beans', label: 'Beans' },
  ],
  buyer_types: [],
  vehicle_types: [],
  cooperatives: [{ id: 4, name: 'Abahuzamugambi', region: 'Kigali', district: 'Gasabo', verified: true }],
}

const FARMER = {
  role: 'farmer',
  verification: 'unverified',
  created_at: '',
  updated_at: '',
  region: 'Kigali',
  district: 'Gasabo',
  crops: ['beans'],
  farm_size_hectares: '1.50',
  cooperative_id: null,
  cooperative_name: '',
  cooperative: { id: 4, name: 'Abahuzamugambi', membership: 'confirmed' },
}

const FARMER_USER = { ...USER, roles: [{ slug: 'farmer', name: 'Farmer' }] }

async function show(element: React.ReactElement) {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      }}
    >
      <ThemePreferenceProvider>
        <AuthProvider>
          <I18nProvider>{element}</I18nProvider>
        </AuthProvider>
      </ThemePreferenceProvider>
    </SafeAreaProvider>,
  )
}

/** The account API, with the account and its roles as the tests change them. */
function accountApi(extra: Parameters<typeof fakeApi>[0] = {}) {
  let user = { ...FARMER_USER }
  return fakeApi({
    '/api/v1/auth/me/': (body) => {
      if (body) user = { ...user, ...body }
      return { status: 200, body: user }
    },
    '/api/v1/network/profiles/': () => ({ status: 200, body: [FARMER] }),
    '/api/v1/network/options/': () => ({ status: 200, body: OPTIONS }),
    ...extra,
  })
}

afterEach(() => {
  storage.clear()
  jest.clearAllMocks()
})

describe('Your account', () => {
  it('saves the name others see, country and language', async () => {
    saveSession(FARMER_USER)
    const api = accountApi()
    await show(<Account />)

    expect(await screen.findByRole('heading', { name: 'Your account' })).toBeOnTheScreen()
    expect(screen.getByText('amina@example.com')).toBeOnTheScreen()
    await fireEvent.changeText(screen.getByLabelText('Name others see'), '  Amina K. ')
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Saved.')).toBeOnTheScreen()
    expect(api.calls.find((c) => c.path === '/api/v1/auth/me/' && c.body)?.body).toEqual({
      display_name: 'Amina K.',
      country: 'RW',
      language: 'en',
    })
  })

  it('edits a role’s saved details', async () => {
    saveSession(FARMER_USER)
    const api = accountApi({
      '/api/v1/network/profiles/farmer/': (body) => ({ status: 200, body: { ...FARMER, ...body } }),
    })
    await show(<Account />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Edit details for Farmer' }))
    // The saved details fill the form.
    expect(screen.getByLabelText('Farm size in hectares (optional)')).toHaveDisplayValue('1.50')
    await fireEvent.changeText(screen.getByLabelText('Farm size in hectares (optional)'), '2')
    await fireEvent.press(screen.getByRole('button', { name: 'Save details' }))

    expect(await screen.findByRole('button', { name: 'Edit details for Farmer' })).toBeOnTheScreen()
    expect(api.calls.find((c) => c.path === '/api/v1/network/profiles/farmer/')?.body).toEqual({
      region: 'Kigali',
      district: 'Gasabo',
      crops: ['beans'],
      farm_size_hectares: '2',
      cooperative_id: 4,
      cooperative_name: '',
    })
  })

  it('adds a phone number once its code is confirmed', async () => {
    saveSession(FARMER_USER)
    accountApi({
      '/api/v1/auth/me/phone/': () => ({ status: 200, body: { debug_code: '123456' } }),
      '/api/v1/auth/me/phone/confirm/': () => ({
        status: 200,
        body: { ...FARMER_USER, phone_number: '+250788123456' },
      }),
    })
    await show(<Account />)

    expect(
      await screen.findByText(
        'Add a phone number so buyers, your cooperative and delivery partners can reach you, and to sign in by text message.',
      ),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Add phone number' }))
    await fireEvent.changeText(screen.getByLabelText('Phone number'), '788 123 456')
    await fireEvent.press(screen.getByRole('button', { name: 'Send code' }))
    await fireEvent.changeText(await screen.findByLabelText('6-digit code'), '123456')
    await fireEvent.press(screen.getByRole('button', { name: 'Confirm' }))

    expect(await screen.findByText('+250 788 123 456')).toBeOnTheScreen()
  })

  it('emails a link to add an email', async () => {
    const phoneOnly = { ...FARMER_USER, email: null, phone_number: '+250788123456' }
    saveSession(phoneOnly)
    const api = accountApi({
      '/api/v1/auth/me/': () => ({ status: 200, body: phoneOnly }),
      '/api/v1/auth/me/email/': () => ({ status: 200, body: {} }),
    })
    await show(<Account />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Add email' }))
    await fireEvent.changeText(screen.getByLabelText('Email'), 'Amina@Example.com')
    await fireEvent.press(screen.getByRole('button', { name: 'Send link' }))

    expect(await screen.findByText(/We’ve sent a link to amina@example.com/)).toBeOnTheScreen()
    expect(api.calls.find((c) => c.path === '/api/v1/auth/me/email/')?.body).toEqual({ email: 'amina@example.com' })
  })

  it('keeps light or dark on this device', async () => {
    saveSession(FARMER_USER)
    accountApi()
    await show(<Account />)

    await fireEvent.press(await screen.findByRole('radio', { name: 'Dark' }))
    expect(storage.get('agriflow.theme')).toBe('dark')
  })

  it('opens adding a role', async () => {
    saveSession(FARMER_USER)
    accountApi()
    await show(<Account />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Add another role' }))
    expect(router.push).toHaveBeenCalledWith('/add-role')
  })
})

describe('Add a role', () => {
  it('offers only the roles they don’t have', async () => {
    saveSession(FARMER_USER)
    accountApi({
      '/api/v1/network/profiles/': (body) =>
        body ? { status: 201, body: { ...body, verification: 'unverified' } } : { status: 200, body: [FARMER] },
    })
    await show(<AddRole />)

    expect(await screen.findByRole('heading', { name: 'Add a role' })).toBeOnTheScreen()
    expect(await screen.findByRole('button', { name: /^Buyer\./ })).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: /^Farmer\./ })).toBeNull()
  })
})
