import type { Session } from '@/context/SessionContext'
import { buyerById } from '@/data/buyers'
import { farmerGroupById } from '@/data/cooperatives'
import { farmerById } from '@/data/farmers'
import type {
  ContractDelivery,
  ContractGrade,
  ContractPayment,
  ContractPost,
  ContractShare,
  ContractSide,
  ContractUnit,
  DemoRegion,
  PostSide,
  SupplierKind,
  SupplyContract,
  SupplyEvent,
  SupplyStatus,
} from '@/types'
import { formatMoneyFull } from './format'
import { cropLabel, sellerOf } from './marketplaceDemo'
import { isAdminRole } from './permissions'

// Contracts: posts to buy or to sell, offers on them, and each contract's
// steps as pure functions (the demo's data context stores them). The rules
// and messages match apps/api apps/contracts/services.py.

export class ContractError extends Error {}

export interface ContractBuyer {
  id: string
  name: string
  region: DemoRegion
}

export interface ContractSupplier {
  id: string
  name: string
  kind: SupplierKind
  region: DemoRegion
}

const BUYER_REGION: DemoRegion = 'City of Kigali'

/** Who the signed-in demo role buys as under contract: buyers only. */
export function contractBuyerOf(session: Session | null): ContractBuyer | null {
  if (session?.role !== 'Buyer' || !session.buyerId) return null
  const buyer = buyerById(session.buyerId)
  return buyer ? { id: buyer.id, name: buyer.name, region: BUYER_REGION } : null
}

/** Who the signed-in demo role supplies as: its farm or its cooperative. */
export function contractSupplierOf(session: Session | null): ContractSupplier | null {
  const seller = sellerOf(session)
  if (!seller || seller.kind === 'staff') return null
  return { id: seller.id, name: seller.name, kind: seller.kind, region: seller.region }
}

export function canSeeAllContracts(session: Session | null): boolean {
  return isAdminRole(session?.role)
}

export type Viewer = ContractSide | 'member'

/** The signed-in role's part in a contract: a side, a cooperative member with a share, or null. */
export function sideOf(contract: SupplyContract, session: Session | null): Viewer | null {
  if (contractSupplierOf(session)?.id === contract.supplierId) return 'supplier'
  if (contractBuyerOf(session)?.id === contract.buyerId) return 'buyer'
  if (session?.farmerId && contract.shares.some((s) => s.farmerId === session.farmerId)) return 'member'
  return null
}

export function isMyPost(post: ContractPost, session: Session | null): boolean {
  const me = post.side === 'buy' ? contractBuyerOf(session) : contractSupplierOf(session)
  return me?.id === post.ownerId
}

/** Who answers this post: suppliers answer posts to buy, buyers posts to sell. */
export function canOffer(post: ContractPost, session: Session | null): boolean {
  if (post.status !== 'open' || isMyPost(post, session)) return false
  return post.side === 'buy' ? contractSupplierOf(session) !== null : contractBuyerOf(session) !== null
}

// --- Words ---

export const UNITS: { value: ContractUnit; label: string; one: string }[] = [
  { value: 'tonne', label: 'Tonnes', one: 'tonne' },
  { value: 'kg', label: 'Kilograms', one: 'kg' },
  { value: 'bag', label: 'Bags', one: 'bag' },
  { value: 'crate', label: 'Crates', one: 'crate' },
]

export const GRADES: { value: ContractGrade; label: string }[] = [
  { value: '', label: 'Any grade' },
  { value: 'A', label: 'Grade A' },
  { value: 'B', label: 'Grade B' },
  { value: 'C', label: 'Grade C' },
]

export const PAYMENT_METHODS: { value: ContractPayment; label: string }[] = [
  { value: 'mobile-money', label: 'Mobile money' },
  { value: 'bank', label: 'Bank transfer' },
  { value: 'cash', label: 'Cash' },
]

export const POST_SIDE_LABEL: Record<PostSide, string> = { buy: 'Looking to buy', sell: 'Looking to sell' }

export const STATUS_LABEL: Record<SupplyStatus, string> = {
  offered: 'Offer',
  signing: 'Waiting to be signed',
  active: 'Active',
  completed: 'Completed',
  declined: 'Declined',
  withdrawn: 'Withdrawn',
  cancelled: 'Cancelled',
}

