// The sign-in endpoints of the API, for this app. A copy of the web app's
// client (apps/web/src/lib/apiClient.ts) while both exist, with one
// difference that matters on phones: no connection is an OfflineError and
// never signs anyone out. Only the API saying the session is over does.

import { Platform } from 'react-native'

import { API_URL } from '@/lib/config'
import type { CropTotal, HarvestRecord, NewHarvest, Period } from '@/production/harvests'

import { clearSession, currentTokens, saveTokens } from './session'
import type {
  AssistedFarmer,
  CooperativeMembers,
  NewAssistedFarmer,
  Member,
  OnboardingState,
  PersonalDetails,
  Profile,
  RoleDetails,
  SelfServeRole,
  SetupOptions,
} from '@/onboarding/types'

import type { UploadFile } from '@/market/media'
import type {
  Listing,
  ListingCategory,
  ListingInput,
  ListingInterest,
  ListingStatus,
  Order,
  OrderAction,
  OrderInput,
} from '@/market/types'

import type {
  Contract,
  ContractAction,
  Job,
  JobAction,
  JobInput,
  OfferInput,
  Post,
  PostInput,
  PostSide,
} from '@/contracts/types'

import type { AccountChanges, AuthUser, SignedIn } from './types'

/** The API answered with an error. */
export class ApiError extends Error {
  status: number
  /** Messages for particular fields, e.g. { code: ['Enter the 6-digit code.'] }. */
  fields: Record<string, string[]>

  constructor(message: string, status: number, fields: Record<string, string[]> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fields = fields
  }
}

/** The API couldn't be reached: no connection, or it's down. */
export class OfflineError extends Error {
  constructor() {
    super('offline')
    this.name = 'OfflineError'
  }
}

/** The API said the session is over (signed out elsewhere, or expired). */
export class SessionEndedError extends ApiError {
  constructor() {
    super('Your session has ended. Sign in again.', 401)
    this.name = 'SessionEndedError'
  }
}

let onSessionEnded: () => void = () => {}

/** Called once the API refuses the session, so the app can show sign-in. */
export function whenSessionEnds(listener: () => void) {
  onSessionEnded = listener
}

