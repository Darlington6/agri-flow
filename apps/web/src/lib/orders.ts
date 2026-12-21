import type { Session } from '@/context/SessionContext'
import { buyerById } from '@/data/buyers'
import type {
  DemoRole,
  MarketOrder,
  MarketplaceListing,
  OrderEvent,
  OrderHandover,
  OrderSide,
  OrderStatus,
  OrderTerms,
  OrderPayment,
} from '@/types'
import { formatMoneyFull } from './format'
import { describeQuantity, UNITS } from './marketplace'
import { sellerOf } from './marketplaceDemo'
import { isAdminRole } from './permissions'

// Orders on the marketplace: who's buying, what's agreed, whose turn it is,
// and each step as a pure function (the demo's data context stores them).

export interface Party {
  id: string
  name: string
  role: DemoRole
}

/** Who a demo role buys as: its business, farm or cooperative, else itself. */
export function buyerOf(session: Session | null): Party | null {
  if (!session) return null
  if (session.role === 'Buyer' && session.buyerId) {
    return { id: session.buyerId, name: buyerById(session.buyerId)?.name ?? session.name, role: session.role }
  }
  const seller = sellerOf(session)
  if (seller && seller.kind !== 'staff') return { id: seller.id, name: seller.name, role: session.role }
  return { id: `${session.role}:${session.name}`, name: session.name, role: session.role }
}

/** The signed-in role's side of an order, or null (staff only look). */
export function sideOf(order: MarketOrder, session: Session | null): OrderSide | null {
  const seller = sellerOf(session)
  if (seller && seller.kind !== 'staff' && seller.id === order.sellerId) return 'seller'
  if (buyerOf(session)?.id === order.buyerId) return 'buyer'
  return null
}

export function canSeeAllOrders(role: DemoRole | undefined): boolean {
  return isAdminRole(role)
}

export const PAYMENT_METHODS: { value: OrderPayment; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'mobile-money', label: 'Mobile money' },
]

export const HANDOVERS: { value: OrderHandover; label: string; hint: string }[] = [
  { value: 'collect', label: 'I’ll collect it', hint: 'From the seller’s farm or store.' },
  { value: 'deliver', label: 'Deliver it to me', hint: 'The seller arranges transport; agree the cost together.' },
]

export const ORDER_STATUS_TONE: Record<OrderStatus, 'good' | 'warn' | 'info' | 'risk' | 'neutral'> = {
  Placed: 'info',
  Countered: 'warn',
  Accepted: 'good',
  Completed: 'neutral',
  Declined: 'risk',
  Cancelled: 'neutral',
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  Placed: 'New',
  Countered: 'Counter-offer',
  Accepted: 'Accepted',
  Completed: 'Completed',
  Declined: 'Declined',
  Cancelled: 'Cancelled',
}

export function isOpen(order: Pick<MarketOrder, 'status'>): boolean {
  return order.status === 'Placed' || order.status === 'Countered' || order.status === 'Accepted'
}

/** Who has to do something next: the seller answers, the buyer answers a counter. */
export function turnOf(order: Pick<MarketOrder, 'status'>): OrderSide | null {
  if (order.status === 'Placed' || order.status === 'Accepted') return 'seller'
  if (order.status === 'Countered') return 'buyer'
  return null
}

type Priced = Pick<MarketOrder, 'quantity' | 'pricePerUnit' | 'days'>

export function orderTotal({ quantity, pricePerUnit, days }: Priced): number {
  return Math.round(quantity * pricePerUnit * (days ?? 1))
}

/** "8 crates at RWF 16,000 / crate", "2 pieces at RWF 2,000 / day for 3 days". */
export function describeTerms(order: Pick<MarketOrder, 'unit' | 'currency' | 'forHire' | 'days'>, terms: OrderTerms) {
  const unit = order.forHire ? 'piece' : order.unit
  const per = UNITS.find((u) => u.value === order.unit)!.one
  const days = order.forHire && order.days ? ` for ${order.days === 1 ? '1 day' : `${order.days} days`}` : ''
  return `${describeQuantity(terms.quantity, unit)} at ${formatMoneyFull(terms.pricePerUnit, order.currency)} / ${per}${days}`
}

export function describeTotal(order: Priced & Pick<MarketOrder, 'currency'>): string {
  return formatMoneyFull(orderTotal(order), order.currency)
}

function event(order: MarketOrder, by: OrderSide, kind: OrderEvent['kind'], now: string, text?: string): OrderEvent {
  return {
    id: `${order.id}-${order.events.length + 1}`,
    at: now,
    by,
    name: by === 'seller' ? order.sellerName : order.buyerName,
    kind,
    ...(text ? { text } : {}),
  }
}

function step(
  order: MarketOrder,
  by: OrderSide,
  kind: OrderEvent['kind'],
  now: string,
  changes: Partial<MarketOrder>,
  text?: string,
): MarketOrder {
  return { ...order, ...changes, updatedAt: now, events: [...order.events, event(order, by, kind, now, text)] }
}

