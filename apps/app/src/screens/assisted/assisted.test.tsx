import { act, fireEvent, render, screen } from '@testing-library/react-native'

import { SafeAreaProvider } from 'react-native-safe-area-context'

import { I18nProvider } from '@/i18n'
import type { SetupOptions } from '@/onboarding'

import { AssistedFlow, inAreas, type AssistedDriver } from './flow'

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: 'file:///form.jpg', fileName: 'form.jpg', mimeType: 'image/jpeg' }],
  })),
  launchImageLibraryAsync: jest.fn(),
}))
jest.mock('expo-print', () => ({ printAsync: jest.fn(async () => {}) }))
jest.mock('@/auth', () => ({
  ...jest.requireActual('@/auth'),
  useAuth: () => ({ updateAccount: jest.fn() }),
}))
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageTag: 'en-RW', regionCode: 'RW' }],
  getCalendars: () => [{ timeZone: 'Africa/Kigali' }],
}))

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, right: 0, bottom: 0, left: 0 } }

const OPTIONS: SetupOptions = {
  country: 'RW',
  regions: [{ name: 'Northern Province', districts: ['Musanze'] }],
  crops: [{ value: 'irish_potato', label: 'Irish potatoes' }],
  buyer_types: [],
  vehicle_types: [],
  cooperatives: [],
}

function fakeDriver(changes: Partial<AssistedDriver> = {}): AssistedDriver {
  return {
    country: 'RW',
    setUpBy: 'Agnes M.',
    ownCooperative: 'Abahuzamugambi',
    photoUploads: true,
    termsVersion: 'v1',
    loadOptions: jest.fn(async () => OPTIONS),
    requestCode: jest.fn(async () => ({ debugCode: '123456' })),
    setUp: jest.fn(async (farmer) => ({
      id: 9,
      name: farmer.display_name,
      phone_number: farmer.phone_number || null,
      region: 'Northern Province',
      district: 'Musanze',
      cooperative: 'Abahuzamugambi',
      consent_method: farmer.consent_method,
      has_form_photo: false,
      managed_since: '',
    })),
    uploadForm: jest.fn(async () => {}),
    ...changes,
  }
}

async function aboutTheFarmer() {
  await fireEvent.changeText(screen.getByLabelText('Full name'), 'Jeanne Mukamana')
  expect(screen.getByText(/Exactly as on their national ID/)).toBeOnTheScreen()
  await fireEvent.changeText(screen.getByLabelText('Day'), '2')
  await fireEvent.changeText(screen.getByLabelText('Month'), '5')
  await fireEvent.changeText(screen.getByLabelText('Year'), '1980')
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }))
}

async function theirFarm() {
  expect(await screen.findByText('They’ll be a member of Abahuzamugambi.')).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole('button', { name: 'Province: Choose…' }))
  await fireEvent.press(screen.getByRole('button', { name: 'Northern Province' }))
  await fireEvent.press(screen.getByRole('button', { name: 'District: Choose…' }))
  await fireEvent.press(screen.getByRole('button', { name: 'Musanze' }))
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Irish potatoes' }))
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }))
}