async function send(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${API_URL}${path}`, init)
  } catch {
    throw new OfflineError()
  }
}

async function parseError(response: Response): Promise<ApiError> {
  try {
    const body = await response.json()
    if (typeof body?.detail === 'string') return new ApiError(body.detail, response.status)
    const fields: Record<string, string[]> = {}
    for (const [key, value] of Object.entries(body ?? {})) {
      fields[key] = (Array.isArray(value) ? value : [value]).map(String)
    }
    const message = Object.values(fields).flat().join(' ') || `Error ${response.status}`
    return new ApiError(message, response.status, fields)
  } catch {
    return new ApiError(`Error ${response.status}`, response.status)
  }
}

async function request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const tokens = currentTokens()
  const headers: Record<string, string> = {
    // A file upload (FormData) sets its own type, with the boundary.
    ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(init.headers as Record<string, string>),
  }
  if (tokens) headers.Authorization = `Bearer ${tokens.access}`

  const response = await send(path, { ...init, headers })

  if (response.status === 401 && tokens) {
    // Another request may have refreshed while this one was in flight.
    const now = currentTokens()
    if (retry && now && (now.refresh !== tokens.refresh || (await refreshTokens(now.refresh)))) {
      return request<T>(path, init, false)
    }
    await clearSession()
    onSessionEnded()
    throw new SessionEndedError()
  }

  if (!response.ok) throw await parseError(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

// Each refresh token works once (the API sends a new pair), so requests that
// hit 401 together share one refresh. Throws OfflineError without a
// connection: the session is kept for when it's back.
let refreshing: Promise<boolean> | null = null

function refreshTokens(refresh: string): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const response = await send('/api/v1/auth/token/refresh/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh }),
      })
      if (!response.ok) return false
      await saveTokens((await response.json()) as { access: string; refresh: string })
      return true
    } finally {
      refreshing = null
    }
  })()
  return refreshing
}

const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })

export function requestEmailSignIn(email: string) {
  return request<{ debug_code?: string; debug_link?: string }>('/api/v1/auth/magic-link/request/', post({ email }))
}

/** The 6-digit code from the sign-in email. */
export function verifyEmailCode(email: string, code: string) {
  return request<SignedIn>('/api/v1/auth/magic-link/code/', post({ email, code }))
}

export function requestPhoneCode(phoneNumber: string) {
  return request<{ debug_code?: string }>('/api/v1/auth/otp/request/', post({ phone_number: phoneNumber }))
}

export function verifyPhoneCode(phoneNumber: string, code: string) {
  return request<SignedIn>('/api/v1/auth/otp/verify/', post({ phone_number: phoneNumber, code }))
}

/**
 * `credential`: the ID token Google sent back; `nonce`: the one the web build
 * put in its request (Google's sign-in on the device hands the token over directly).
 */
export function signInWithGoogle(credential: string, nonce?: string) {
  return request<SignedIn>('/api/v1/auth/google/', post(nonce ? { credential, nonce } : { credential }))
}

export function getMe() {
  return request<AuthUser>('/api/v1/auth/me/')
}

export function updateMe(changes: AccountChanges) {
  return request<AuthUser>('/api/v1/auth/me/', { method: 'PATCH', body: JSON.stringify(changes) })
}

/** Texts a code to a number being added to the signed-in account. */
export function requestPhoneAdd(phoneNumber: string) {
  return request<{ debug_code?: string }>('/api/v1/auth/me/phone/', post({ phone_number: phoneNumber }))
}

export function confirmPhoneAdd(phoneNumber: string, code: string) {
  return request<AuthUser>('/api/v1/auth/me/phone/confirm/', post({ phone_number: phoneNumber, code }))
}

/** Emails a link that adds the address once opened (on any device; no sign-in needed there). */
export function requestEmailAdd(email: string) {
  return request<{ debug_link?: string }>('/api/v1/auth/me/email/', post({ email }))
}

// ── Setting up an account ────────────────────────────────────────────────

export function getOnboarding() {
  return request<OnboardingState>('/api/v1/onboarding/')
}

export function skipPhone() {
  return request<OnboardingState>('/api/v1/onboarding/skip-phone/', { method: 'POST' })
}

/** Records the terms version agreed to, and finishes setting up. */
export function completeOnboarding(termsVersion: string) {
  return request<AuthUser>('/api/v1/onboarding/complete/', post({ terms_version: termsVersion, accept_terms: true }))
}

/** Their private details (empty values before they're given). */
export function getPersonalDetails() {
  return request<PersonalDetails>('/api/v1/compliance/personal-details/')
}

export function savePersonalDetails(details: PersonalDetails) {
  return request<PersonalDetails>('/api/v1/compliance/personal-details/', {
    method: 'PUT',
    body: JSON.stringify(details),
  })
}

/** The farmers who chose the signed-in manager's cooperative. */
export function getCooperativeMembers() {
  return request<CooperativeMembers>('/api/v1/network/cooperative/members/')
}

/** Confirms a farmer as a member, or declines them (removing a member declines them too). */
export function decideMembership(id: number, status: 'confirmed' | 'declined') {
  return request<Member>(`/api/v1/network/cooperative/members/${id}/`, post({ status }))
}

// ── Harvests ────────────────────────────────────────────────────────────

export interface HarvestPeriodResult {
  from: string
  to: string
  totals: CropTotal[]
}

export interface MemberHarvests {
  membership_id: number
  name: string
  kg: string
  harvests: HarvestRecord[]
}

/** The signed-in farmer's harvests in a period, with totals by crop and grade. */
export function getHarvests(period: Period) {
  return request<HarvestPeriodResult & { harvests: HarvestRecord[] }>(
    `/api/v1/production/harvests/?from=${period.from}&to=${period.to}`,
  )
}

export function recordHarvest(harvest: NewHarvest) {
  return request<HarvestRecord>('/api/v1/production/harvests/', post(harvest))
}

export function removeHarvest(id: number) {
  return request<void>(`/api/v1/production/harvests/${id}/`, { method: 'DELETE' })
}

/** A cooperative's confirmed members' harvests in a period, for its manager. */
export function getCooperativeHarvests(period: Period) {
  return request<HarvestPeriodResult & { cooperative: string; members: MemberHarvests[] }>(
    `/api/v1/production/cooperative/harvests/?from=${period.from}&to=${period.to}`,
  )
}

/** The cooperative's manager records a harvest for a confirmed member. */
export function recordMemberHarvest(membershipId: number, harvest: NewHarvest) {
  return request<HarvestRecord>(`/api/v1/production/cooperative/members/${membershipId}/harvests/`, post(harvest))
}

// ── Accounts set up for farmers (assisted sign-up) ──────────────────────

export function getAssistedFarmers() {
  // areas: a field agent's regions; empty for anywhere in their country.
  return request<{ photo_uploads: boolean; areas: string[]; farmers: AssistedFarmer[] }>(
    '/api/v1/network/assisted-farmers/',
  )
}

export function requestConsentCode(phoneNumber: string) {
  return request<{ debug_code?: string }>(
    '/api/v1/network/assisted-farmers/consent-code/',
    post({ phone_number: phoneNumber }),
  )
}

export function setUpFarmer(farmer: NewAssistedFarmer) {
  return request<AssistedFarmer>('/api/v1/network/assisted-farmers/', post(farmer))
}

export function addAssistedPhone(id: number, phoneNumber: string) {
  return request<AssistedFarmer>(`/api/v1/network/assisted-farmers/${id}/phone/`, post({ phone_number: phoneNumber }))
}

/** A photo of the signed paper form: a picked or taken image (only where uploads are on). */
export function uploadConsentForm(id: number, photo: { uri: string; name: string; type: string }) {
  const body = new FormData()
  // React Native sends a { uri, name, type } part as the file itself.
  body.append('form_photo', photo as unknown as Blob)
  return request<AssistedFarmer>(`/api/v1/network/assisted-farmers/${id}/consent-form/`, { method: 'POST', body })
}

export function getSetupOptions(country: string) {
  return request<SetupOptions>(`/api/v1/network/options/?country=${encodeURIComponent(country)}`)
}

export function getProfiles() {
  return request<Profile[]>('/api/v1/network/profiles/')
}

export function createProfile<R extends SelfServeRole>(role: R, details: Partial<RoleDetails[R]>) {
  return request<Profile>('/api/v1/network/profiles/', post({ ...details, role }))
}

export function updateProfile<R extends SelfServeRole>(role: R, details: Partial<RoleDetails[R]>) {
  return request<Profile>(`/api/v1/network/profiles/${role}/`, { method: 'PATCH', body: JSON.stringify(details) })
}

/** Retires the refresh token on the server. Best effort: offline, it expires on its own. */
export async function retireRefreshToken(refresh: string): Promise<void> {
  try {
    await send('/api/v1/auth/token/logout/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh }),
    })
  } catch {
    // Offline.
  }
}

// --- Marketplace ---

export function getListings(query = '') {
  return request<{ can_sell: boolean; counts: Partial<Record<ListingCategory | 'all', number>>; listings: Listing[] }>(
    `/api/v1/market/listings/${query}`,
  )
}

export function getListing(id: number) {
  return request<Listing>(`/api/v1/market/listings/${id}/`)
}

export function createListing(listing: ListingInput) {
  return request<Listing>('/api/v1/market/listings/', post(listing))
}

export function updateListing(id: number, changes: Partial<ListingInput> & { status?: ListingStatus }) {
  return request<Listing>(`/api/v1/market/listings/${id}/`, { method: 'PATCH', body: JSON.stringify(changes) })
}

export function deleteListing(id: number) {
  return request<void>(`/api/v1/market/listings/${id}/`, { method: 'DELETE' })
}

/** A photo or the video; returns the listing with it. */
export async function addListingMedia(id: number, file: UploadFile) {
  const body = new FormData()
  if (Platform.OS === 'web') {
    // A browser needs the file itself; the picker gives a blob: or data: URL.
    const blob = await (await fetch(file.uri)).blob()
    body.append('file', new File([blob], file.name, { type: file.type }))
  } else {
    // React Native sends a { uri, name, type } part as the file itself.
    body.append('file', file as unknown as Blob)
  }
  return request<Listing>(`/api/v1/market/listings/${id}/media/`, { method: 'POST', body })
}

export function removeListingMedia(id: number, mediaId: number) {
  return request<void>(`/api/v1/market/listings/${id}/media/${mediaId}/`, { method: 'DELETE' })
}

/** Puts the photos and video in this order; the first is the cover. */
export function orderListingMedia(id: number, order: number[]) {
  return request<Listing>(`/api/v1/market/listings/${id}/media/order/`, {
    method: 'PUT',
    body: JSON.stringify({ order }),
  })
}

export function sendInterest(id: number, interest: { quantity: string | null; message: string }) {
  return request<ListingInterest>(`/api/v1/market/listings/${id}/interest/`, post(interest))
}

/** Everyone interested (the seller only). */
export function getInterests(id: number) {
  return request<ListingInterest[]>(`/api/v1/market/listings/${id}/interest/`)
}

export function getOrders(side?: 'buying' | 'selling') {
  return request<{ can_sell: boolean; orders: Order[] }>(`/api/v1/market/orders/${side ? `?side=${side}` : ''}`)
}

export function getOrder(id: number) {
  return request<Order>(`/api/v1/market/orders/${id}/`)
}

export function placeOrder(order: OrderInput) {
  return request<Order>('/api/v1/market/orders/', post(order))
}

/** One step on an order: accept, counter (quantity, price_per_unit), decline, cancel, hand-over, paid (method), message (text). */
export function orderAction(
  id: number,
  action: OrderAction,
  details: { quantity?: string; price_per_unit?: string; method?: string; text?: string } = {},
) {
  return request<Order>(`/api/v1/market/orders/${id}/actions/`, post({ action, ...details }))
}

// Contracts: posts to buy or sell, offers on them, and the contracts that come of it.
export function getPosts(query: { side?: PostSide; crop?: string; mine?: boolean } = {}) {
  const params = new URLSearchParams()
  if (query.side) params.set('side', query.side)
  if (query.crop) params.set('crop', query.crop)
  if (query.mine) params.set('mine', '1')
  const search = params.toString()
  return request<{ can_buy: boolean; can_sell: boolean; posts: Post[] }>(
    `/api/v1/contracts/posts/${search ? `?${search}` : ''}`,
  )
}

export function getPost(id: number) {
  return request<Post>(`/api/v1/contracts/posts/${id}/`)
}

export function createPost(input: PostInput) {
  return request<Post>('/api/v1/contracts/posts/', post(input))
}

export function closePost(id: number) {
  return request<Post>(`/api/v1/contracts/posts/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'closed' }),
  })
}

export function getContracts() {
  return request<{ can_buy: boolean; can_sell: boolean; contracts: Contract[] }>('/api/v1/contracts/')
}

export function getContract(id: number) {
  return request<Contract>(`/api/v1/contracts/${id}/`)
}

export function makeOffer(offer: OfferInput) {
  return request<Contract>('/api/v1/contracts/', post(offer))
}

/** One step on a contract (see the API's contracts README for each action's details). */
export function contractAction(id: number, action: ContractAction, details: Record<string, unknown> = {}) {
  return request<Contract>(`/api/v1/contracts/${id}/actions/`, post({ action, ...details }))
}

// Deliveries: transport jobs on the open board, booked by delivery partners.
export function getJobs() {
  return request<{ is_partner: boolean; board: Job[]; jobs: Job[] }>('/api/v1/deliveries/jobs/')
}

export function requestJob(input: JobInput) {
  return request<Job>('/api/v1/deliveries/jobs/', post(input))
}

export function jobAction(id: number, action: JobAction, text?: string) {
  return request<Job>(
    `/api/v1/deliveries/jobs/${id}/actions/`,
    post(text === undefined ? { action } : { action, text }),
  )
}
