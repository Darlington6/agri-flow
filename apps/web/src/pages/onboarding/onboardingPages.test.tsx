import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '@/context/AuthContext'
import { storeTokens } from '@/lib/apiClient'
import { GoogleReturnPage } from '@/pages/auth/GoogleReturnPage'
import { SignInPage } from '@/pages/auth/SignInPage'
import { WelcomePage } from './WelcomePage'
import { HomePage } from './HomePage'
import { MembersPage } from './MembersPage'
import { HarvestsPage } from './HarvestsPage'

const NEW_USER = {
  id: 7,
  phone_number: '+250788123456',
  email: null,
  display_name: 'Aline',
  country: 'RW',
  language: 'en',
  roles: [],
  needs_onboarding: true,
  onboarded_at: null,
  date_joined: '',
}
const READY = { ...NEW_USER, roles: [{ slug: 'farmer', name: 'Farmer' }], needs_onboarding: false, onboarded_at: 'x' }
const STATE = {
  steps: { name: true, place: true, role: true, phone: true, terms: false },
  next_step: 'terms',
  complete: false,
  terms_version: '2026-11-draft',
}
const FARMER = {
  role: 'farmer',
  verification: 'pending',
  created_at: '',
  updated_at: '',
  region: 'Northern Province',
  district: 'Musanze',
  crops: ['maize'],
  farm_size_hectares: null,
  cooperative: { id: 4, name: 'Abahuzamugambi', verified: true, membership: 'pending' },
  cooperative_name: '',
}

type Answers = Record<string, { status?: number; body: unknown }>

// Answers every test can share unless it says otherwise.
const DEFAULTS: Answers = {
  '/api/v1/compliance/personal-details/': {
    body: {
      legal_name: '',
      date_of_birth: null,
      gender: '',
      guardian_name: '',
      guardian_relationship: '',
      guardian_phone: '',
    },
  },
}

function renderAt(path: string, answers: Answers, signedIn = true) {
  const calls: { path: string; method: string; body: unknown }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const p = new URL(url).pathname
      calls.push({ path: p, method: init.method ?? 'GET', body: init.body ? JSON.parse(String(init.body)) : undefined })
      const answer = answers[`${init.method ?? 'GET'} ${p}`] ??
        answers[p] ??
        DEFAULTS[p] ?? { status: 404, body: { detail: 'Not found' } }
      return new Response(JSON.stringify(answer.body), { status: answer.status ?? 200 })
    }),
  )
  if (signedIn) storeTokens('access', 'refresh')
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/signin" element={<SignInPage />} />
          <Route path="/auth/google" element={<GoogleReturnPage />} />
          <Route path="/welcome" element={<WelcomePage />} />
          <Route path="/home" element={<HomePage />} />
          <Route path="/members" element={<MembersPage />} />
          <Route path="/harvests" element={<HarvestsPage />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
  return calls
}