export const STATUS_TONE: Record<SupplyStatus, 'good' | 'warn' | 'info' | 'risk' | 'neutral'> = {
  offered: 'info',
  signing: 'warn',
  active: 'good',
  completed: 'neutral',
  declined: 'risk',
  withdrawn: 'neutral',
  cancelled: 'neutral',
}

export const EVENT_TEXT: Record<Exclude<SupplyEvent['kind'], 'message'>, string> = {
  offered: 'made an offer',
  accepted: 'accepted and signed',
  declined: 'declined',
  withdrawn: 'withdrew the offer',
  signed: 'signed: the contract has started',
  shares: 'shared it out among members',
  delivered: 'recorded a delivery',
  received: 'confirmed receiving a delivery',
  paid: 'marked a delivery paid',
  'payment-confirmed': 'confirmed a payment',
  completed: 'completed the contract',
  cancelled: 'cancelled the contract',
}

const round = (n: number) => Math.round(n * 1000) / 1000

export function describeAmount(quantity: number, unit: ContractUnit): string {
  const one = UNITS.find((u) => u.value === unit)!.one
  const n = round(quantity).toLocaleString('en')
  if (unit === 'kg') return `${n} kg`
  return `${n} ${quantity === 1 ? one : `${one}s`}`
}

export function describePrice(item: { pricePerUnit: number; unit: ContractUnit; currency: string }): string {
  return `${formatMoneyFull(item.pricePerUnit, item.currency)} / ${UNITS.find((u) => u.value === item.unit)!.one}`
}

export function gradeLabel(grade: ContractGrade): string {
  return GRADES.find((g) => g.value === grade)!.label
}

/** "Irish potatoes, grade A" */
export function describeCrop(item: { cropId: string; grade: ContractGrade }): string {
  return item.grade ? `${cropLabel(item.cropId)}, grade ${item.grade}` : cropLabel(item.cropId)
}

export function contractValue(c: Pick<SupplyContract, 'quantity' | 'pricePerUnit'>): number {
  return Math.round(c.quantity * c.pricePerUnit)
}

export function deliveryAmount(c: SupplyContract, d: ContractDelivery): number {
  return Math.round(d.quantity * c.pricePerUnit)
}

// --- Progress ---

const OPEN: SupplyStatus[] = ['offered', 'signing', 'active']
const AGREED: SupplyStatus[] = ['signing', 'active', 'completed']

export function isOpen(c: Pick<SupplyContract, 'status'>): boolean {
  return OPEN.includes(c.status)
}

/** How much of the post agreed contracts take up. */
export function taken(post: ContractPost, contracts: SupplyContract[]): number {
  return round(
    contracts.filter((c) => c.postId === post.id && AGREED.includes(c.status)).reduce((t, c) => t + c.quantity, 0),
  )
}

export function left(post: ContractPost, contracts: SupplyContract[]): number {
  return round(Math.max(0, post.quantity - taken(post, contracts)))
}

export function delivered(c: SupplyContract): number {
  return round(c.deliveries.reduce((t, d) => t + d.quantity, 0))
}

export function received(c: SupplyContract): number {
  return round(c.deliveries.filter((d) => d.receivedAt).reduce((t, d) => t + d.quantity, 0))
}

/** The side that posted, which accepts or declines the offer. */
export function posterOf(c: Pick<SupplyContract, 'offeredBy'>): ContractSide {
  return c.offeredBy === 'supplier' ? 'buyer' : 'supplier'
}

/** Who has to do something next. */
export function turnOf(c: SupplyContract): ContractSide | null {
  if (c.status === 'offered') return posterOf(c)
  if (c.status === 'signing') return c.offeredBy
  if (c.status !== 'active') return null
  if (c.deliveries.some((d) => !d.receivedAt || !d.paid)) return 'buyer'
  return 'supplier' // a payment to confirm, or more to deliver
}

/** What the side whose turn it is has to do, in a few words. */
export function nextStep(c: SupplyContract): string | null {
  if (c.status === 'offered') return 'Accept or decline the offer'
  if (c.status === 'signing') return 'Sign to start the contract'
  if (c.status !== 'active') return null
  if (c.deliveries.some((d) => !d.receivedAt)) return 'Confirm a delivery arrived'
  if (c.deliveries.some((d) => !d.paid)) return 'Mark a delivery paid'
  if (c.deliveries.some((d) => !d.paymentConfirmedAt)) return 'Confirm a payment'
  return 'Deliver the rest'
}

