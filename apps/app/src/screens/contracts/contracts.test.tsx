import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { Linking } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import { AuthProvider } from '@/auth'
import { I18nProvider } from '@/i18n'
import { fakeApi, saveSession, storage, USER } from '@/test/fake-api'

import { Contracts } from '.'
import { ContractDetail } from './detail'
import { PostDetail } from './post-detail'
import { PostForm } from './post-form'

jest.mock('@/lib/secure-storage', () => jest.requireActual('@/test/fake-api').secureStorageMock)
jest.mock('@/lib/config', () => ({ API_URL: 'http://api.test' }))
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  // Opened from Home, not as a tab's first screen: it keeps its Back link.
  useSegments: () => ['(tabs)', '(home)', 'orders'],
  useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual('react').useEffect(effect, [effect]),
}))

const router = jest.requireMock('expo-router').router as { push: jest.Mock; replace: jest.Mock }

const OPTIONS = {
  country: 'RW',
  regions: [{ name: 'Kigali', districts: ['Gasabo'] }],
  crops: [
    { value: 'irish_potato', label: 'Irish potatoes' },
    { value: 'beans', label: 'Beans' },
  ],
  buyer_types: [],
  vehicle_types: [],
  cooperatives: [],
}
const profile = (role: string) => ({ role, verification: 'verified', created_at: '', updated_at: '', region: 'Kigali' })

const post = (fields: Record<string, unknown> = {}) => ({
  id: 3,
  side: 'buy',
  owner_name: 'Kigali Fresh Foods',
  owner_kind: 'buyer',
  crop: 'irish_potato',
  crop_label: 'Irish potatoes',
  quantity: '20.00',
  unit: 'tonne',
  grade: 'A',
  price_per_unit: '380000.00',
  currency: 'RWF',
  deliver_by: '2027-03-01',
  place: 'Kimironko warehouse',
  region: 'Kigali',
  note: '',
  status: 'open',
  taken: '12.00',
  is_mine: false,
  my_contract: null,
  offers_waiting: null,
  created_at: '2026-12-20T08:00:00Z',
  ...fields,
})