describe('AssistedFlow', () => {
  it('offers a field agent only their regions', async () => {
    const twoRegions = {
      ...OPTIONS,
      regions: [...OPTIONS.regions!, { name: 'Western Province', districts: ['Rubavu'] }],
    }
    const driver = fakeDriver({
      ownCooperative: null,
      areas: ['Western Province'],
      loadOptions: jest.fn(async () => twoRegions),
    })
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <I18nProvider>
          <AssistedFlow driver={driver} onDone={() => {}} />
        </I18nProvider>
      </SafeAreaProvider>,
    )
    await aboutTheFarmer()
    await fireEvent.press(await screen.findByRole('button', { name: 'Continue without a phone' }))

    expect(await screen.findByText('You set up farmers in Western Province.')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Province: Choose…' }))
    expect(screen.getByRole('button', { name: 'Western Province' })).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Northern Province' })).toBeNull()
    expect(inAreas(OPTIONS, [])).toBe(OPTIONS)
  })

  it('sets up a farmer with no phone who signs a paper form, with its photo', async () => {
    const driver = fakeDriver()
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <I18nProvider>
          <AssistedFlow driver={driver} onDone={() => {}} />
        </I18nProvider>
      </SafeAreaProvider>,
    )
    await aboutTheFarmer()
    await fireEvent.press(await screen.findByRole('button', { name: 'Continue without a phone' }))
    await theirFarm()

    // No phone: only paper.
    expect(await screen.findByText('Without a phone, they agree on paper.')).toBeOnTheScreen()
    expect(screen.queryByRole('radio', { name: 'A code to their phone' })).toBeNull()
    await fireEvent.press(screen.getByRole('button', { name: 'Print the form' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Take a photo' }))
    expect(await screen.findByText('Photo added.')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Set up their account' })).toBeDisabled()
    await fireEvent.press(screen.getByRole('checkbox', { name: /They signed the form/ }))
    await fireEvent.press(screen.getByRole('button', { name: 'Set up their account' }))

    expect(await screen.findByText(/Jeanne M\.’s account is set up, as a member of Abahuzamugambi/)).toBeOnTheScreen()
    expect(driver.setUp).toHaveBeenCalledWith(
      expect.objectContaining({
        display_name: 'Jeanne M.',
        phone_number: '',
        personal: expect.objectContaining({ legal_name: 'Jeanne Mukamana', date_of_birth: '1980-05-02' }),
        farm: expect.objectContaining({ region: 'Northern Province', crops: ['irish_potato'] }),
        consent_method: 'paper',
        signed_paper_form: true,
      }),
    )
    expect(driver.uploadForm).toHaveBeenCalledWith(9, {
      uri: 'file:///form.jpg',
      name: 'form.jpg',
      type: 'image/jpeg',
    })
    expect(jest.requireMock('expo-print').printAsync).toHaveBeenCalled()
  }, 30_000)

  it('sets up one account however often the form is sent', async () => {
    // The photo fails the first time, so they try again: the same form, the same key.
    const uploadForm = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
    const base = fakeDriver()
    let release: () => void = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    const setUp = jest.fn(async (farmer: Parameters<AssistedDriver['setUp']>[0]) => {
      await held
      return base.setUp(farmer)
    })
    const driver = fakeDriver({ uploadForm, setUp })
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <I18nProvider>
          <AssistedFlow driver={driver} onDone={() => {}} />
        </I18nProvider>
      </SafeAreaProvider>,
    )
    await aboutTheFarmer()
    await fireEvent.press(await screen.findByRole('button', { name: 'Continue without a phone' }))
    await theirFarm()
    await fireEvent.press(await screen.findByRole('button', { name: 'Take a photo' }))
    expect(await screen.findByText('Photo added.')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('checkbox', { name: /They signed the form/ }))

    const submit = screen.getByRole('button', { name: 'Set up their account' })
    // A second tap while the first is still on its way is ignored.
    await act(async () => {
      void fireEvent.press(submit)
      void fireEvent.press(submit)
      release()
    })
    expect(await screen.findByText('Something went wrong. Try again.')).toBeOnTheScreen()
    expect(driver.setUp).toHaveBeenCalledTimes(1)

    await fireEvent.press(screen.getByRole('button', { name: 'Set up their account' }))
    expect(await screen.findByText(/Jeanne M\.’s account is set up/)).toBeOnTheScreen()
    const keys = jest.mocked(driver.setUp).mock.calls.map(([farmer]) => farmer.request_key)
    expect(keys).toHaveLength(2)
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/)
    expect(keys[1]).toBe(keys[0])
  }, 30_000)

  it('or by a code texted to their phone, which they read out', async () => {
    const driver = fakeDriver()
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <I18nProvider>
          <AssistedFlow driver={driver} onDone={() => {}} />
        </I18nProvider>
      </SafeAreaProvider>,
    )
    await aboutTheFarmer()
    await fireEvent.changeText(await screen.findByLabelText('Their phone number (optional)'), '0788 123 456')
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }))
    await theirFarm()

    await fireEvent.press(await screen.findByRole('button', { name: 'Text them a code' }))
    expect(await screen.findByText(/123456/)).toBeOnTheScreen()
    await fireEvent.changeText(screen.getByLabelText('The code they read out'), '123456')
    await fireEvent.press(screen.getByRole('button', { name: 'Set up their account' }))

    expect(await screen.findByText(/account is set up/)).toBeOnTheScreen()
    expect(driver.requestCode).toHaveBeenCalledWith('+250788123456')
    expect(driver.setUp).toHaveBeenCalledWith(
      expect.objectContaining({ phone_number: '+250788123456', consent_method: 'sms_code', consent_code: '123456' }),
    )
  }, 30_000)
})
