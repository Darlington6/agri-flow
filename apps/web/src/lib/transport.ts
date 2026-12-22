import type { Session } from '@/context/SessionContext'
import { buyerById } from '@/data/buyers'
import { farmerGroupById } from '@/data/cooperatives'
import { deliveryPartnerById } from '@/data/delivery'
import { farmerById } from '@/data/farmers'
import type {
  DemoRegion,
  MarketOrder,
  MarketplaceListing,
  SupplyContract,
  TransportJob,
  TransportStatus,
} from '@/types'
import { contractBuyerOf, contractSupplierOf, describeAmount, describeCrop } from './contracts'
import { addDays, formatDate } from './date'
import { buyerOf } from './orders'
import { districtsOf, sellerOf } from './marketplaceDemo'
import { describeQuantity } from './marketplace'

// The job board: transport asked for on a contract or an order, booked by a
// delivery partner, and each step as a pure function (the demo's data context
// stores the jobs). The rules and messages match apps/api apps/logistics.

export class TransportError extends Error {}

/** A driver can give a booked job back up to this many days before pickup. */
export const RELEASE_NOTICE_DAYS = 7
/** ...or within this long of booking it, whenever the pickup is (a mistaken tap). */
export const RELEASE_GRACE_MS = 30 * 60 * 1000

export const ACTIVE: TransportStatus[] = ['open', 'booked', 'picked-up', 'delivered']

export const STATUS_LABEL: Record<TransportStatus, string> = {
  open: 'Waiting for a driver',
  booked: 'Booked',
  'picked-up': 'On the way',
  delivered: 'Delivered',
  confirmed: 'Arrived',
  cancelled: 'Cancelled',
}

export const STATUS_TONE: Record<TransportStatus, 'good' | 'warn' | 'info' | 'risk' | 'neutral'> = {
  open: 'warn',
  booked: 'info',
  'picked-up': 'info',
  delivered: 'good',
  confirmed: 'neutral',
  cancelled: 'neutral',
}

export function isActive(job: Pick<TransportJob, 'status'>): boolean {
  return ACTIVE.includes(job.status)
}

/** The signed-in demo role's own id: its business, farm, cooperative or delivery company. */
function myIds(session: Session | null): string[] {
  return [
    session?.buyerId,
    session?.farmerId,
    session?.cooperativeId,
    session?.deliveryPartnerId,
    buyerOf(session)?.id,
  ].filter((x): x is string => !!x)
}

export type JobRole = 'requester' | 'receiver' | 'driver'

/** How the signed-in role is part of a job; a requester can also be its receiver. */
export function rolesOf(job: TransportJob, session: Session | null): JobRole[] {
  const ids = myIds(session)
  const roles: JobRole[] = []
  if (ids.includes(job.requesterId)) roles.push('requester')
  if (ids.includes(job.receiverId)) roles.push('receiver')
  if (job.partnerId && ids.includes(job.partnerId)) roles.push('driver')
  return roles
}

export function partnerOf(session: Session | null) {
  return session?.role === 'Delivery Partner' && session.deliveryPartnerId
    ? deliveryPartnerById(session.deliveryPartnerId)
    : undefined
}

const serviceRegions = (partnerId: string): string[] =>
  deliveryPartnerById(partnerId)?.serviceAreas.flatMap((a) => a.areas ?? []) ?? []

/** Open jobs a delivery partner can book: from today on, picked up in a region they serve. */
export function board(session: Session | null, jobs: TransportJob[], today: string): TransportJob[] {
  const partner = partnerOf(session)
  if (!partner) return []
  const regions = serviceRegions(partner.id)
  return jobs
    .filter((j) => j.status === 'open' && j.pickupOn >= today && (!regions.length || regions.includes(j.fromRegion)))
    .sort((a, b) => a.pickupOn.localeCompare(b.pickupOn))
}

/** The last day a booked job can be given back (outside the half hour after booking). */
export function releaseDeadline(job: Pick<TransportJob, 'pickupOn'>): string {
  return addDays(job.pickupOn, -RELEASE_NOTICE_DAYS)
}