const contract = (fields: Record<string, unknown> = {}) => ({
  id: 11,
  post: 3,
  offered_by: 'supplier',
  buyer_name: 'Kigali Fresh Foods',
  supplier_name: 'Jean',
  supplier_kind: 'farmer',
  crop: 'irish_potato',
  crop_label: 'Irish potatoes',
  unit: 'tonne',
  grade: 'A',
  currency: 'RWF',
  quantity: '4.00',
  price_per_unit: '380000.00',
  value: '1520000.00',
  deliver_by: '2027-03-01',
  delivery_place: 'Kimironko warehouse',
  delivery_region: 'Kigali',
  buyer_signed_at: null,
  supplier_signed_at: null,
  status: 'offered',
  delivered: '0.00',
  received: '0.00',
  side: 'supplier',
  turn: 'buyer',
  shares: [],
  phone: null,
  deliveries: [],
  events: [
    {
      id: 1,
      by: 'supplier',
      kind: 'offered',
      text: 'Grade A, washed.',
      name: 'Jean',
      created_at: '2026-12-20T09:00:00Z',
    },
  ],
  created_at: '2026-12-20T09:00:00Z',
  updated_at: '2026-12-20T09:00:00Z',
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

const me = { '/api/v1/auth/me/': () => ({ status: 200, body: USER }) }

afterEach(() => {
  storage.clear()
  router.push.mockClear()
  router.replace.mockClear()
})

describe('contracts', () => {
  it('lets a buyer post what they want to buy', async () => {
    saveSession(USER)
    const api = fakeApi({
      ...me,
      '/api/v1/network/options/': () => ({ status: 200, body: OPTIONS }),
      '/api/v1/contracts/posts/': () => ({ status: 201, body: post({ id: 5, is_mine: true }) }),
    })
    await open(<PostForm side="buy" />)
    expect(await screen.findByText('Post what you want to buy')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Post it' }))
    expect(screen.getByText('Choose a crop.')).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('button', { name: /^Crop/ }))
    await fireEvent.press(await screen.findByRole('button', { name: 'Irish potatoes' }))
    await fireEvent.changeText(screen.getByLabelText('How much? (tonnes)'), '20')
    await fireEvent.changeText(screen.getByLabelText('Price per tonne'), '380000')
    await fireEvent.changeText(screen.getByLabelText('Day'), '1')
    await fireEvent.changeText(screen.getByLabelText('Month'), '3')
    await fireEvent.changeText(screen.getByLabelText('Year'), '2027')
    await fireEvent.changeText(screen.getByLabelText(/Where should it be delivered/), 'Kimironko warehouse')
    await fireEvent.press(screen.getByRole('button', { name: 'Post it' }))

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/contracts/posts/5'))
    const sent = api.calls.find((c) => c.path === '/api/v1/contracts/posts/' && c.method === 'POST')
    expect(sent?.body).toEqual({
      side: 'buy',
      crop: 'irish_potato',
      quantity: '20',
      unit: 'tonne',
      grade: '',
      price_per_unit: '380000',
      deliver_by: '2027-03-01',
      place: 'Kimironko warehouse',
      note: '',
    })
  }, 30_000)

  it('shows the viewer’s contracts first, waiting ones marked, and posts on the other tabs', async () => {
    saveSession(USER)
    fakeApi({
      ...me,
      '/api/v1/contracts/': () => ({
        status: 200,
        body: { can_buy: true, can_sell: false, contracts: [contract({ side: 'buyer', turn: 'buyer' })] },
      }),
      '/api/v1/contracts/posts/': () => ({
        status: 200,
        body: {
          can_buy: true,
          can_sell: false,
          posts: [post({ side: 'sell', owner_name: 'Aline', crop_label: 'Beans', crop: 'beans' })],
        },
      }),
    })
    await open(<Contracts />)
    expect(await screen.findByText('Irish potatoes · Grade A')).toBeOnTheScreen()
    expect(screen.getByText('From Jean')).toBeOnTheScreen()
    expect(screen.getByText('Your turn')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Post what you want to buy' })).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Post a harvest to sell' })).toBeNull()

    await fireEvent.press(screen.getByRole('radio', { name: 'Looking to sell' }))
    expect(await screen.findByText('Beans · Grade A')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('link', { name: /Beans/ }))
    expect(router.push).toHaveBeenCalledWith('/contracts/posts/3')
  }, 30_000)

  it('lets a farmer offer on a buy post, no more than is left', async () => {
    saveSession(USER)
    const api = fakeApi({
      ...me,
      '/api/v1/network/profiles/': () => ({ status: 200, body: [profile('farmer')] }),
      '/api/v1/contracts/posts/3/': () => ({ status: 200, body: post() }),
      '/api/v1/contracts/': () => ({ status: 201, body: contract() }),
    })
    await open(<PostDetail id={3} />)
    const quantity = await screen.findByLabelText('How much? (tonnes, up to 8 tonnes)')
    expect(quantity).toHaveDisplayValue('8')
    await fireEvent.changeText(quantity, '9')
    await fireEvent.press(screen.getByRole('button', { name: 'Send offer' }))
    expect(screen.getByText('Offer more than 0 and up to 8 tonnes.')).toBeOnTheScreen()

    await fireEvent.changeText(quantity, '4')
    await fireEvent.changeText(screen.getByLabelText(/Anything else/), 'Grade A, washed.')
    await fireEvent.press(screen.getByRole('button', { name: 'Send offer' }))
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/contracts/11'))
    const sent = api.calls.find((c) => c.path === '/api/v1/contracts/' && c.method === 'POST')
    expect(sent?.body).toEqual({
      post: 3,
      quantity: '4',
      price_per_unit: '380000',
      deliver_by: '2027-03-01',
      supplier_kind: 'farmer',
      note: 'Grade A, washed.',
    })
  }, 30_000)

  it('tells a buyer only suppliers offer on a buy post', async () => {
    saveSession(USER)
    fakeApi({
      ...me,
      '/api/v1/network/profiles/': () => ({ status: 200, body: [profile('buyer')] }),
      '/api/v1/contracts/posts/3/': () => ({ status: 200, body: post() }),
    })
    await open(<PostDetail id={3} />)
    expect(await screen.findByText('Farmers and cooperatives offer to supply this.')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Send offer' })).toBeNull()
  }, 30_000)

  it('lets whoever posted accept an offer only once they agree', async () => {
    saveSession(USER)
    const api = fakeApi({
      ...me,
      '/api/v1/network/profiles/': () => ({ status: 200, body: [profile('buyer')] }),
      '/api/v1/contracts/posts/3/': () => ({
        status: 200,
        body: post({ is_mine: true, offers_waiting: 1, contracts: [contract({ side: 'buyer' })] }),
      }),
      '/api/v1/contracts/11/actions/': () => ({ status: 200, body: contract({ status: 'signing', side: 'buyer' }) }),
    })
    await open(<PostDetail id={3} />)
    expect(await screen.findByText('“Grade A, washed.”')).toBeOnTheScreen()
    const accept = screen.getByRole('button', { name: 'Accept and sign' })
    expect(accept).toBeDisabled()
    await fireEvent.press(screen.getByRole('checkbox', { name: 'I agree to these terms' }))
    await fireEvent.press(accept)
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/contracts/11'))
    expect(api.calls.find((c) => c.path === '/api/v1/contracts/11/actions/')?.body).toEqual({
      action: 'accept',
      agree: true,
    })
  }, 30_000)

  it('lets the offerer sign, then record a delivery, and call the buyer', async () => {
    saveSession(USER)
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
    const active = contract({
      status: 'active',
      buyer_signed_at: '2026-12-21T10:00:00Z',
      supplier_signed_at: '2026-12-22T10:00:00Z',
      phone: '+250788000222',
      turn: 'supplier',
    })
    const api = fakeApi({
      ...me,
      '/api/v1/contracts/11/': () => ({
        status: 200,
        body: contract({ status: 'signing', buyer_signed_at: '2026-12-21T10:00:00Z', turn: 'supplier' }),
      }),
      '/api/v1/contracts/11/actions/': (body) => ({
        status: 200,
        body:
          body?.action === 'sign'
            ? active
            : {
                ...active,
                delivered: '1.50',
                deliveries: [
                  {
                    id: 1,
                    quantity: '1.50',
                    delivered_on: '2026-12-22',
                    note: '',
                    amount: '570000.00',
                    received_at: null,
                    paid_method: '',
                    paid_on: null,
                    payment_confirmed_at: null,
                  },
                ],
              },
      }),
      '/api/v1/deliveries/jobs/': () => ({ status: 200, body: { is_partner: false, board: [], jobs: [] } }),
    })
    await open(<ContractDetail id={11} />)
    expect(
      await screen.findByText('Kigali Fresh Foods accepted and signed. Sign to start the contract.'),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('checkbox', { name: 'I agree to these terms' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Sign and start the contract' }))

    expect(await screen.findByText('4 tonnes left to deliver.')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: /Call Kigali Fresh Foods/ }))
    expect(openURL).toHaveBeenCalledWith('tel:+250788000222')

    await fireEvent.press(screen.getByRole('button', { name: 'Record a delivery' }))
    await fireEvent.changeText(screen.getByLabelText('How much? (tonnes, up to 4 tonnes)'), '1.5')
    await fireEvent.press(screen.getByRole('button', { name: 'Save delivery' }))
    expect(await screen.findByText('2.5 tonnes left to deliver.')).toBeOnTheScreen()
    const deliver = api.calls.find((c) => c.body?.action === 'deliver')
    expect(deliver?.body).toMatchObject({ action: 'deliver', quantity: '1.5', note: '' })
    expect(screen.getByRole('button', { name: 'Ask for transport' })).toBeOnTheScreen()
    openURL.mockRestore()
  }, 30_000)

  it('lets the buyer confirm a delivery arrived and mark it paid', async () => {
    saveSession(USER)
    const delivery = {
      id: 1,
      quantity: '1.50',
      delivered_on: '2026-12-22',
      note: '',
      amount: '570000.00',
      received_at: null,
      paid_method: '',
      paid_on: null,
      payment_confirmed_at: null,
    }
    const active = (d: Record<string, unknown>) =>
      contract({ status: 'active', side: 'buyer', turn: 'buyer', deliveries: [{ ...delivery, ...d }] })
    const api = fakeApi({
      ...me,
      '/api/v1/contracts/11/': () => ({ status: 200, body: active({}) }),
      '/api/v1/contracts/11/actions/': (body) => ({
        status: 200,
        body:
          body?.action === 'receive'
            ? active({ received_at: '2026-12-22T12:00:00Z' })
            : active({ received_at: '2026-12-22T12:00:00Z', paid_method: 'mobile-money', paid_on: '2026-12-22' }),
      }),
      '/api/v1/deliveries/jobs/': () => ({ status: 200, body: { is_partner: false, board: [], jobs: [] } }),
    })
    await open(<ContractDetail id={11} />)
    await fireEvent.press(await screen.findByRole('button', { name: 'It arrived' }))
    expect(await screen.findByText('Received · Not paid yet')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Mark paid' }))
    expect(await screen.findByText('Received · Paid by mobile money')).toBeOnTheScreen()
    expect(api.calls.find((c) => c.body?.action === 'paid')?.body).toEqual({
      action: 'paid',
      delivery: 1,
      method: 'mobile-money',
    })
  }, 30_000)

  it('lets a cooperative share a contract among its members', async () => {
    saveSession(USER)
    const coop = contract({
      status: 'active',
      supplier_kind: 'cooperative',
      supplier_name: 'Kayonza Growers',
      turn: 'supplier',
      members: [
        { farmer: 21, name: 'Aline' },
        { farmer: 22, name: 'Eric' },
      ],
    })
    const api = fakeApi({
      ...me,
      '/api/v1/contracts/11/': () => ({ status: 200, body: coop }),
      '/api/v1/contracts/11/actions/': () => ({
        status: 200,
        body: { ...coop, members: undefined, shares: [{ farmer: 21, farmer_name: 'Aline', quantity: '2.50' }] },
      }),
      '/api/v1/deliveries/jobs/': () => ({ status: 200, body: { is_partner: false, board: [], jobs: [] } }),
    })
    await open(<ContractDetail id={11} />)
    await fireEvent.press(await screen.findByRole('button', { name: 'Share among members' }))
    await fireEvent.changeText(screen.getByLabelText('Aline (tonnes)'), '2.5')
    expect(screen.getByText('2.5 tonnes shared of 4 tonnes')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Save shares' }))
    expect(await screen.findByText('2.5 tonnes')).toBeOnTheScreen()
    expect(api.calls.find((c) => c.body?.action === 'shares')?.body).toEqual({
      action: 'shares',
      shares: [{ farmer: 21, quantity: '2.5' }],
    })
    // The members list stays for editing again.
    await fireEvent.press(screen.getByRole('button', { name: 'Share among members' }))
    expect(screen.getByLabelText('Eric (tonnes)')).toBeOnTheScreen()
  }, 30_000)
})
