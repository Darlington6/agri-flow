import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import { AuthProvider } from '@/auth'
import { I18nProvider } from '@/i18n'
import { fakeApi, saveSession, storage, USER } from '@/test/fake-api'

import { ListingDetail } from '../marketplace/detail'
import { Orders } from '.'
import { OrderDetail } from './detail'

jest.mock('@/lib/secure-storage', () => jest.requireActual('@/test/fake-api').secureStorageMock)
jest.mock('@/lib/config', () => ({ API_URL: 'http://api.test' }))
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  // Opened from Home, not as a tab's first screen: it keeps its Back link.
  useSegments: () => ['(tabs)', '(home)', 'orders'],
  // As on a screen that's just come into view.
  useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual('react').useEffect(effect, [effect]),
}))
jest.mock('expo-image', () => ({ Image: () => null }))
jest.mock('expo-video', () => ({ useVideoPlayer: () => ({}), VideoView: () => null }))

const router = jest.requireMock('expo-router').router as { push: jest.Mock }

const listing = {
  id: 4,
  category: 'produce',
  other_kind: '',
  title: 'Irish potatoes, grade A: 1.2 tonnes',
  description: '',
  crop: 'irish_potato',
  crop_label: 'Irish potatoes',
  grade: 'A',
  quantity: '1.20',
  unit: 'tonne',
  price_per_unit: '380000.00',
  currency: 'RWF',
  negotiable: false,
  for_hire: false,
  region: 'Eastern Province',
  district: 'Kayonza',
  available_from: null,
  status: 'available',
  media: [],
  seller_kind: 'farmer',
  seller_name: 'Jean',
  is_mine: false,
  interest_count: 0,
  my_interest: null,
  my_order: null,
  open_orders: null,
  created_at: '2026-12-01T09:00:00Z',
  updated_at: '2026-12-01T09:00:00Z',
}

const order = (fields: Record<string, unknown> = {}) => ({
  id: 7,
  listing: 4,
  listing_title: 'Tomatoes: 20 crates',
  unit: 'crate',
  currency: 'RWF',
  for_hire: false,
  seller_name: 'Kayonza Growers',
  buyer_name: 'Kigali Fresh Foods',
  quantity: '8.00',
  price_per_unit: '16000.00',
  days: null,
  total: '128000.00',
  counter: null,
  handover: 'deliver',
  handover_on: null,
  handed_over: false,
  paid: null,
  status: 'placed',
  side: 'seller',
  turn: 'seller',
  events: [
    {
      id: 1,
      by: 'buyer',
      kind: 'placed',
      text: 'Monday morning?',
      name: 'Kigali Fresh Foods',
      created_at: '2026-12-20T08:15:00Z',
    },
  ],
  created_at: '2026-12-20T08:15:00Z',
  updated_at: '2026-12-20T08:15:00Z',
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
})