export function canRelease(job: TransportJob, now: string): boolean {
  if (job.status !== 'booked') return false
  if (job.bookedAt && Date.parse(now) - Date.parse(job.bookedAt) <= RELEASE_GRACE_MS) return true
  return now.slice(0, 10) <= releaseDeadline(job)
}

/** A phone number for a party on a job: a buyer, a farmer, a cooperative (its lead farmer) or a driver. */
export function phoneFor(id: string | undefined): string | null {
  if (!id) return null
  const buyer = buyerById(id)
  if (buyer) return buyer.contactPhone
  const partner = deliveryPartnerById(id)
  if (partner) return partner.contactPhone
  const group = farmerGroupById(id)
  const farmer = farmerById(group ? group.leadFarmerId : id)
  return farmer?.phone ?? null
}

// --- Asking for transport ---

export interface Route {
  fromRegion: DemoRegion | ''
  fromPlace: string
  toRegion: DemoRegion | ''
  toPlace: string
}

export interface NewJob extends Partial<Route> {
  id: string
  pickupOn: string
  fee: number
  note?: string
  now: string
}

function checkNew(input: NewJob, route: Route, existing: TransportJob[], key: 'contractId' | 'orderId', id: string) {
  if (existing.some((j) => j[key] === id && isActive(j))) {
    throw new TransportError(
      `This ${key === 'contractId' ? 'contract' : 'order'} already has transport on the way. Open it from its page.`,
    )
  }
  if (input.pickupOn < input.now.slice(0, 10)) throw new TransportError('Choose a pickup day from today on.')
  if (!(input.fee > 0)) throw new TransportError('Offer a fee for the driver.')
  const merged: Route = {
    fromRegion: input.fromRegion || route.fromRegion,
    fromPlace: input.fromPlace?.trim() || route.fromPlace,
    toRegion: input.toRegion || route.toRegion,
    toPlace: input.toPlace?.trim() || route.toPlace,
  }
  if (!merged.fromRegion || !merged.fromPlace) throw new TransportError('Where should it be picked up?')
  return merged
}

/** Where a contract's produce is picked up: the farm or the cooperative. */
export function contractRoute(c: SupplyContract): Route {
  const group = c.supplierKind === 'cooperative' ? farmerGroupById(c.supplierId) : undefined
  const farmer = c.supplierKind === 'farmer' ? farmerById(c.supplierId) : undefined
  const fromRegion = group?.region ?? farmer?.region ?? ''
  const district = group ? districtsOf(group.region).find((d) => group.name.startsWith(d)) : undefined
  const fromPlace = group ? (district ?? group.name) : farmer ? farmer.community : ''
  return { fromRegion, fromPlace, toRegion: c.deliveryRegion, toPlace: c.deliveryPlace }
}

/** Transport for an active contract, asked for by its buyer or supplier. */
export function requestForContract(
  session: Session | null,
  c: SupplyContract,
  existing: TransportJob[],
  input: NewJob,
): TransportJob {
  const supplier = contractSupplierOf(session)
  const buyer = contractBuyerOf(session)
  const asSupplier = supplier?.id === c.supplierId
  if (!asSupplier && buyer?.id !== c.buyerId)
    throw new TransportError('Only the buyer and the supplier ask for transport.')
  if (c.status !== 'active') throw new TransportError('Transport is for active contracts.')
  const route = checkNew(input, contractRoute(c), existing, 'contractId', c.id)
  return newJob(input, route, {
    contractId: c.id,
    requesterId: asSupplier ? c.supplierId : c.buyerId,
    requesterName: asSupplier ? c.supplierName : c.buyerName,
    receiverId: c.buyerId,
    receiverName: c.buyerName,
    load: `${describeCrop(c)}, ${describeAmount(c.quantity, c.unit)}`,
    currency: c.currency,
  })
}

/** Where an order is picked up: the listing's place. Where it goes is agreed with the buyer. */
export function orderRoute(order: MarketOrder, listing: MarketplaceListing | undefined): Route {
  return {
    fromRegion: listing?.region ?? '',
    fromPlace: listing ? [listing.district, listing.region].filter(Boolean).join(', ') : '',
    toRegion: order.buyerRole === 'Buyer' ? 'City of Kigali' : '',
    toPlace: '',
  }
}

