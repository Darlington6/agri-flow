import type { Session } from '@/context/SessionContext'
import { farmerById } from '@/data/farmers'
import { farmerGroupById } from '@/data/cooperatives'
import { demoSetupOptions } from '@/data/setupOptions'
import type { DemoRegion, ListingSellerKind } from '@/types'
import { DEMO_MARKET } from './market'

// The demo's side of the marketplace: crop names from the setup options, and
// who the signed-in demo role sells as.

const OPTIONS = demoSetupOptions(DEMO_MARKET.country)

export const MARKET_OPTIONS = OPTIONS

export function cropLabel(id: string): string {
  return OPTIONS.crops.find((c) => c.value === id)?.label ?? id
}

export function districtsOf(region: string): string[] {
  return OPTIONS.regions?.find((r) => r.name === region)?.districts ?? []
}

export interface Seller {
  id: string
  name: string
  kind: ListingSellerKind
  region: DemoRegion
  district: string
}

// The demo farmers' communities are sectors; listings say the district.
const DISTRICT_OF: Record<string, string> = { Kabarondo: 'Kayonza', Rwinkwavu: 'Kayonza', Muhazi: 'Rwamagana' }

/** Who a demo role sells as (staff: only to edit or take down listings), or null. */
export function sellerOf(session: Session | null): Seller | null {
  if (!session) return null
  if (session.role === 'Farmer' && session.farmerId) {
    const farmer = farmerById(session.farmerId)
    if (!farmer) return null
    const district = DISTRICT_OF[farmer.community] ?? districtsOf(farmer.region)[0] ?? ''
    return { id: farmer.id, name: farmer.name, kind: 'farmer', region: farmer.region, district }
  }
  if (session.role === 'Cooperative' && session.cooperativeId) {
    const group = farmerGroupById(session.cooperativeId)
    if (!group) return null
    const district =
      districtsOf(group.region).find((d) => group.name.startsWith(d)) ?? districtsOf(group.region)[0] ?? ''
    return { id: group.id, name: group.name, kind: 'cooperative', region: group.region, district }
  }
  if (session.role === 'Platform Admin' || session.role === 'Super Admin') {
    return { id: 'staff', name: 'AgriFlow team', kind: 'staff', region: 'City of Kigali', district: 'Gasabo' }
  }
  return null
}