// --- Steps ---

function event(
  c: SupplyContract,
  by: ContractSide,
  kind: SupplyEvent['kind'],
  now: string,
  text?: string,
): SupplyEvent {
  return {
    id: `${c.id}-${c.events.length + 1}`,
    at: now,
    by,
    name: by === 'buyer' ? c.buyerName : c.supplierName,
    kind,
    ...(text?.trim() ? { text: text.trim().slice(0, 500) } : {}),
  }
}

function step(
  c: SupplyContract,
  by: ContractSide,
  kind: SupplyEvent['kind'],
  now: string,
  changes: Partial<SupplyContract> = {},
  text?: string,
): SupplyContract {
  return { ...c, ...changes, updatedAt: now, events: [...c.events, event(c, by, kind, now, text)] }
}

export interface NewPost {
  id: string
  side: PostSide
  cropId: string
  quantity: number
  unit: ContractUnit
  grade: ContractGrade
  pricePerUnit: number
  currency: string
  deliverBy: string
  place: string
  note?: string
  now: string
}

/** A buyer's post to buy, or a farmer's or cooperative's to sell. */
export function createPost(session: Session | null, input: NewPost): ContractPost {
  const supplier = input.side === 'sell' ? contractSupplierOf(session) : null
  const owner = input.side === 'buy' ? contractBuyerOf(session) : supplier
  if (!owner) {
    throw new ContractError(
      input.side === 'buy'
        ? 'Only buyers can do this. Add the buyer role to your account first.'
        : 'Only farmers and cooperatives can do this.',
    )
  }
  const { now, note, ...terms } = input
  return {
    ...terms,
    ownerId: owner.id,
    ownerName: owner.name,
    ownerKind: supplier ? supplier.kind : 'buyer',
    region: owner.region,
    ...(note?.trim() ? { note: note.trim() } : {}),
    status: 'open',
    createdAt: now,
  }
}

export interface NewOffer {
  id: string
  quantity: number
  pricePerUnit?: number
  deliverBy?: string
  /** A buyer answering a post to sell says where it goes. */
  deliveryPlace?: string
  note?: string
  now: string
}

/** An answer to a post, for part or all of it. */
export function makeOffer(
  session: Session | null,
  post: ContractPost,
  contracts: SupplyContract[],
  input: NewOffer,
): SupplyContract {
  const buyer = contractBuyerOf(session)
  const supplier = contractSupplierOf(session)
  if (post.side === 'buy' && !supplier) throw new ContractError('Only farmers and cooperatives can do this.')
  if (post.side === 'sell' && !buyer) {
    throw new ContractError('Only buyers can do this. Add the buyer role to your account first.')
  }
  if (isMyPost(post, session)) throw new ContractError('This is your own post.')
  if (post.status !== 'open') throw new ContractError('This post is closed.')
  const me = post.side === 'buy' ? supplier!.id : buyer!.id
  if (contracts.some((c) => c.postId === post.id && isOpen(c) && (c.buyerId === me || c.supplierId === me))) {
    throw new ContractError('You already have an offer or contract for this. Open it from Contracts.')
  }
  const remaining = left(post, contracts)
  if (remaining <= 0) throw new ContractError('All of this is already taken.')
  if (input.quantity > remaining + 1e-9) {
    throw new ContractError(`Only ${describeAmount(remaining, post.unit)} left.`)
  }
  const parties =
    post.side === 'buy'
      ? {
          offeredBy: 'supplier' as const,
          buyerId: post.ownerId,
          buyerName: post.ownerName,
          supplierId: supplier!.id,
          supplierKind: supplier!.kind,
          supplierName: supplier!.name,
          deliveryPlace: post.place,
          deliveryRegion: post.region,
        }
      : {
          offeredBy: 'buyer' as const,
          buyerId: buyer!.id,
          buyerName: buyer!.name,
          supplierId: post.ownerId,
          supplierKind: post.ownerKind as SupplierKind,
          supplierName: post.ownerName,
          deliveryPlace: input.deliveryPlace?.trim() ?? '',
          deliveryRegion: buyer!.region,
        }
  if (!parties.deliveryPlace) throw new ContractError('Where should it be delivered?')
  const contract: SupplyContract = {
    id: input.id,
    postId: post.id,
    ...parties,
    cropId: post.cropId,
    unit: post.unit,
    grade: post.grade,
    currency: post.currency,
    quantity: input.quantity,
    pricePerUnit: input.pricePerUnit || post.pricePerUnit,
    deliverBy: input.deliverBy || post.deliverBy,
    status: 'offered',
    shares: [],
    deliveries: [],
    events: [],
    createdAt: input.now,
    updatedAt: input.now,
  }
  return step(contract, parties.offeredBy, 'offered', input.now, {}, input.note)
}

