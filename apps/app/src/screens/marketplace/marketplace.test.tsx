import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import { AuthProvider } from '@/auth'
import { I18nProvider } from '@/i18n'
import { fakeApi, saveSession, storage, USER } from '@/test/fake-api'

import { Marketplace } from '.'
import { ListingDetail } from './detail'
import { ListingForm } from './form'

jest.mock('@/lib/secure-storage', () => jest.requireActual('@/test/fake-api').secureStorageMock)
jest.mock('@/lib/config', () => ({ API_URL: 'http://api.test' }))
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  // Opened from Home, not as a tab's first screen: it keeps its Back link.
  useSegments: () => ['(tabs)', '(home)', 'orders'],
}))
jest.mock('expo-image', () => ({ Image: () => null }))
jest.mock('expo-video', () => ({ useVideoPlayer: () => ({}), VideoView: () => null }))
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: () => ({
      resize: jest.fn(),
      renderAsync: async () => ({ saveAsync: async () => ({ uri: 'file:///small.jpg' }) }),
    }),
  },
}))
jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchImageLibraryAsync: jest.fn(async () => ({
    canceled: false,
    assets: [
      { type: 'image', uri: 'file:///big.jpg', width: 4000, height: 3000 },
      { type: 'video', uri: 'file:///long.mp4', duration: 90_000 },
    ],
  })),
  launchCameraAsync: jest.fn(),
}))

const router = jest.requireMock('expo-router').router as { push: jest.Mock; replace: jest.Mock }

const OPTIONS = {
  country: 'RW',
  regions: [{ name: 'Eastern Province', districts: ['Kayonza', 'Rwamagana'] }],
  crops: [{ value: 'irish_potato', label: 'Irish potatoes' }],
  buyer_types: [],
  vehicle_types: [],
  cooperatives: [],
}

const listing = (fields: Record<string, unknown> = {}) => ({
  id: 4,
  category: 'produce',
  other_kind: '',
  title: 'Irish potatoes, grade A: 1.2 tonnes',
  description: 'Firm, in 100 kg bags.',
  crop: 'irish_potato',
  crop_label: 'Irish potatoes',
  grade: 'A',
  quantity: '1.20',
  unit: 'tonne',
  price_per_unit: '380000.00',
  currency: 'RWF',
  negotiable: true,
  for_hire: false,
  region: 'Eastern Province',
  district: 'Kayonza',
  available_from: null,
  status: 'available',
  media: [{ id: 1, kind: 'image', url: 'http://api.test/media/listings/a.jpg' }],
  seller_kind: 'farmer',
  seller_name: 'Jean',
  is_mine: false,
  interest_count: 0,
  my_interest: null,
  created_at: '2026-12-01T09:00:00Z',
  updated_at: '2026-12-01T09:00:00Z',
  ...fields,
})

async function open(ui: React.ReactElement) {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      }}
    >
      <AuthProvider>
        <I18nProvider>{ui}</I18nProvider>
      </AuthProvider>
    </SafeAreaProvider>,
  )
}

afterEach(() => {
  storage.clear()
  router.push.mockClear()
  router.replace.mockClear()
})

