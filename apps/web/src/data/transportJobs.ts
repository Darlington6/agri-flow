import type { TransportJob } from '@/types'
import { addDays } from '@/lib/date'

// The demo's job board (lib/transport.ts). Pickup days count from today, so
// there are always jobs ahead to book. Eastern Freight Movers (the Delivery
// Partner demo role, DP-002) has one booked job and one done, and sees the
// open job in its regions (the cooperative's AG-204 delivery) but not one in
// Northern Province, which it doesn't serve.

const today = () => new Date().toISOString().slice(0, 10)
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString()

const COOP = { requesterId: 'G001', requesterName: "Kayonza Growers' Cooperative" }

export function seedTransportJobs(): TransportJob[] {
  return [
    {
      id: 'TJ-1001',
      contractId: 'AG-204',
      ...COOP,
      receiverId: 'B001',
      receiverName: 'Kigali Fresh Foods Ltd.',
      load: 'Irish potatoes, grade A, 16 tonnes',
      fromRegion: 'Eastern Province',
      fromPlace: 'Kayonza, Kabarondo collection centre',
      toRegion: 'City of Kigali',
      toPlace: 'Kigali, Kimihurura depot',
      pickupOn: addDays(today(), 3),
      fee: 45_000,
      currency: 'RWF',
      note: 'The next 4 tonnes, 80 bags. A covered truck, please.',
      status: 'open',
      createdAt: daysAgo(1),
    },
    {
      id: 'TJ-1002',
      contractId: 'AG-217',
      requesterId: 'F016',
      requesterName: 'Diane Ingabire',
      receiverId: 'B003',
      receiverName: 'Kimironko Market Aggregators',
      load: 'Beans, grade A, 12 tonnes',
      fromRegion: 'Northern Province',
      fromPlace: 'Musanze, Kinigi',
      toRegion: 'Southern Province',
      toPlace: 'Huye market',
      pickupOn: addDays(today(), 12),
      fee: 30_000,
      currency: 'RWF',
      note: 'The last 2.9 tonnes.',
      status: 'open',
      createdAt: daysAgo(2),
    },
    {
      id: 'TJ-1003',
      contractId: 'AG-188',
      ...COOP,
      receiverId: 'B006',
      receiverName: 'Golden Spoon Restaurants',
      load: 'Avocados, grade A, 10 tonnes',
      fromRegion: 'Eastern Province',
      fromPlace: 'Kayonza, Kabarondo collection centre',
      toRegion: 'City of Kigali',
      toPlace: 'Kigali, Kacyiru',
      pickupOn: addDays(today(), 2),
      fee: 25_000,
      currency: 'RWF',
      note: 'The last 1.3 tonnes, in crates.',
      status: 'booked',
      partnerId: 'DP-002',
      partnerName: 'Eastern Freight Movers',
      bookedAt: daysAgo(2),
      createdAt: daysAgo(3),
    },
    {
      id: 'TJ-0990',
      contractId: 'AG-207',
      ...COOP,
      receiverId: 'B001',
      receiverName: 'Kigali Fresh Foods Ltd.',
      load: 'Avocados, grade A, 15 tonnes',
      fromRegion: 'Eastern Province',
      fromPlace: 'Kayonza, Kabarondo collection centre',
      toRegion: 'City of Kigali',
      toPlace: 'Kigali, Kimihurura depot',
      pickupOn: '2026-07-28',
      fee: 60_000,
      currency: 'RWF',
      status: 'confirmed',
      partnerId: 'DP-002',
      partnerName: 'Eastern Freight Movers',
      bookedAt: '2026-07-20T09:00:00Z',
      pickedUpAt: '2026-07-28T06:30:00Z',
      deliveredAt: '2026-07-28T13:40:00Z',
      confirmedAt: '2026-07-28T14:00:00Z',
      createdAt: '2026-07-19T10:00:00Z',
    },
  ]
}
