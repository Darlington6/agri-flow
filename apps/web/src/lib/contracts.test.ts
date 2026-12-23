import { describe, expect, it } from 'vitest'
import type { Session } from '@/context/SessionContext'
import { contractPosts, supplyContracts } from '@/data/supplyContracts'
import {
  acceptOffer,
  cancelContract,
  closePost,
  confirmPayment,
  ContractError,
  createPost,
  left,
  makeOffer,
  markDeliveryPaid,
  receiveDelivery,
  recordDelivery,
  setShares,
  sideOf,
  signContract,
  taken,
  turnOf,
  withdrawOffer,
} from './contracts'

const BUYER: Session = { role: 'Buyer', name: 'Didier', buyerId: 'B001' }
const FARMER: Session = { role: 'Farmer', name: 'Aline', farmerId: 'F001' }
const COOP: Session = { role: 'Cooperative', name: 'Akua', cooperativeId: 'G001' }
const T = '2026-08-21T09:00:00Z'

const terms = {
  cropId: 'maize',
  quantity: 5,
  unit: 'tonne' as const,
  grade: 'B' as const,
  pricePerUnit: 400_000,
  currency: 'RWF',
  deliverBy: '2026-11-30',
  place: 'Kayonza',
  now: T,
}

describe('contract posts', () => {
  it('lets buyers post to buy and farmers or cooperatives post to sell, not the other way', () => {
    const sell = createPost(FARMER, { ...terms, id: 'CP-1', side: 'sell' })
    expect(sell).toMatchObject({ ownerId: 'F001', ownerKind: 'farmer', region: 'Eastern Province', status: 'open' })
    expect(createPost(COOP, { ...terms, id: 'CP-2', side: 'sell' }).ownerKind).toBe('cooperative')
    expect(createPost(BUYER, { ...terms, id: 'CP-3', side: 'buy' }).ownerKind).toBe('buyer')
    expect(() => createPost(BUYER, { ...terms, id: 'CP-4', side: 'sell' })).toThrow(ContractError)
    expect(() => createPost(FARMER, { ...terms, id: 'CP-5', side: 'buy' })).toThrow('Only buyers')
  })
})

describe('a harvest posted to sell', () => {
  const harvest = createPost(FARMER, { ...terms, id: 'CP-9', side: 'sell' })

  it('is answered by a buyer, accepted by the farmer, then signed by the buyer', () => {
    expect(() => makeOffer(FARMER, harvest, [], { id: 'X', quantity: 1, now: T })).toThrow('Only buyers')
    expect(() => makeOffer(BUYER, harvest, [], { id: 'X', quantity: 2, now: T })).toThrow('Where should it be')
    expect(() => makeOffer(BUYER, harvest, [], { id: 'X', quantity: 6, deliveryPlace: 'Kigali', now: T })).toThrow(
      'Only 5 tonnes left.',
    )

    const offer = makeOffer(BUYER, harvest, [], { id: 'AG-1', quantity: 2, deliveryPlace: 'Kigali', now: T })
    expect(offer).toMatchObject({ offeredBy: 'buyer', buyerId: 'B001', supplierId: 'F001', status: 'offered' })
    expect(turnOf(offer)).toBe('supplier')
    expect(sideOf(offer, BUYER)).toBe('buyer')
    expect(sideOf(offer, FARMER)).toBe('supplier')
    // One open offer per person per post.
    expect(() =>
      makeOffer(BUYER, harvest, [offer], { id: 'AG-2', quantity: 1, deliveryPlace: 'Kigali', now: T }),
    ).toThrow('already have an offer')

    const accepted = acceptOffer(offer, harvest, [offer], T)
    expect(accepted).toMatchObject({ status: 'signing', supplierSignedAt: T })
    expect(accepted.buyerSignedAt).toBeUndefined()
    expect(turnOf(accepted)).toBe('buyer')
    expect(taken(harvest, [accepted])).toBe(2)
    expect(left(harvest, [accepted])).toBe(3)

    const signed = signContract(accepted, T)
    expect(signed).toMatchObject({ status: 'active', buyerSignedAt: T })
    expect(turnOf(signed)).toBe('supplier') // to deliver
    expect(signed.events.map((e) => e.kind)).toEqual(['offered', 'accepted', 'signed'])
  })

  it('lets whoever made the offer withdraw it until it’s signed', () => {
    const offer = makeOffer(BUYER, harvest, [], { id: 'AG-3', quantity: 1, deliveryPlace: 'Kigali', now: T })
    const withdrawn = withdrawOffer(acceptOffer(offer, harvest, [offer], T), T)
    expect(withdrawn.status).toBe('withdrawn')
    expect(withdrawn.events.at(-1)).toMatchObject({ by: 'buyer', kind: 'withdrawn' })
  })

  it('declines offers still waiting when the post is closed', () => {
    const offer = makeOffer(BUYER, harvest, [], { id: 'AG-4', quantity: 1, deliveryPlace: 'Kigali', now: T })
    const { post, contracts } = closePost(harvest, [offer], T)
    expect(post.status).toBe('closed')
    expect(contracts[0].status).toBe('declined')
    expect(() => makeOffer(BUYER, post, [], { id: 'AG-5', quantity: 1, deliveryPlace: 'Kigali', now: T })).toThrow(
      'This post is closed.',
    )
  })
})