describe('the marketplace', () => {
  it('shows what’s for sale with its price, and filters by category', async () => {
    saveSession(USER)
    const api = fakeApi({
      '/api/v1/auth/me/': () => ({ status: 200, body: USER }),
      '/api/v1/network/options/': () => ({ status: 200, body: OPTIONS }),
      '/api/v1/market/listings/': () => ({
        status: 200,
        body: { can_sell: false, counts: { all: 1, produce: 1 }, listings: [listing()] },
      }),
    })
    await open(<Marketplace />)
    expect(await screen.findByText('Irish potatoes, grade A: 1.2 tonnes')).toBeOnTheScreen()
    expect(screen.getByText(/RWF 380,000 \/ tonne/)).toBeOnTheScreen()
    expect(screen.getByText('1.2 tonnes available')).toBeOnTheScreen()
    expect(screen.getByLabelText('1 photo')).toBeOnTheScreen()
    // Buyers browse; they don't sell.
    expect(screen.queryByRole('button', { name: 'New listing' })).toBeNull()

    await fireEvent.press(screen.getByRole('radio', { name: /Equipment/ }))
    expect(await screen.findByText(/Tools and machines/)).toBeOnTheScreen()
    expect(api.calls.some((c) => c.path === '/api/v1/market/listings/' && c.query === '?category=equipment')).toBe(true)

    // The other filters fold away under a button that counts the ones on.
    expect(screen.queryByRole('checkbox', { name: 'Show sold' })).toBeNull()
    await fireEvent.press(screen.getByRole('button', { name: 'Filters' }))
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Show sold' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Filters, 1 on' }))
    expect(screen.queryByRole('checkbox', { name: 'Show sold' })).toBeNull()
    await waitFor(() =>
      expect(api.calls.some((c) => c.path === '/api/v1/market/listings/' && /include_sold/.test(c.query ?? ''))).toBe(
        true,
      ),
    )

    // Clear filters, in the panel, turns its filters off but keeps the category.
    await fireEvent.press(screen.getByRole('button', { name: 'Filters, 1 on' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByRole('button', { name: 'Filters' })).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull()
    expect(screen.getByText(/Tools and machines/)).toBeOnTheScreen()
  }, 30_000)

  it('offers sellers a new listing, and a contract for a harvest that isn’t ready', async () => {
    saveSession(USER)
    fakeApi({
      '/api/v1/auth/me/': () => ({ status: 200, body: USER }),
      '/api/v1/network/options/': () => ({ status: 200, body: OPTIONS }),
      '/api/v1/market/listings/': () => ({
        status: 200,
        body: { can_sell: true, counts: { all: 1, produce: 1 }, listings: [listing({ media: [] })] },
      }),
    })
    await open(<Marketplace />)
    await fireEvent.press(await screen.findByRole('button', { name: 'New listing' }))
    expect(router.push).toHaveBeenCalledWith('/marketplace/new')
    // No photo: the category's placeholder instead of a photo count.
    expect(screen.getByText('No photo yet')).toBeOnTheScreen()
    expect(screen.queryByLabelText('1 photo')).toBeNull()

    await fireEvent.press(screen.getByRole('link', { name: 'Post it as a contract' }))
    expect(router.push).toHaveBeenCalledWith('/contracts/posts/new?side=sell')
  }, 30_000)

  it('lets a buyer say they’re interested', async () => {
    saveSession(USER)
    const api = fakeApi({
      '/api/v1/auth/me/': () => ({ status: 200, body: USER }),
      '/api/v1/market/listings/4/': () => ({ status: 200, body: listing() }),
      '/api/v1/market/listings/4/interest/': () => ({
        status: 201,
        body: { id: 9, name: 'Amina', quantity: '1.00', message: 'Friday?', created_at: '', updated_at: '' },
      }),
    })
    await open(<ListingDetail id={4} />)
    expect(await screen.findByText('Jean')).toBeOnTheScreen()
    // Ordering comes first; a question is one step away.
    expect(screen.getByRole('button', { name: 'Place order' })).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: /Just a question/ }))
    await fireEvent.changeText(screen.getByLabelText(/How much would you like/), '1')
    await fireEvent.changeText(screen.getByLabelText(/Message to the seller/), 'Friday?')
    await fireEvent.press(screen.getByRole('button', { name: 'I’m interested' }))
    expect(await screen.findByText(/Sent. Jean will see your message/)).toBeOnTheScreen()
    expect(api.calls.find((c) => c.path.endsWith('/interest/'))?.body).toEqual({ quantity: '1', message: 'Friday?' })
  }, 30_000)

  it('shows its seller who’s interested, and lets them mark it and delete it', async () => {
    saveSession(USER)
    const api = fakeApi({
      '/api/v1/auth/me/': () => ({ status: 200, body: USER }),
      '/api/v1/market/listings/4/': (_body, init) =>
        init?.method === 'DELETE'
          ? { status: 204, body: null }
          : init?.method === 'PATCH'
            ? { status: 200, body: listing({ is_mine: true, status: 'reserved', interest_count: 1 }) }
            : { status: 200, body: listing({ is_mine: true, interest_count: 1 }) },
      '/api/v1/market/listings/4/interest/': () => ({
        status: 200,
        body: [
          { id: 9, name: 'Didier', quantity: '1.00', message: 'Friday?', created_at: '', updated_at: '2026-12-02' },
        ],
      }),
    })
    await open(<ListingDetail id={4} />)
    expect(await screen.findByText('Your listing. 1 person is interested so far.')).toBeOnTheScreen()
    expect(await screen.findByText('Didier')).toBeOnTheScreen()
    expect(screen.getByText('Would like 1 tonne')).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('button', { name: 'Edit' }))
    expect(router.push).toHaveBeenCalledWith('/marketplace/4/edit')
    await fireEvent.press(screen.getByRole('button', { name: 'Mark reserved' }))
    expect(await screen.findByRole('button', { name: 'Mark available' })).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByText(/Delete this listing\?/)).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Delete it' }))
    expect(api.calls.some((c) => c.method === 'DELETE')).toBe(true)
    expect(router.replace).toHaveBeenCalledWith('/marketplace')
  }, 30_000)

  it('lets a farmer post a listing with a photo, shrunk first; a long video is refused', async () => {
    saveSession(USER)
    const api = fakeApi({
      '/api/v1/auth/me/': () => ({ status: 200, body: USER }),
      '/api/v1/network/options/': () => ({ status: 200, body: OPTIONS }),
      '/api/v1/network/profiles/': () => ({
        status: 200,
        body: [{ role: 'farmer', region: 'Eastern Province', district: 'Kayonza', crops: [] }],
      }),
      '/api/v1/production/harvests/': () => ({ status: 200, body: { from: '', to: '', totals: [], harvests: [] } }),
      '/api/v1/market/listings/': () => ({ status: 201, body: listing({ id: 12, is_mine: true, media: [] }) }),
      '/api/v1/market/listings/12/media/': () => ({ status: 201, body: listing({ id: 12, is_mine: true }) }),
    })
    await open(<ListingForm />)
    expect(await screen.findByRole('heading', { name: 'New listing' })).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('button', { name: 'Choose photos or a video' }))
    expect(await screen.findByText('Cover')).toBeOnTheScreen()
    expect(screen.getByText('Videos up to 60 seconds.')).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('button', { name: 'Post listing' }))
    expect(await screen.findByText('Give it a title.')).toBeOnTheScreen()
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Irish potatoes: 1.2 tonnes')
    await fireEvent.press(screen.getByRole('button', { name: 'Crop: —' }))
    await fireEvent.press(await screen.findByRole('button', { name: 'Irish potatoes' }))
    await fireEvent.changeText(screen.getByLabelText('Quantity'), '1.2')
    await fireEvent.press(screen.getByRole('radio', { name: 'tonnes' }))
    await fireEvent.changeText(screen.getByLabelText(/Price per tonne/), '380000')
    await fireEvent.press(screen.getByRole('button', { name: 'Post listing' }))

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/marketplace/12'))
    const created = api.calls.find((c) => c.path === '/api/v1/market/listings/' && c.method === 'POST')
    expect(created?.body).toMatchObject({
      category: 'produce',
      title: 'Irish potatoes: 1.2 tonnes',
      crop: 'irish_potato',
      quantity: '1.2',
      unit: 'tonne',
      price_per_unit: '380000',
      region: 'Eastern Province',
      district: 'Kayonza',
    })
    expect(api.calls.filter((c) => c.path === '/api/v1/market/listings/12/media/')).toHaveLength(1)
    expect(router.replace).toHaveBeenCalledWith('/marketplace/12')
  }, 30_000)
})