/** Transport for an accepted order to be delivered, asked for by its seller or buyer. */
export function requestForOrder(
  session: Session | null,
  order: MarketOrder,
  listing: MarketplaceListing | undefined,
  existing: TransportJob[],
  input: NewJob,
): TransportJob {
  const seller = sellerOf(session)
  const asSeller = seller?.id === order.sellerId
  if (!asSeller && buyerOf(session)?.id !== order.buyerId) {
    throw new TransportError('Only the buyer and the seller ask for transport.')
  }
  if (order.status !== 'Accepted' || order.handover !== 'deliver') {
    throw new TransportError('Transport is for accepted orders to be delivered.')
  }
  if (order.handedOver) throw new TransportError('This order is already handed over.')
  const merged = checkNew(input, orderRoute(order, listing), existing, 'orderId', order.id)
  return newJob(input, merged, {
    orderId: order.id,
    requesterId: asSeller ? order.sellerId : order.buyerId,
    requesterName: asSeller ? order.sellerName : order.buyerName,
    receiverId: order.buyerId,
    receiverName: order.buyerName,
    load: `${order.listingTitle}, ${describeQuantity(order.quantity, order.unit)}`,
    currency: order.currency,
  })
}

function newJob(
  input: NewJob,
  route: Route,
  parties: Pick<
    TransportJob,
    'contractId' | 'orderId' | 'requesterId' | 'requesterName' | 'receiverId' | 'receiverName' | 'load' | 'currency'
  >,
): TransportJob {
  return {
    id: input.id,
    ...parties,
    ...route,
    pickupOn: input.pickupOn,
    fee: input.fee,
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
    status: 'open',
    createdAt: input.now,
  }
}

// --- Steps ---

/** A delivery partner books an open job: first come, first served. */
export function bookJob(job: TransportJob, session: Session | null, now: string): TransportJob {
  const partner = partnerOf(session)
  if (!partner) throw new TransportError('Only delivery partners book jobs.')
  if (job.status !== 'open') throw new TransportError('Someone else has just booked this job.')
  return { ...job, status: 'booked', partnerId: partner.id, partnerName: partner.name, bookedAt: now }
}

/** The driver gives a booked job back: within half an hour of booking, or a week before pickup. */
export function releaseJob(job: TransportJob, now: string): TransportJob {
  if (job.status !== 'booked') throw new TransportError('A booked job can be given back before it’s picked up.')
  if (!canRelease(job, now)) {
    throw new TransportError(
      `It’s too close to the pickup to give it back (the last day was ${formatDate(releaseDeadline(job))}). Call ${job.requesterName} to sort it out.`,
    )
  }
  const { partnerId: _p, partnerName: _n, bookedAt: _b, ...rest } = job
  return { ...rest, status: 'open' }
}

export function markPickedUp(job: TransportJob, now: string): TransportJob {
  if (job.status !== 'booked') throw new TransportError('Only its driver marks a booked job picked up.')
  return { ...job, status: 'picked-up', pickedUpAt: now }
}

export function markDelivered(job: TransportJob, now: string): TransportJob {
  if (job.status !== 'picked-up') throw new TransportError('Only its driver marks it delivered, once picked up.')
  return { ...job, status: 'delivered', deliveredAt: now }
}

/** The receiver confirms it arrived (even before the driver marks it delivered). */
export function confirmArrived(job: TransportJob, now: string): TransportJob {
  if (job.status !== 'picked-up' && job.status !== 'delivered') {
    throw new TransportError('The receiver confirms it arrived.')
  }
  return { ...job, status: 'confirmed', deliveredAt: job.deliveredAt ?? now, confirmedAt: now }
}

/** Whoever asked for it cancels it, until pickup; a booked driver is told why. */
export function cancelJob(job: TransportJob, reason: string): TransportJob {
  if (job.status !== 'open' && job.status !== 'booked') {
    throw new TransportError('It can’t be cancelled once it’s picked up.')
  }
  if (job.status === 'booked' && !reason.trim()) throw new TransportError('Say why, for the driver.')
  return { ...job, status: 'cancelled', cancelReason: reason.trim().slice(0, 300) }
}