describe('account setup pages', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('sends a new account from sign-in to /welcome', async () => {
    renderAt('/signin', {
      '/api/v1/auth/me/': { body: NEW_USER },
      '/api/v1/onboarding/': { body: STATE },
      '/api/v1/network/profiles/': { body: [FARMER] },
    })
    expect(await screen.findByRole('heading', { name: 'Welcome to AgriFlow' })).toBeInTheDocument()
  })

  it('picks up where they stopped, then goes home once they agree to the terms', async () => {
    const calls = renderAt('/welcome', {
      '/api/v1/auth/me/': { body: NEW_USER },
      '/api/v1/onboarding/': { body: STATE },
      '/api/v1/network/profiles/': { body: [FARMER] },
      'POST /api/v1/onboarding/complete/': { body: READY },
    })
    expect(await screen.findByRole('heading', { name: 'One last thing' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: 'Finish' }))

    expect(await screen.findByRole('heading', { name: 'Welcome, Aline' })).toBeInTheDocument()
    expect(await screen.findByText('Waiting for Abahuzamugambi to confirm you’re a member.')).toBeInTheDocument()
    expect(calls).toContainEqual({
      path: '/api/v1/onboarding/complete/',
      method: 'POST',
      body: { terms_version: '2026-11-draft', accept_terms: true },
    })
  })

  it("says when the account can't be loaded, and tries again", async () => {
    renderAt('/welcome', {
      '/api/v1/auth/me/': { body: NEW_USER },
      '/api/v1/onboarding/': { status: 500, body: { detail: 'Server error' } },
      '/api/v1/network/profiles/': { body: [] },
    })
    expect(await screen.findByRole('alert')).toHaveTextContent('Server error')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('keeps a set-up account out of /welcome', async () => {
    renderAt('/welcome', { '/api/v1/auth/me/': { body: READY }, '/api/v1/network/profiles/': { body: [FARMER] } })
    expect(await screen.findByRole('heading', { name: 'Welcome, Aline' })).toBeInTheDocument()
  })

  it('sends someone signed out from /home to sign in', async () => {
    renderAt('/home', {}, false)
    expect(await screen.findByRole('button', { name: 'Send link' })).toBeInTheDocument()
  })

  it("home shows each role's verification and what's coming, with the demo a click away", async () => {
    renderAt('/home', { '/api/v1/auth/me/': { body: READY }, '/api/v1/network/profiles/': { body: [FARMER] } })
    expect(await screen.findByRole('heading', { name: 'Farmer' })).toBeInTheDocument()
    expect(screen.getByText('Verification in progress')).toBeInTheDocument()
    expect(screen.getByText('See what buyers need before you plant')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Explore the demo' })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('link', { name: 'Add another role' })).toHaveAttribute('href', '/add-role')
  })

  describe('continue with Google', () => {
    // What startGoogleSignIn leaves in this tab before going to Google.
    function cameBackFromGoogle(fragment: string) {
      sessionStorage.setItem('agriflow.google-sign-in', JSON.stringify({ state: 's1', nonce: 'n1', at: Date.now() }))
      window.history.replaceState(null, '', `/auth/google#${fragment}`)
    }
    afterEach(() => {
      sessionStorage.clear()
      window.history.replaceState(null, '', '/')
    })

    it('signs in a new Google account and takes them to set up', async () => {
      cameBackFromGoogle('state=s1&id_token=google-id-token&authuser=0')
      const calls = renderAt(
        '/auth/google',
        {
          'POST /api/v1/auth/google/': { body: { access: 'a', refresh: 'r', user: NEW_USER, created: true } },
          '/api/v1/onboarding/': { body: { ...STATE, next_step: 'role' } },
          '/api/v1/network/profiles/': { body: [] },
          '/api/v1/network/options/': {
            body: { country: 'RW', regions: [], crops: [], buyer_types: [], vehicle_types: [], cooperatives: [] },
          },
        },
        false,
      )

      expect(await screen.findByRole('heading', { name: 'Welcome to AgriFlow' })).toBeInTheDocument()
      expect(calls).toContainEqual({
        path: '/api/v1/auth/google/',
        method: 'POST',
        body: { credential: 'google-id-token', nonce: 'n1' },
      })
      expect(localStorage.getItem('agriflow.auth.access')).toBe('a')
      // The token is gone from the address, and the request can't be used again.
      expect(window.location.hash).toBe('')
      expect(sessionStorage.getItem('agriflow.google-sign-in')).toBeNull()
    })

    it("goes back to sign-in and says why when Google sign-in can't be used", async () => {
      cameBackFromGoogle('state=s1&id_token=x')
      renderAt(
        '/auth/google',
        {
          'POST /api/v1/auth/google/': {
            status: 409,
            body: { detail: 'This email is linked to a different Google account.' },
          },
        },
        false,
      )
      expect(await screen.findByRole('alert')).toHaveTextContent('linked to a different Google account')
      expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument()
    })

    it('refuses an answer this tab never asked for, without calling the API', async () => {
      cameBackFromGoogle('state=someone-elses&id_token=x')
      const calls = renderAt('/auth/google', {}, false)
      expect(await screen.findByRole('alert')).toHaveTextContent('expired')
      expect(calls.filter((c) => c.path === '/api/v1/auth/google/')).toHaveLength(0)
    })

    it("goes quietly back to sign-in when they close Google's picker", async () => {
      cameBackFromGoogle('error=access_denied&state=s1')
      renderAt('/auth/google', {}, false)
      expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeInTheDocument()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
  })

  describe('a cooperative’s members', () => {
    const MANAGER = { ...READY, roles: [{ slug: 'cooperative', name: 'Cooperative' }] }
    const COOPERATIVE = {
      role: 'cooperative',
      verification: 'unverified',
      created_at: '',
      updated_at: '',
      name: 'Abahuzamugambi',
      registration_number: '',
      region: 'Northern Province',
      district: 'Musanze',
      member_count: null,
      crops: ['beans'],
      members: { confirmed: 1, pending: 1 },
    }
    const member = (id: number, name: string, status: string) => ({
      id,
      status,
      requested_at: '',
      decided_at: null,
      farmer: {
        name,
        phone_number: '+250788123456',
        region: 'Northern Province',
        district: 'Musanze',
        crops: ['Beans'],
        farm_size_hectares: null,
        verified: false,
      },
    })
    const MEMBERS = {
      cooperative: { name: 'Abahuzamugambi', confirmed: 1, pending: 1 },
      members: [member(2, 'Aline U.', 'pending'), member(1, 'Jean H.', 'confirmed')],
    }

    it('home counts the members and points to those waiting', async () => {
      renderAt('/home', { '/api/v1/auth/me/': { body: MANAGER }, '/api/v1/network/profiles/': { body: [COOPERATIVE] } })
      expect(await screen.findByText('1 member on AgriFlow, 1 waiting for you to confirm.')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Confirm members' })).toHaveAttribute('href', '/members')
    })

    it('confirms a farmer who chose the cooperative', async () => {
      const calls = renderAt('/members', {
        '/api/v1/auth/me/': { body: MANAGER },
        '/api/v1/network/cooperative/members/': { body: MEMBERS },
        'POST /api/v1/network/cooperative/members/2/': { body: member(2, 'Aline U.', 'confirmed') },
      })
      expect(await screen.findByRole('heading', { name: 'Waiting for you (1)' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Members (1)' })).toBeInTheDocument()
      expect(screen.getAllByRole('link', { name: '+250 788 123 456' })[0]).toHaveAttribute('href', 'tel:+250788123456')

      await userEvent.click(screen.getByRole('button', { name: 'Confirm Aline U.' }))
      expect(await screen.findByRole('heading', { name: 'Members (2)' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Waiting for you (0)' })).toBeInTheDocument()
      expect(calls).toContainEqual({
        path: '/api/v1/network/cooperative/members/2/',
        method: 'POST',
        body: { status: 'confirmed' },
      })
    })

    it('says so to someone who doesn’t manage a cooperative', async () => {
      renderAt('/members', {
        '/api/v1/auth/me/': { body: READY },
        '/api/v1/network/cooperative/members/': {
          status: 403,
          body: { detail: 'Only a cooperative’s manager can see its members.' },
        },
      })
      expect(await screen.findByRole('alert')).toHaveTextContent('Only a cooperative’s manager can see its members.')
    })
  })

  describe('harvests', () => {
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

    it('a farmer sees totals for the period and records a harvest in bags', async () => {
      const calls = renderAt('/harvests', {
        '/api/v1/auth/me/': { body: READY },
        '/api/v1/network/profiles/': { body: [{ ...FARMER, crops: ['maize'] }] },
        '/api/v1/network/options/': { body: OPTIONS },
        '/api/v1/production/harvests/': {
          body: {
            from: '2026-08-28',
            to: '2026-11-27',
            totals: [{ crop: 'maize', crop_label: 'Maize', kg: '3000.00', by_grade: { A: '3000.00' } }],
            harvests: [harvest()],
          },
        },
        'POST /api/v1/production/harvests/': { status: 201, body: harvest({ id: 2 }) },
      })
      expect(await screen.findByRole('heading', { name: 'Your harvests' })).toBeInTheDocument()
      expect(await screen.findByText('3 t')).toBeInTheDocument()
      expect(screen.getByText('Grade A: 3 t')).toBeInTheDocument()
      expect(screen.getByText('Maize: 30 bags of 100 kg (3 t)')).toBeInTheDocument()

      // The farmer's own crops come first.
      expect(screen.getByLabelText('Crop')).toHaveValue('maize')
      await userEvent.click(screen.getByLabelText('Bags'))
      await userEvent.type(screen.getByLabelText('Number of bags'), '12')
      await userEvent.type(screen.getByLabelText('kg in each bag'), '50')
      expect(screen.getByText('600 kg in all.')).toBeInTheDocument()
      await userEvent.click(screen.getByLabelText('Grade B'))
      await userEvent.click(screen.getByRole('button', { name: 'Record harvest' }))
      expect(await screen.findByText('Harvest recorded.')).toBeInTheDocument()
      expect(calls).toContainEqual(
        expect.objectContaining({
          path: '/api/v1/production/harvests/',
          method: 'POST',
          body: expect.objectContaining({ crop: 'maize', quantity: '12', unit: 'bag', kg_per_unit: '50', grade: 'B' }),
        }),
      )
    })

    it('a cooperative’s manager sees members’ harvests and records for one', async () => {
      const MANAGER = { ...READY, roles: [{ slug: 'cooperative', name: 'Cooperative' }] }
      const calls = renderAt('/harvests', {
        '/api/v1/auth/me/': { body: MANAGER },
        '/api/v1/network/profiles/': {
          body: [
            { role: 'cooperative', name: 'Abahuzamugambi', crops: ['beans'], members: { confirmed: 1, pending: 0 } },
          ],
        },
        '/api/v1/network/options/': { body: OPTIONS },
        '/api/v1/production/cooperative/harvests/': {
          body: {
            from: '2026-08-28',
            to: '2026-11-27',
            cooperative: 'Abahuzamugambi',
            totals: [{ crop: 'maize', crop_label: 'Maize', kg: '3000.00', by_grade: { A: '3000.00' } }],
            members: [{ membership_id: 5, name: 'Aline U.', kg: '3000.00', harvests: [harvest()] }],
          },
        },
        'POST /api/v1/production/cooperative/members/5/harvests/': { status: 201, body: harvest({ id: 3 }) },
      })
      expect(await screen.findByRole('heading', { name: 'Abahuzamugambi: members’ harvests' })).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Record for Aline U.' }))
      await userEvent.type(screen.getByLabelText('Quantity (kg)'), '250')
      await userEvent.click(screen.getAllByRole('button', { name: 'Record for Aline U.' }).at(-1)!)
      expect(await screen.findByText('Harvest recorded.')).toBeInTheDocument()
      expect(calls).toContainEqual(
        expect.objectContaining({
          path: '/api/v1/production/cooperative/members/5/harvests/',
          body: expect.objectContaining({ crop: 'beans', quantity: '250', unit: 'kg' }),
        }),
      )
    })
  })
})
