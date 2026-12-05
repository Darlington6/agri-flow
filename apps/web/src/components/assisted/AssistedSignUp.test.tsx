import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { SetupOptions } from '@/lib/apiClient'
import { inAreas } from '@/lib/areas'
import { AssistedSignUp, type AssistedDriver } from './AssistedSignUp'

const OPTIONS: SetupOptions = {
  country: 'RW',
  regions: [{ name: 'Northern Province', districts: ['Musanze'] }],
  crops: [{ value: 'irish_potato', label: 'Irish potatoes' }],
  buyer_types: [],
  vehicle_types: [],
  cooperatives: [{ id: 4, name: 'Abahuzamugambi', region: 'Northern Province', district: 'Musanze', verified: true }],
}

function fakeDriver(changes: Partial<AssistedDriver> = {}): AssistedDriver {
  return {
    country: 'RW',
    setUpBy: 'Agnes M.',
    ownCooperative: 'Abahuzamugambi',
    photoUploads: true,
    termsVersion: 'v1',
    loadOptions: vi.fn(async () => OPTIONS),
    requestCode: vi.fn(async () => ({ debugCode: '123456' })),
    setUp: vi.fn(async (farmer) => ({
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
    uploadForm: vi.fn(async () => {}),
    ...changes,
  }
}

async function aboutAndFarm() {
  await userEvent.type(screen.getByLabelText('Full name'), 'Jeanne Mukamana')
  expect(screen.getByText(/Exactly as on their national ID/)).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('Date of birth'), '1980-05-02')
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
}

async function farm() {
  expect(
    await screen.findByText(
      (_, el) => el?.tagName === 'P' && el.textContent === 'They’ll be a member of Abahuzamugambi.',
    ),
  ).toBeInTheDocument()
  await userEvent.selectOptions(await screen.findByLabelText('Province'), 'Northern Province')
  await userEvent.selectOptions(screen.getByLabelText('District'), 'Musanze')
  await userEvent.click(screen.getByRole('button', { name: 'Irish potatoes' }))
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
}

describe('AssistedSignUp', () => {
  it('sets up a farmer with no phone who signs a paper form, with its photo', async () => {
    const driver = fakeDriver()
    render(<AssistedSignUp driver={driver} onDone={() => {}} />)
    await aboutAndFarm()

    await userEvent.click(screen.getByRole('button', { name: 'Continue without a phone' }))
    await farm()

    // No phone: only paper.
    expect(screen.getByLabelText('A code to their phone')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Set up their account' })).toBeDisabled()
    const photo = new File(['jpeg'], 'form.jpg', { type: 'image/jpeg' })
    await userEvent.upload(screen.getByLabelText(/Photo of the signed form/), photo)
    await userEvent.click(screen.getByLabelText(/They signed the form/))
    await userEvent.click(screen.getByRole('button', { name: 'Set up their account' }))

    expect(await screen.findByRole('heading', { name: 'Account set up' })).toBeInTheDocument()
    expect(screen.getByText(/Jeanne M\.’s account is set up, as a member of Abahuzamugambi/)).toBeInTheDocument()
    expect(driver.setUp).toHaveBeenCalledWith(
      expect.objectContaining({
        display_name: 'Jeanne M.',
        phone_number: '',
        personal: expect.objectContaining({ legal_name: 'Jeanne Mukamana', date_of_birth: '1980-05-02' }),
        farm: expect.objectContaining({ region: 'Northern Province', crops: ['irish_potato'] }),
        cooperative_id: null,
        consent_method: 'paper',
        signed_paper_form: true,
      }),
    )
    expect(driver.uploadForm).toHaveBeenCalledWith(9, photo)
  })

  it('sets up one account however often the form is sent', async () => {
    // The photo fails the first time, so they try again: the same form, the same key.
    const uploadForm = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
    const base = fakeDriver()
    let release: () => void = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    const setUp = vi.fn(async (farmer: Parameters<AssistedDriver['setUp']>[0]) => {
      await held
      return base.setUp(farmer)
    })
    const driver = fakeDriver({ uploadForm, setUp })
    render(<AssistedSignUp driver={driver} onDone={() => {}} />)
    await aboutAndFarm()
    await userEvent.click(screen.getByRole('button', { name: 'Continue without a phone' }))
    await farm()
    const photo = new File(['jpeg'], 'form.jpg', { type: 'image/jpeg' })
    await userEvent.upload(screen.getByLabelText(/Photo of the signed form/), photo)
    await userEvent.click(screen.getByLabelText(/They signed the form/))

    // Sent again (Enter pressed twice) while the first is on its way: ignored.
    const form = screen.getByRole('button', { name: 'Set up their account' }).closest('form')!
    fireEvent.submit(form)
    fireEvent.submit(form)
    release()
    expect(await screen.findByText('Something went wrong. Try again.')).toBeInTheDocument()
    expect(driver.setUp).toHaveBeenCalledTimes(1)

    await userEvent.click(screen.getByRole('button', { name: 'Set up their account' }))
    expect(await screen.findByRole('heading', { name: 'Account set up' })).toBeInTheDocument()
    const keys = vi.mocked(driver.setUp).mock.calls.map(([farmer]) => farmer.request_key)
    expect(keys).toHaveLength(2)
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/)
    expect(keys[1]).toBe(keys[0])
  })

  it('or by a code texted to their phone, which they read out', async () => {
    const driver = fakeDriver({ ownCooperative: null })
    render(<AssistedSignUp driver={driver} onDone={() => {}} />)
    await aboutAndFarm()
    await userEvent.type(screen.getByLabelText(/Their phone number/), '0788 123 456')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    // A field agent chooses the cooperative.
    await userEvent.selectOptions(await screen.findByLabelText('Province'), 'Northern Province')
    await userEvent.selectOptions(screen.getByLabelText('District'), 'Musanze')
    await userEvent.click(screen.getByRole('button', { name: 'Irish potatoes' }))
    await userEvent.selectOptions(screen.getByLabelText(/Your cooperative/), 'Abahuzamugambi, Musanze')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await userEvent.click(screen.getByRole('button', { name: 'Text them a code' }))
    expect(await screen.findByText(/code is 123456/)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('The code they read out'), '123456')
    await userEvent.click(screen.getByRole('button', { name: 'Set up their account' }))

    expect(await screen.findByRole('heading', { name: 'Account set up' })).toBeInTheDocument()
    expect(driver.requestCode).toHaveBeenCalledWith(expect.stringMatching(/788123456$/))
    expect(driver.setUp).toHaveBeenCalledWith(
      expect.objectContaining({ consent_method: 'sms_code', consent_code: '123456', cooperative_id: 4 }),
    )
    expect(driver.uploadForm).not.toHaveBeenCalled()
  })

  it('offers a field agent only their regions', async () => {
    const twoRegions = {
      ...OPTIONS,
      regions: [...OPTIONS.regions!, { name: 'Western Province', districts: ['Rubavu'] }],
    }
    const driver = fakeDriver({
      ownCooperative: null,
      areas: ['Western Province'],
      loadOptions: vi.fn(async () => twoRegions),
    })
    render(<AssistedSignUp driver={driver} onDone={() => {}} />)
    await aboutAndFarm()
    await userEvent.click(screen.getByRole('button', { name: 'Continue without a phone' }))

    expect(await screen.findByText('You set up farmers in Western Province.')).toBeInTheDocument()
    const provinces = screen.getByLabelText('Province')
    expect([...provinces.querySelectorAll('option')].map((o) => o.textContent)).not.toContain('Northern Province')
    expect([...provinces.querySelectorAll('option')].map((o) => o.textContent)).toContain('Western Province')
  })
})

describe('inAreas', () => {
  it('keeps every region when none are assigned, or the country has no list', () => {
    expect(inAreas(OPTIONS, [])).toBe(OPTIONS)
    const typed = { ...OPTIONS, regions: null }
    expect(inAreas(typed, ['Western Province'])).toBe(typed)
  })
})
