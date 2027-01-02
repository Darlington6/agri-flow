import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import { AuthProvider } from '@/auth'
import { I18nProvider } from '@/i18n'
import { fakeApi, saveSession, storage, USER } from '@/test/fake-api'

import { Deliveries } from '.'
import { TransportCard } from './transport-card'

jest.mock('@/lib/secure-storage', () => jest.requireActual('@/test/fake-api').secureStorageMock)
jest.mock('@/lib/config', () => ({ API_URL: 'http://api.test' }))
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  // Opened from Home, not as a tab's first screen: it keeps its Back link.
  useSegments: () => ['(tabs)', '(home)', 'orders'],
  useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual('react').useEffect(effect, [effect]),
}))

const router = jest.requireMock('expo-router').router as { push: jest.Mock }

const job = (fields: Record<string, unknown> = {}) => ({
  id: 31,
  for_what: 'contract',
  contract: 11,
  order: null,
  requester_name: 'Kayonza Growers',
  receiver_name: 'Kigali Fresh Foods',
  load: 'Irish potato, 4 tonnes',
  from_region: 'Eastern Province',
  from_place: 'Kayonza',
  to_region: 'Kigali',
  to_place: 'Kimironko warehouse',
  pickup_on: '2027-01-05',
  fee: '60000.00',
  currency: 'RWF',
  note: '',
  status: 'open',
  partner_name: '',
  booked_at: null,
  picked_up_at: null,
  delivered_at: null,
  confirmed_at: null,
  cancel_reason: '',
  role: null,
  phones: {},
  release_until: null,
  can_release: false,
  created_at: '2026-12-22T08:00:00Z',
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
})

describe('deliveries', () => {
  it('lets a driver book a job from the board, then mark it picked up', async () => {
    saveSession(USER)
    const booked = job({
      status: 'booked',
      role: 'partner',
      partner_name: 'Moto Express',
      phones: { requester: '+250788000111' },
      release_until: '2026-12-29',
      can_release: true,
    })
    const api = fakeApi({
      ...me,
      '/api/v1/deliveries/jobs/': () => ({ status: 200, body: { is_partner: true, board: [job()], jobs: [] } }),
      '/api/v1/deliveries/jobs/31/actions/': (body) => ({
        status: 200,
        body: body?.action === 'book' ? booked : { ...booked, status: 'picked-up', can_release: false },
      }),
    })
    await open(<Deliveries />)
    expect(await screen.findByText('Irish potato, 4 tonnes')).toBeOnTheScreen()
    expect(screen.getByText('Kayonza → Kimironko warehouse')).toBeOnTheScreen()
    expect(screen.getByText('RWF 60,000, paid directly')).toBeOnTheScreen()
    expect(screen.getByRole('radio', { name: 'Job board (1)' })).toBeChecked()

    await fireEvent.press(screen.getByRole('button', { name: 'Book this job' }))
    expect(await screen.findByRole('radio', { name: 'Your jobs' })).toBeChecked()
    expect(screen.getByText('You can give it back until 29 Dec 2026.')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: /Call Kayonza Growers/ })).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('button', { name: 'Picked up' }))
    expect(await screen.findByRole('button', { name: 'Delivered' })).toBeOnTheScreen()
    expect(api.calls.filter((c) => c.path === '/api/v1/deliveries/jobs/31/actions/').map((c) => c.body)).toEqual([
      { action: 'book' },
      { action: 'picked-up' },
    ])
  }, 30_000)

  it('tells a driver when it is too late to give a job back', async () => {
    saveSession(USER)
    fakeApi({
      ...me,
      '/api/v1/deliveries/jobs/': () => ({
        status: 200,
        body: { is_partner: true, board: [], jobs: [job({ status: 'booked', role: 'partner', can_release: false })] },
      }),
    })
    await open(<Deliveries />)
    await fireEvent.press(await screen.findByRole('radio', { name: 'Your jobs' }))
    expect(
      screen.getByText('It’s too close to the pickup to give it back. Call Kayonza Growers to sort it out.'),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Give it back' })).toBeNull()
  }, 30_000)

  it('shows someone who isn’t a driver the transport they asked for', async () => {
    saveSession(USER)
    fakeApi({
      ...me,
      '/api/v1/deliveries/jobs/': () => ({
        status: 200,
        body: { is_partner: false, board: [], jobs: [job({ role: 'requester' })] },
      }),
    })
    await open(<Deliveries />)
    expect(await screen.findByText('Waiting for a driver')).toBeOnTheScreen()
    expect(screen.queryByRole('radio')).toBeNull()
    await fireEvent.press(screen.getByRole('button', { name: 'See the contract' }))
    expect(router.push).toHaveBeenCalledWith('/contracts/11')
  }, 30_000)

  it('lets a supplier ask for transport on a contract', async () => {
    saveSession(USER)
    const api = fakeApi({
      ...me,
      '/api/v1/deliveries/jobs/': (body) =>
        body
          ? { status: 201, body: job({ role: 'requester' }) }
          : { status: 200, body: { is_partner: false, board: [], jobs: [] } },
    })
    await open(<TransportCard contract={11} canAsk currency="RWF" />)
    await fireEvent.press(await screen.findByRole('button', { name: 'Ask for transport' }))
    await fireEvent.changeText(screen.getByLabelText('Day'), '5')
    await fireEvent.changeText(screen.getByLabelText('Month'), '1')
    await fireEvent.changeText(screen.getByLabelText('Year'), '2027')
    await fireEvent.changeText(screen.getByLabelText('Fee you’ll pay (RWF)'), '60000')
    await fireEvent.press(screen.getByRole('button', { name: 'Post the job' }))

    expect(await screen.findByText('Waiting for a driver')).toBeOnTheScreen()
    const sent = api.calls.find((c) => c.path === '/api/v1/deliveries/jobs/' && c.method === 'POST')
    expect(sent?.body).toEqual({ contract: 11, pickup_on: '2027-01-05', fee: '60000', note: '' })
    // A booked job needs a reason to cancel; an open one doesn't.
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel the job' }))
    expect(screen.getByRole('button', { name: 'Yes, cancel it' })).toBeEnabled()
  }, 30_000)

  it('lets the receiver confirm transport arrived', async () => {
    saveSession(USER)
    const api = fakeApi({
      ...me,
      '/api/v1/deliveries/jobs/': () => ({
        status: 200,
        body: {
          is_partner: false,
          board: [],
          jobs: [
            job({
              status: 'delivered',
              role: 'receiver',
              partner_name: 'Moto Express',
              phones: { partner: '+250788000333' },
            }),
          ],
        },
      }),
      '/api/v1/deliveries/jobs/31/actions/': () => ({
        status: 200,
        body: job({ status: 'confirmed', role: 'receiver', partner_name: 'Moto Express' }),
      }),
    })
    await open(<TransportCard contract={11} canAsk currency="RWF" />)
    expect(await screen.findByRole('button', { name: /Call Moto Express/ })).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'It arrived' }))
    await waitFor(() => expect(screen.getByText(/Arrived · 5 Jan 2027 · Moto Express/)).toBeOnTheScreen())
    expect(api.calls.find((c) => c.path === '/api/v1/deliveries/jobs/31/actions/')?.body).toEqual({ action: 'confirm' })
  }, 30_000)
})
