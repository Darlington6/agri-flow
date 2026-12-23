import { Package, Recycle, Sprout, Tractor, Wheat, type LucideIcon } from 'lucide-react'
import type { DemoRegion, DemoRole, ListingCategory, ListingStatus, ListingUnit, MarketplaceListing } from '@/types'
import { formatMoneyFull } from './format'

export const CATEGORIES: { key: ListingCategory; label: string; icon: LucideIcon; blurb: string }[] = [
  {
    key: 'produce',
    label: 'Produce',
    icon: Wheat,
    blurb: 'Harvests for sale outside a contract: surplus, or a crop nobody has ordered yet.',
  },
  {
    key: 'inputs',
    label: 'Farm inputs',
    icon: Sprout,
    blurb: 'Seed, seedlings, fertiliser and crop protection, often from cooperatives to their members.',
  },
  {
    key: 'equipment',
    label: 'Equipment',
    icon: Tractor,
    blurb: 'Tools and machines, for sale or for hire by the day: sprayers, tarpaulins, threshers.',
  },
  {
    key: 'residue',
    label: 'Farm residue',
    icon: Recycle,
    blurb: 'Stalks, haulm and husks for composters, animal feed and processors, instead of burning.',
  },
  {
    key: 'other',
    label: 'Other',
    icon: Package,
    blurb: 'Anything else farmers sell or need, such as honey, animal feed or packaging. Say what it is.',
  },
]

export function categoryOf(key: ListingCategory) {
  return CATEGORIES.find((c) => c.key === key)!
}

export const UNITS: { value: ListingUnit; label: string; one: string }[] = [
  { value: 'kg', label: 'kg', one: 'kg' },
  { value: 'tonne', label: 'Tonnes', one: 'tonne' },
  { value: 'bag', label: 'Bags', one: 'bag' },
  { value: 'crate', label: 'Crates', one: 'crate' },
  { value: 'litre', label: 'Litres', one: 'litre' },
  { value: 'piece', label: 'Pieces', one: 'piece' },
  { value: 'day', label: 'Days', one: 'day' },
]

/** "1.2 tonnes", "1 bag", "40 bags". */
export function describeQuantity(quantity: number, unit: ListingUnit): string {
  const amount = quantity.toLocaleString(undefined, { maximumFractionDigits: 2 })
  if (unit === 'kg') return `${amount} kg`
  const u = UNITS.find((x) => x.value === unit)!
  return `${amount} ${quantity === 1 ? u.one : u.label.toLowerCase()}`
}

/** "RWF 380,000 / tonne". */
export function describePrice(listing: Pick<MarketplaceListing, 'pricePerUnit' | 'unit' | 'currency'>): string {
  const one = UNITS.find((x) => x.value === listing.unit)!.one
  return `${formatMoneyFull(listing.pricePerUnit, listing.currency)} / ${one}`
}

export const STATUS_TONE: Record<ListingStatus, 'good' | 'warn' | 'neutral'> = {
  Available: 'good',
  Reserved: 'warn',
  Sold: 'neutral',
}

/**
 * Who can put things up for sale: farmers and cooperatives. Everyone can
 * browse and say they're interested; staff can edit or take down any listing.
 */
export function canSell(role: DemoRole | undefined): boolean {
  return role === 'Farmer' || role === 'Cooperative'
}

export type SortKey = 'newest' | 'price-low' | 'price-high'

export const SORTS: { value: SortKey; label: string }[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'price-low', label: 'Price: low to high' },
  { value: 'price-high', label: 'Price: high to low' },
]

export interface ListingFilters {
  category: ListingCategory | 'all'
  search: string
  crop: string
  region: DemoRegion | ''
  sort: SortKey
  /** Sold listings stay out of the way unless asked for. */
  includeSold: boolean
  /** Only this seller's listings. */
  sellerId?: string
}

export const NO_FILTERS: ListingFilters = {
  category: 'all',
  search: '',
  crop: '',
  region: '',
  sort: 'newest',
  includeSold: false,
}

/** Everything but the category, so each tab can show how many it holds. */
export function matchesExceptCategory(
  listing: MarketplaceListing,
  filters: ListingFilters,
  cropLabel: (id: string) => string,
): boolean {
  if (!filters.includeSold && listing.status === 'Sold') return false
  if (filters.sellerId && listing.sellerId !== filters.sellerId) return false
  if (filters.crop && listing.cropId !== filters.crop) return false
  if (filters.region && listing.region !== filters.region) return false
  const words = filters.search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const text = [
    listing.title,
    listing.description,
    listing.sellerName,
    listing.district,
    listing.region,
    listing.otherKind ?? '',
    listing.cropId ? cropLabel(listing.cropId) : '',
  ]
    .join(' ')
    .toLowerCase()
  return words.every((w) => text.includes(w))
}

export function filterListings(
  listings: MarketplaceListing[],
  filters: ListingFilters,
  cropLabel: (id: string) => string,
): MarketplaceListing[] {
  const shown = listings.filter(
    (l) =>
      (filters.category === 'all' || l.category === filters.category) && matchesExceptCategory(l, filters, cropLabel),
  )
  const sorted = [...shown]
  if (filters.sort === 'price-low') sorted.sort((a, b) => a.pricePerUnit - b.pricePerUnit)
  else if (filters.sort === 'price-high') sorted.sort((a, b) => b.pricePerUnit - a.pricePerUnit)
  else sorted.sort((a, b) => b.postedAt.localeCompare(a.postedAt))
  return sorted
}