describe('orders', () => {
  it('lets a buyer order from a listing, no more than there is', async () => {
    saveSession(USER)
    const api = fakeApi({
      '/api/v1/auth/me/': () => ({ status: 200, body: USER }),
      '/api/v1/market/listings/4/': () => ({ status: 200, body: listing }),
      '/api/v1/market/orders/': () => ({ status: 201, body: order({ id: 9, side: 'buyer' }) }),
    })
    await open(<ListingDetail id={4} />)
    const quantity = await screen.findByLabelText('How much? (tonnes, up to 1.2 tonnes)')
    await fireEvent.changeText(quantity, '2')
    expect(screen.getByText('Only 1.2 tonnes available.')).toBeOnTheScreen()
    await fireEvent.changeText(quantity, '0.5')
    expect(screen.getByText('Total: RWF 190,000')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Deliver it to me' }))
    await fireEvent.changeText(screen.getByLabelText(/Note to the seller/), 'To Kimihurura, please.')
    await fireEvent.press(screen.getByRole('button', { name: 'Place order' }))

    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/orders/9'))
    const placed = api.calls.find((c) => c.path === '/api/v1/market/orders/' && c.method === 'POST')
    // A fixed price: no offer is sent.
    expect(placed?.body).toEqual({
      listing: 4,
      quantity: '0.5',
      handover: 'deliver',
      handover_on: null,
      note: 'To Kimihurura, please.',
    })
  }, 30_000)

  it('points a buyer with an open order at it instead', async () => {
    saveSession(USER)
    fakeApi({
      '/api/v1/auth/me/': () => ({ status: 200, body: USER }),
      '/api/v1/market/listings/4/': () => ({ status: 200, body: { ...listing, my_order: 7 } }),
    })
    await open(<ListingDetail id={4} />)
    await fireEvent.press(await screen.findByRole('button', { name: 'See your order' }))
    expect(router.push).toHaveBeenCalledWith('/orders/7')
    expect(screen.queryByRole('button', { name: 'Place order' })).toBeNull()
  }, 30_000)

  it('shows a seller the orders waiting on them', async () => {
    saveSession(USER)
    fakeApi({
      '/api/v1/auth/me/': () => ({ status: 200, body: USER }),
      '/api/v1/market/orders/': () => ({
        status: 200,
        body: {
          can_sell: true,
          orders: [order(), order({ id: 8, side: 'buyer', listing_title: 'NPK fertiliser', turn: 'seller' })],
        },
      }),
    })
    await open(<Orders />)
    expect(await screen.findByText('Tomatoes: 20 crates')).toBeOnTheScreen()
    expect(screen.getByRole('radio', { name: /Selling/ })).toBeChecked()
    expect(screen.getByText('1 to answer')).toBeOnTheScreen()
    expect(screen.getByText('Your turn')).toBeOnTheScreen()
    expect(screen.queryByText('NPK fertiliser')).toBeNull()

    await fireEvent.press(screen.getByRole('radio', { name: /Buying/ }))
    expect(screen.getByText('NPK fertiliser')).toBeOnTheScreen()
    expect(screen.getByText('From Kayonza Growers')).toBeOnTheScreen()
  }, 30_000)

  it('lets the seller accept, then mark it handed over and paid', async () => {
    saveSession(USER)
    const accepted = order({ status: 'accepted' })
    const api = fakeApi({
      '/api/v1/auth/me/': () => ({ status: 200, body: USER }),
      '/api/v1/market/orders/7/': () => ({ status: 200, body: order() }),
      '/api/v1/market/orders/7/actions/': (body) => ({
        status: 200,
        body:
          body?.action === 'accept'
            ? accepted
            : order({ status: 'completed', handed_over: true, paid: { method: 'cash', on: '2026-12-21' } }),
      }),
    })
    await open(<OrderDetail id={7} />)
    expect(await screen.findByText(/Kigali Fresh Foods would like 8 crates at RWF 16,000 \/ crate/)).toBeOnTheScreen()
    expect(screen.getByText('“Monday morning?”')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Accept' }))
    expect(await screen.findByText('To finish')).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('button', { name: 'How it was paid: Mobile money' }))
    await fireEvent.press(await screen.findByRole('button', { name: 'Cash' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Payment received' }))
    expect(await screen.findByText('Handed over and paid. This order is complete.')).toBeOnTheScreen()
    expect(api.calls.filter((c) => c.path.endsWith('/actions/')).map((c) => c.body)).toEqual([
      { action: 'accept' },
      { action: 'paid', method: 'cash' },
    ])
  }, 30_000)

  it('lets the buyer take a counter-offer and write to the seller', async () => {
    saveSession(USER)
    const countered = order({
      side: 'buyer',
      turn: 'buyer',
      status: 'countered',
      counter: { quantity: '6.00', price_per_unit: '17000.00', total: '102000.00' },
    })
    const api = fakeApi({
      '/api/v1/auth/me/': () => ({ status: 200, body: USER }),
      '/api/v1/market/orders/7/': () => ({ status: 200, body: countered }),
      '/api/v1/market/orders/7/actions/': (body) => ({
        status: 200,
        body:
          body?.action === 'message'
            ? {
                ...countered,
                events: [
                  ...countered.events,
                  {
                    id: 2,
                    by: 'buyer',
                    kind: 'message',
                    text: 'Friday?',
                    name: 'Kigali Fresh Foods',
                    created_at: '2026-12-21T09:00:00Z',
                  },
                ],
              }
            : order({
                side: 'buyer',
                status: 'accepted',
                quantity: '6.00',
                price_per_unit: '17000.00',
                total: '102000.00',
              }),
      }),
    })
    await open(<OrderDetail id={7} />)
    expect(await screen.findByText('6 crates at RWF 17,000 / crate')).toBeOnTheScreen()
    expect(screen.getByText('RWF 102,000')).toBeOnTheScreen()

    await fireEvent.changeText(screen.getByLabelText('Message Kayonza Growers'), 'Friday?')
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('Friday?')).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('button', { name: 'Accept the counter-offer' }))
    expect(await screen.findByText(/Kayonza Growers will deliver it; pay RWF 102,000/)).toBeOnTheScreen()
    expect(api.calls.filter((c) => c.path.endsWith('/actions/')).map((c) => c.body?.action)).toEqual([
      'message',
      'accept',
    ])
  }, 30_000)
})
