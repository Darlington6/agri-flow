import { fireEvent, render, screen } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import { AuthProvider } from '@/auth'
import { I18nProvider } from '@/i18n'
import { fakeApi, saveSession, storage, USER } from '@/test/fake-api'

import { Harvests } from '.'

jest.mock('@/lib/secure-storage', () => jest.requireActual('@/test/fake-api').secureStorageMock)
jest.mock('@/lib/config', () => ({ API_URL: 'http://api.test' }))
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useSegments: () => ['(tabs)', '(home)', 'harvests'],
}))

const OPTIONS = {
  country: 'RW',
  regions: [],
  crops: [
    { value: 'beans', label: 'Beans' },
    { value: 'maize', label: 'Maize' },
  ],
  buyer_types: [],
  vehicle_types: [],
  cooperatives: [],
}

const harvest = (fields: Record<string, unknown> = {}) => ({
  id: 1,
  crop: 'maize',
  crop_label: 'Maize',
  quantity: '30.00',
  unit: 'bag',
  kg_per_unit: '100.00',
  quantity_kg: '3000.00',
  grade: 'A',
  harvested_on: '2026-11-20',
  note: '',
  recorded_by_farmer: true,
  created_at: '',
  ...fields,
})

const TOTALS = [{ crop: 'maize', crop_label: 'Maize', kg: '3000.00', by_grade: { A: '3000.00' } }]

async function open() {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      }}
    >
      <AuthProvider>
        <I18nProvider>
          <Harvests />
        </I18nProvider>
      </AuthProvider>
    </SafeAreaProvider>,
  )
}

afterEach(() => storage.clear())

describe('Harvests', () => {
  it('a farmer sees totals for the period and records a harvest in bags', async () => {
    saveSession(USER)
    const api = fakeApi({
      '/api/v1/auth/me/': () => ({ status: 200, body: USER }),
      '/api/v1/network/profiles/': () => ({ status: 200, body: [{ role: 'farmer', crops: ['maize'] }] }),
      '/api/v1/network/options/': () => ({ status: 200, body: OPTIONS }),
      '/api/v1/production/harvests/': (body) =>
        body
          ? { status: 201, body: harvest({ id: 2 }) }
          : { status: 200, body: { from: '', to: '', totals: TOTALS, harvests: [harvest()] } },
    })
    await open()
    expect(await screen.findByRole('heading', { name: 'Your harvests' })).toBeOnTheScreen()
    expect(await screen.findByText('3 t')).toBeOnTheScreen()
    expect(screen.getByText('Grade A: 3 t')).toBeOnTheScreen()
    expect(screen.getByText('Maize: 30 bags of 100 kg (3 t)')).toBeOnTheScreen()

    // The farmer's own crop comes first.
    expect(screen.getByRole('button', { name: 'Crop: Maize' })).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('radio', { name: 'Bags' }))
    await fireEvent.changeText(screen.getByLabelText('Number of bags'), '12')
    await fireEvent.changeText(screen.getByLabelText('kg in each bag'), '50')
    expect(screen.getByText('600 kg in all.')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('radio', { name: 'Grade B' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Record harvest' }))
    expect(await screen.findByText('Harvest recorded.')).toBeOnTheScreen()
    expect(api.calls.find((c) => c.body)?.body).toMatchObject({
      crop: 'maize',
      quantity: '12',
      unit: 'bag',
      kg_per_unit: '50',
      grade: 'B',
    })
  }, 30_000)

  it('a cooperative’s manager sees members’ harvests and records for one', async () => {
    saveSession(USER)
    const api = fakeApi({
      '/api/v1/auth/me/': () => ({ status: 200, body: USER }),
      '/api/v1/network/profiles/': () => ({
        status: 200,
        body: [{ role: 'cooperative', crops: ['beans'], members: { confirmed: 1, pending: 0 } }],
      }),
      '/api/v1/network/options/': () => ({ status: 200, body: OPTIONS }),
      '/api/v1/production/cooperative/harvests/': () => ({
        status: 200,
        body: {
          from: '',
          to: '',
          cooperative: 'Abahuzamugambi',
          totals: TOTALS,
          members: [{ membership_id: 5, name: 'Aline U.', kg: '3000.00', harvests: [harvest()] }],
        },
      }),
      '/api/v1/production/cooperative/members/5/harvests/': () => ({ status: 201, body: harvest({ id: 3 }) }),
    })
    await open()
    expect(await screen.findByRole('heading', { name: 'Abahuzamugambi: members’ harvests' })).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Record for Aline U.' }))
    await fireEvent.changeText(screen.getByLabelText('Quantity (kg)'), '250')
    await fireEvent.press(screen.getAllByRole('button', { name: 'Record for Aline U.' }).at(-1)!)
    expect(await screen.findByText('Harvest recorded.')).toBeOnTheScreen()
    expect(api.calls.find((c) => c.path.includes('/members/5/harvests/'))?.body).toMatchObject({
      crop: 'beans',
      quantity: '250',
      unit: 'kg',
    })
  }, 30_000)

  it('asks for a quantity before saving', async () => {
    saveSession(USER)
    const api = fakeApi({
      '/api/v1/auth/me/': () => ({ status: 200, body: USER }),
      '/api/v1/network/profiles/': () => ({ status: 200, body: [{ role: 'farmer', crops: [] }] }),
      '/api/v1/network/options/': () => ({ status: 200, body: OPTIONS }),
      '/api/v1/production/harvests/': () => ({ status: 200, body: { from: '', to: '', totals: [], harvests: [] } }),
    })
    await open()
    expect(await screen.findByText('No harvests recorded in this period.')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Record harvest' }))
    expect(screen.getByText('Enter how much was harvested.')).toBeOnTheScreen()
    expect(api.calls.filter((c) => c.body)).toHaveLength(0)
  })
})