export interface NewOrder {
  id: string
  listing: MarketplaceListing
  buyer: Party
  quantity: number
  pricePerUnit: number
  days?: number
  handover: OrderHandover
  handoverOn?: string
  note?: string
  now: string
}

export function placeOrder(input: NewOrder): MarketOrder {
  const { listing, buyer, now } = input
  const order: MarketOrder = {
    id: input.id,
    listingId: listing.id,
    listingTitle: listing.title,
    unit: listing.unit,
    currency: listing.currency,
    forHire: !!listing.forHire,
    sellerId: listing.sellerId,
    sellerName: listing.sellerName,
    buyerId: buyer.id,
    buyerName: buyer.name,
    buyerRole: buyer.role,
    quantity: input.quantity,
    pricePerUnit: input.pricePerUnit,
    ...(listing.forHire ? { days: input.days ?? 1 } : {}),
    handover: input.handover,
    ...(input.handoverOn ? { handoverOn: input.handoverOn } : {}),
    handedOver: false,
    status: 'Placed',
    createdAt: now,
    updatedAt: now,
    events: [],
  }
  return step(order, 'buyer', 'placed', now, {}, input.note?.trim() || undefined)
}

/** The seller takes the order as asked, or the buyer takes the seller's counter. */
export function acceptOrder(order: MarketOrder, now: string): MarketOrder {
  if (order.status === 'Countered' && order.counter) {
    const { quantity, pricePerUnit } = order.counter
    return step(order, 'buyer', 'accepted', now, { status: 'Accepted', quantity, pricePerUnit, counter: undefined })
  }
  return step(order, 'seller', 'accepted', now, { status: 'Accepted' })
}

export function counterOrder(order: MarketOrder, terms: OrderTerms, now: string, note?: string): MarketOrder {
  return step(order, 'seller', 'countered', now, { status: 'Countered', counter: terms }, note?.trim() || undefined)
}

export function declineOrder(order: MarketOrder, now: string, reason?: string): MarketOrder {
  return step(order, 'seller', 'declined', now, { status: 'Declined', counter: undefined }, reason?.trim() || undefined)
}

export function cancelOrder(order: MarketOrder, by: OrderSide, now: string, reason?: string): MarketOrder {
  return step(order, by, 'cancelled', now, { status: 'Cancelled', counter: undefined }, reason?.trim() || undefined)
}

// Handed over and paid, in either order; both done completes the order.
function completeIfDone(order: MarketOrder, now: string): MarketOrder {
  return order.handedOver && order.paid ? step(order, 'seller', 'completed', now, { status: 'Completed' }) : order
}

export function markHandedOver(order: MarketOrder, now: string): MarketOrder {
  return completeIfDone(step(order, 'seller', 'handed-over', now, { handedOver: true }), now)
}

export function markPaid(order: MarketOrder, method: OrderPayment, now: string): MarketOrder {
  return completeIfDone(step(order, 'seller', 'paid', now, { paid: { method, on: now.slice(0, 10) } }), now)
}

export function sendOrderMessage(order: MarketOrder, by: OrderSide, text: string, now: string): MarketOrder {
  return step(order, by, 'message', now, {}, text.trim())
}

/** How the listing's quantity changes when an order is accepted (−) or an accepted one is cancelled (+). */
export function listingAfter(listing: MarketplaceListing, before: MarketOrder, after: MarketOrder): MarketplaceListing {
  if (listing.forHire || listing.id !== after.listingId) return listing
  const reserved = before.status !== 'Accepted' && after.status === 'Accepted'
  const released = before.status === 'Accepted' && after.status === 'Cancelled'
  if (!reserved && !released) return listing
  const quantity = Math.max(0, Math.round((listing.quantity + (reserved ? -1 : 1) * after.quantity) * 1000) / 1000)
  const status = quantity === 0 ? 'Sold' : listing.status === 'Sold' ? 'Available' : listing.status
  return { ...listing, quantity, status }
}

/** Why the seller can't accept (more than is left), or null. */
export function acceptProblem(order: MarketOrder, listing: MarketplaceListing | undefined): string | null {
  if (!listing || listing.forHire) return null
  const quantity = order.status === 'Countered' && order.counter ? order.counter.quantity : order.quantity
  if (quantity > listing.quantity + 1e-9) {
    return `Only ${describeQuantity(listing.quantity, listing.unit)} left, so this can’t be accepted as it is. Counter with less, or decline.`
  }
  return null
}

export const EVENT_TEXT: Record<Exclude<OrderEvent['kind'], 'message'>, string> = {
  placed: 'placed the order',
  countered: 'made a counter-offer',
  accepted: 'accepted',
  declined: 'declined',
  cancelled: 'cancelled the order',
  'handed-over': 'marked it handed over',
  paid: 'marked the payment received',
  completed: 'completed the order',
}
