import { describe, expect, it } from 'vitest'
import type { Session } from '@/context/SessionContext'
import { marketplaceListings } from '@/data/marketplace'
import { marketOrders } from '@/data/orders'
import { supplyContracts } from '@/data/supplyContracts'
import { seedTransportJobs } from '@/data/transportJobs'
import { addDays } from './date'
import {
  board,
  bookJob,
  cancelJob,
  canRelease,
  confirmArrived,
  markDelivered,
  markPickedUp,
  releaseDeadline,
  releaseJob,
  requestForContract,
  requestForOrder,
  rolesOf,
} from './transport'

const DRIVER: Session = { role: 'Delivery Partner', name: 'Theogene', deliveryPartnerId: 'DP-002' }
const NORTH_DRIVER: Session = { role: 'Delivery Partner', name: 'Eric', deliveryPartnerId: 'DP-003' }
const BUYER: Session = { role: 'Buyer', name: 'Didier', buyerId: 'B001' }
const COOP: Session = { role: 'Cooperative', name: 'Akua', cooperativeId: 'G001' }
const FARMER: Session = { role: 'Farmer', name: 'Aline', farmerId: 'F001' }

const NOW = new Date().toISOString()
const TODAY = NOW.slice(0, 10)
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString()
const contract = (id: string) => supplyContracts.find((c) => c.id === id)!

describe('asking for transport', () => {
  const ask = { id: 'TJ-1', pickupOn: addDays(TODAY, 10), fee: 40_000, now: NOW }

  it('fills the job from the contract, for its buyer or supplier', () => {
    // AG-203 is active, with no transport yet.
    const job = requestForContract({ role: 'Buyer', name: 'Kivu', buyerId: 'B005' }, contract('AG-203'), [], ask)
    expect(job).toMatchObject({
      requesterId: 'B005',
      receiverId: 'B005',
      load: 'Maize, grade B, 28 tonnes',
      fromRegion: 'Western Province',
      toPlace: 'Rubavu warehouse',
      status: 'open',
    })
    expect(() => requestForContract(FARMER, contract('AG-203'), [], ask)).toThrow('Only the buyer and the supplier')
  })

  it('allows one job on the go per contract, for active contracts only, with a fee', () => {
    const jobs = seedTransportJobs()
    expect(() => requestForContract(COOP, contract('AG-204'), jobs, ask)).toThrow('already has transport on the way')
    expect(() => requestForContract(COOP, contract('AG-205'), jobs, ask)).toThrow('active contracts')
    expect(() => requestForContract(COOP, contract('AG-188'), [], { ...ask, fee: 0 })).toThrow('Offer a fee')
  })

  it('takes an accepted order to be delivered, from the listing’s place', () => {
    const order = { ...marketOrders.find((o) => o.id === 'MO-1001')!, status: 'Accepted' as const }
    const listing = marketplaceListings.find((l) => l.id === order.listingId)
    const job = requestForOrder(COOP, order, listing, [], ask)
    expect(job).toMatchObject({ orderId: 'MO-1001', requesterId: 'G001', receiverId: 'B001' })
    expect(job.fromRegion).toBe(listing!.region)
    expect(() => requestForOrder(COOP, { ...order, status: 'Placed' }, listing, [], ask)).toThrow('accepted orders')
  })
})

describe('the board', () => {
  it('shows a driver the open jobs from today on, picked up in regions they serve', () => {
    const jobs = seedTransportJobs()
    expect(board(DRIVER, jobs, TODAY).map((j) => j.id)).toEqual(['TJ-1001']) // Eastern, not Northern
    expect(board(NORTH_DRIVER, jobs, TODAY).map((j) => j.id)).toEqual(['TJ-1002'])
    expect(board(BUYER, jobs, TODAY)).toEqual([])
    expect(board(DRIVER, jobs, addDays(TODAY, 30))).toEqual([]) // pickups already past
  })
})

describe('a job’s steps', () => {
  const open = seedTransportJobs().find((j) => j.id === 'TJ-1001')!

  it('goes to the first driver to book, then picked up, delivered and confirmed', () => {
    const booked = bookJob(open, DRIVER, NOW)
    expect(booked).toMatchObject({ status: 'booked', partnerId: 'DP-002', partnerName: 'Eastern Freight Movers' })
    expect(() => bookJob(booked, NORTH_DRIVER, NOW)).toThrow('Someone else has just booked this job.')
    expect(() => bookJob(open, BUYER, NOW)).toThrow('Only delivery partners')
    expect(rolesOf(booked, DRIVER)).toEqual(['driver'])
    expect(rolesOf(booked, BUYER)).toEqual(['receiver'])
    expect(rolesOf(booked, COOP)).toEqual(['requester'])

    const delivered = markDelivered(markPickedUp(booked, NOW), NOW)
    expect(delivered.status).toBe('delivered')
    expect(confirmArrived(delivered, NOW).status).toBe('confirmed')
    expect(() => markDelivered(booked, NOW)).toThrow('once picked up')
  })

  it('lets a driver give a job back within half an hour of booking, or a week before pickup', () => {
    const near = { ...open, pickupOn: addDays(TODAY, 3) }
    expect(canRelease(bookJob(near, DRIVER, hoursAgo(0.25)), NOW)).toBe(true) // a mistaken tap
    const late = bookJob(near, DRIVER, hoursAgo(2))
    expect(canRelease(late, NOW)).toBe(false)
    expect(() => releaseJob(late, NOW)).toThrow(`Call Kayonza Growers' Cooperative to sort it out.`)

    const far = bookJob({ ...open, pickupOn: addDays(TODAY, 10) }, DRIVER, hoursAgo(48))
    expect(releaseDeadline(far)).toBe(addDays(TODAY, 3))
    const back = releaseJob(far, NOW)
    expect(back.status).toBe('open')
    expect(back.partnerId).toBeUndefined()
  })

  it('lets whoever asked cancel until pickup, saying why once a driver has booked', () => {
    expect(cancelJob(open, '').status).toBe('cancelled')
    const booked = bookJob(open, DRIVER, NOW)
    expect(() => cancelJob(booked, ' ')).toThrow('Say why, for the driver.')
    expect(cancelJob(booked, 'The buyer collects it.').cancelReason).toBe('The buyer collects it.')
    expect(() => cancelJob(markPickedUp(booked, NOW), 'Too late')).toThrow('once it’s picked up')
  })
})