function signedBy(side: ContractSide, now: string): Partial<SupplyContract> {
  return side === 'buyer' ? { buyerSignedAt: now } : { supplierSignedAt: now }
}

/** Whoever posted accepts (and signs). */
export function acceptOffer(
  c: SupplyContract,
  post: ContractPost | undefined,
  contracts: SupplyContract[],
  now: string,
  text?: string,
): SupplyContract {
  if (c.status !== 'offered') throw new ContractError('Only whoever posted accepts an offer.')
  if (post && c.quantity > left(post, contracts) + 1e-9) {
    throw new ContractError('That’s more than is left on your post. Decline it, or close the post.')
  }
  const by = posterOf(c)
  return step(c, by, 'accepted', now, { status: 'signing', ...signedBy(by, now) }, text)
}

export function declineOffer(c: SupplyContract, now: string, text?: string): SupplyContract {
  if (c.status !== 'offered') throw new ContractError('Only whoever posted declines an offer.')
  return step(c, posterOf(c), 'declined', now, { status: 'declined' }, text)
}

export function withdrawOffer(c: SupplyContract, now: string, text?: string): SupplyContract {
  if (c.status !== 'offered' && c.status !== 'signing') {
    throw new ContractError('An offer can be withdrawn by whoever made it, until it’s signed.')
  }
  return step(c, c.offeredBy, 'withdrawn', now, { status: 'withdrawn', shares: [] }, text)
}

/** Whoever made the offer signs, once it's accepted: the contract starts. */
export function signContract(c: SupplyContract, now: string): SupplyContract {
  if (c.status !== 'signing') throw new ContractError('Whoever made the offer signs, once it’s accepted.')
  return step(c, c.offeredBy, 'signed', now, { status: 'active', ...signedBy(c.offeredBy, now) })
}

export function cancelContract(c: SupplyContract, by: ContractSide, now: string, reason: string): SupplyContract {
  if (c.status !== 'active' || c.deliveries.length > 0) {
    throw new ContractError('A contract can be cancelled only before anything is delivered.')
  }
  if (!reason.trim()) throw new ContractError('Say why, for the other side.')
  return step(c, by, 'cancelled', now, { status: 'cancelled' }, reason)
}

export interface Member {
  farmerId: string
  name: string
}

/** A cooperative's confirmed members (the demo's: everyone in its group). */
export function membersOf(c: Pick<SupplyContract, 'supplierId' | 'supplierKind'>): Member[] {
  if (c.supplierKind !== 'cooperative') return []
  return (farmerGroupById(c.supplierId)?.farmerIds ?? []).map((farmerId) => ({
    farmerId,
    name: farmerById(farmerId)?.name ?? 'A member',
  }))
}

export function setShares(c: SupplyContract, rows: { farmerId: string; quantity: number }[], now: string) {
  if (c.supplierKind !== 'cooperative') {
    throw new ContractError('Only a cooperative shares its contract among members.')
  }
  if (c.status !== 'signing' && c.status !== 'active') {
    throw new ContractError('Shares are set once the offer is accepted.')
  }
  const members = new Map(membersOf(c).map((m) => [m.farmerId, m.name]))
  const shares: ContractShare[] = []
  for (const row of rows.filter((r) => r.quantity > 0)) {
    if (!members.has(row.farmerId)) throw new ContractError('Only confirmed members get a share.')
    if (shares.some((s) => s.farmerId === row.farmerId)) throw new ContractError('Each member once.')
    shares.push({ farmerId: row.farmerId, farmerName: members.get(row.farmerId)!, quantity: round(row.quantity) })
  }
  const total = round(shares.reduce((t, s) => t + s.quantity, 0))
  if (total > c.quantity + 1e-9) {
    throw new ContractError(`The shares add up to more than ${describeAmount(c.quantity, c.unit)}.`)
  }
  return step(c, 'supplier', 'shares', now, { shares })
}