describe('a contract’s deliveries and payments', () => {
  const potatoes = contractPosts.find((p) => p.id === 'CP-104')!
  const coop = makeOffer(COOP, { ...potatoes, id: 'CP-X' }, [], { id: 'AG-9', quantity: 4, now: T })
  const active = signContract(acceptOffer(coop, undefined, [], T), T)

  it('completes once everything is received and every payment confirmed', () => {
    expect(() => recordDelivery(active, { quantity: 5, deliveredOn: '2026-09-01' }, T)).toThrow('Only 4 tonnes left')
    let c = recordDelivery(active, { quantity: 3, deliveredOn: '2026-09-01' }, T)
    c = recordDelivery(c, { quantity: 1, deliveredOn: '2026-09-08' }, T)
    expect(turnOf(c)).toBe('buyer')
    const [first, second] = c.deliveries.map((d) => d.id)
    expect(() => confirmPayment(c, first, T)).toThrow('once the buyer has marked it paid')
    for (const id of [first, second]) {
      c = markDeliveryPaid(receiveDelivery(c, id, T), id, 'mobile-money', T)
    }
    expect(turnOf(c)).toBe('supplier')
    c = confirmPayment(confirmPayment(c, first, T), second, T)
    expect(c.status).toBe('completed')
    expect(turnOf(c)).toBeNull()
  })

  it('cancels only before anything is delivered, and only with a reason', () => {
    expect(() => cancelContract(active, 'buyer', T, ' ')).toThrow('Say why')
    expect(cancelContract(active, 'buyer', T, 'Plans changed.').status).toBe('cancelled')
    const started = recordDelivery(active, { quantity: 1, deliveredOn: '2026-09-01' }, T)
    expect(() => cancelContract(started, 'buyer', T, 'Too late')).toThrow('before anything is delivered')
  })

  it('shares a cooperative’s contract among its members, no more than agreed', () => {
    expect(() => setShares(active, [{ farmerId: 'F003', quantity: 1 }], T)).toThrow('Only confirmed members')
    expect(() => setShares(active, [{ farmerId: 'F001', quantity: 5 }], T)).toThrow('add up to more than')
    const shared = setShares(
      active,
      [
        { farmerId: 'F001', quantity: 2.5 },
        { farmerId: 'F002', quantity: 0 },
      ],
      T,
    )
    expect(shared.shares).toEqual([{ farmerId: 'F001', farmerName: 'Aline Uwase', quantity: 2.5 }])
    // The member sees it as theirs, without acting on it.
    expect(sideOf(shared, FARMER)).toBe('member')
  })
})

describe('the demo’s sample contracts', () => {
  it('give each demo role something to do', () => {
    const waiting = (s: Session) =>
      supplyContracts
        .filter((c) => {
          const side = sideOf(c, s)
          return (side === 'buyer' || side === 'supplier') && turnOf(c) === side
        })
        .map((c) => c.id)
    expect(waiting(BUYER)).toEqual(expect.arrayContaining(['AG-204', 'AG-221']))
    expect(waiting(COOP)).toEqual(expect.arrayContaining(['AG-222', 'AG-205', 'AG-188']))
  })

  it('never agree more than a post asks for', () => {
    for (const post of contractPosts) expect(taken(post, supplyContracts)).toBeLessThanOrEqual(post.quantity)
  })
})
