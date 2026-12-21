import { describe, expect, it } from 'vitest'
import { marketplaceListings } from '@/data/marketplace'
import {
  acceptOrder,
  acceptProblem,
  buyerOf,
  cancelOrder,
  counterOrder,
  describeTerms,
  describeTotal,
  listingAfter,
  markHandedOver,
  markPaid,
  placeOrder,
  sideOf,
  turnOf,
} from './orders'

const tomatoes = marketplaceListings.find((l) => l.id === 'ML-010')! // 20 crates at 18,000, negotiable
const tarpaulins = marketplaceListings.find((l) => l.id === 'ML-012')! // for hire, per day
const BUYER = { role: 'Buyer', name: 'Didier', buyerId: 'B001' } as const
const COOP = { role: 'Cooperative', name: 'Akua', cooperativeId: 'G001' } as const
const T = '2026-08-21T09:00:00Z'

const order = (quantity = 8) =>
  placeOrder({
    id: 'MO-1',
    listing: tomatoes,
    buyer: buyerOf(BUYER)!,
    quantity,
    pricePerUnit: 16_000,
    handover: 'deliver',
    note: 'Monday morning?',
    now: T,
  })

describe('marketplace orders', () => {
  it('places an order as the buyer’s business, for the seller to answer', () => {
    const o = order()
    expect(o).toMatchObject({ status: 'Placed', buyerName: 'Kigali Fresh Foods Ltd.', sellerId: 'G001' })
    expect(o.events).toEqual([expect.objectContaining({ kind: 'placed', by: 'buyer', text: 'Monday morning?' })])
    expect(describeTerms(o, o)).toBe('8 crates at RWF 16,000 / crate')
    expect(describeTotal(o)).toBe('RWF 128,000')
    expect(turnOf(o)).toBe('seller')
    expect(sideOf(o, BUYER)).toBe('buyer')
    expect(sideOf(o, COOP)).toBe('seller')
    expect(sideOf(o, { role: 'Platform Admin', name: 'Desmond' })).toBeNull()
  })

  it('sets the quantity aside when accepted, and gives it back if cancelled', () => {
    const placed = order()
    const accepted = acceptOrder(placed, T)
    const reserved = listingAfter(tomatoes, placed, accepted)
    expect(reserved.quantity).toBe(12)

    const cancelled = cancelOrder(accepted, 'seller', T, 'The truck broke down.')
    expect(listingAfter(reserved, accepted, cancelled).quantity).toBe(20)
    expect(cancelled.events.at(-1)).toMatchObject({ kind: 'cancelled', by: 'seller', text: 'The truck broke down.' })
  })

  it('marks a listing sold when everything is ordered, and won’t accept more than is left', () => {
    const all = order(20)
    expect(listingAfter(tomatoes, all, acceptOrder(all, T))).toMatchObject({ quantity: 0, status: 'Sold' })
    expect(acceptProblem(order(25), tomatoes)).toMatch(/Only 20 crates left/)
    expect(acceptProblem(order(5), tomatoes)).toBeNull()
  })

  it('takes the seller’s counter-offer when the buyer accepts it', () => {
    const countered = counterOrder(order(), { quantity: 6, pricePerUnit: 17_000 }, T, 'Six is what I can grade A.')
    expect(turnOf(countered)).toBe('buyer')
    const accepted = acceptOrder(countered, T)
    expect(accepted).toMatchObject({ status: 'Accepted', quantity: 6, pricePerUnit: 17_000, counter: undefined })
    expect(accepted.events.at(-1)).toMatchObject({ kind: 'accepted', by: 'buyer' })
  })

  it('completes once handed over and paid, in either order', () => {
    const accepted = acceptOrder(order(), T)
    const paid = markPaid(accepted, 'mobile-money', T)
    expect(paid.status).toBe('Accepted')
    const done = markHandedOver(paid, T)
    expect(done).toMatchObject({ status: 'Completed', handedOver: true, paid: { method: 'mobile-money' } })
    expect(done.events.map((e) => e.kind)).toEqual(['placed', 'accepted', 'paid', 'handed-over', 'completed'])
    expect(turnOf(done)).toBeNull()
  })

  it('prices hired equipment by the day and leaves its stock alone', () => {
    const hire = placeOrder({
      id: 'MO-2',
      listing: tarpaulins,
      buyer: buyerOf(BUYER)!,
      quantity: 2,
      pricePerUnit: tarpaulins.pricePerUnit,
      days: 3,
      handover: 'collect',
      now: T,
    })
    expect(describeTerms(hire, hire)).toBe('2 pieces at RWF 2,000 / day for 3 days')
    expect(describeTotal(hire)).toBe('RWF 12,000')
    expect(listingAfter(tarpaulins, hire, acceptOrder(hire, T))).toBe(tarpaulins)
  })
})