export function recordDelivery(
  c: SupplyContract,
  input: { quantity: number; deliveredOn: string; note?: string },
  now: string,
): SupplyContract {
  if (c.status !== 'active') throw new ContractError('The supplier records deliveries on an active contract.')
  const remaining = round(c.quantity - delivered(c))
  if (input.quantity > remaining + 1e-9) {
    throw new ContractError(`Only ${describeAmount(remaining, c.unit)} left to deliver.`)
  }
  const delivery: ContractDelivery = {
    id: `${c.id}-D${c.deliveries.length + 1}`,
    quantity: input.quantity,
    deliveredOn: input.deliveredOn,
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
  }
  return step(c, 'supplier', 'delivered', now, { deliveries: [...c.deliveries, delivery] }, input.note)
}

function completeIfDone(c: SupplyContract, now: string): SupplyContract {
  const done =
    c.deliveries.length > 0 && received(c) >= c.quantity - 1e-9 && c.deliveries.every((d) => d.paymentConfirmedAt)
  return done ? step(c, 'supplier', 'completed', now, { status: 'completed' }) : c
}

function changeDelivery(c: SupplyContract, id: string, change: Partial<ContractDelivery>): ContractDelivery[] {
  return c.deliveries.map((d) => (d.id === id ? { ...d, ...change } : d))
}

function deliveryOf(c: SupplyContract, id: string): ContractDelivery {
  const d = c.deliveries.find((x) => x.id === id)
  if (!d) throw new ContractError('Which delivery?')
  return d
}

export function receiveDelivery(c: SupplyContract, id: string, now: string): SupplyContract {
  if (c.status !== 'active' || deliveryOf(c, id).receivedAt) {
    throw new ContractError('The buyer confirms receiving a delivery, once.')
  }
  return completeIfDone(
    step(c, 'buyer', 'received', now, { deliveries: changeDelivery(c, id, { receivedAt: now }) }),
    now,
  )
}

export function markDeliveryPaid(c: SupplyContract, id: string, method: ContractPayment, now: string): SupplyContract {
  if (c.status !== 'active' || deliveryOf(c, id).paid) throw new ContractError('The buyer marks a delivery paid, once.')
  const paid = { method, on: now.slice(0, 10) }
  return step(c, 'buyer', 'paid', now, { deliveries: changeDelivery(c, id, { paid }) })
}

export function confirmPayment(c: SupplyContract, id: string, now: string): SupplyContract {
  const d = deliveryOf(c, id)
  if (c.status !== 'active' || !d.paid || d.paymentConfirmedAt) {
    throw new ContractError('The supplier confirms a payment once the buyer has marked it paid.')
  }
  return completeIfDone(
    step(c, 'supplier', 'payment-confirmed', now, { deliveries: changeDelivery(c, id, { paymentConfirmedAt: now }) }),
    now,
  )
}

export function sendContractMessage(c: SupplyContract, by: ContractSide, text: string, now: string): SupplyContract {
  if (!text.trim()) throw new ContractError('Write a message.')
  return step(c, by, 'message', now, {}, text)
}

/** No more offers; offers not yet accepted end with it. */
export function closePost(post: ContractPost, contracts: SupplyContract[], now: string) {
  const by: ContractSide = post.side === 'buy' ? 'buyer' : 'supplier'
  return {
    post: { ...post, status: 'closed' as const },
    contracts: contracts.map((c) =>
      c.postId === post.id && c.status === 'offered'
        ? step(c, by, 'declined', now, { status: 'declined' }, `${post.ownerName} closed this post.`)
        : c,
    ),
  }
}

/** A phone number for the other side, once there's an agreement to talk about. */
export function phoneOf(c: SupplyContract, side: ContractSide): string | null {
  if (side === 'buyer') return buyerById(c.buyerId)?.contactPhone ?? null
  if (c.supplierKind === 'farmer') return farmerById(c.supplierId)?.phone ?? null
  const lead = farmerGroupById(c.supplierId)?.leadFarmerId
  return lead ? (farmerById(lead)?.phone ?? null) : null
}
