import type { ListingCategory, ListingFilters, ListingUnit } from './types'

export const CATEGORIES: ListingCategory[] = ['produce', 'inputs', 'equipment', 'residue', 'other']

/** Which units make sense for each kind of listing (the API checks the same). */
export const UNITS_FOR: Record<ListingCategory, ListingUnit[]> = {
  produce: ['kg', 'tonne', 'bag', 'crate'],
  inputs: ['kg', 'bag', 'litre', 'piece'],
  equipment: ['piece'],
  residue: ['kg', 'tonne', 'bag'],
  other: ['kg', 'tonne', 'bag', 'crate', 'litre', 'piece'],
}

export const NO_FILTERS: ListingFilters = {
  category: 'all',
  search: '',
  crop: '',
  region: '',
  sort: 'newest',
  includeSold: false,
  mine: false,
}

/** The API's query string for these filters. */
export function queryFor(filters: ListingFilters): string {
  const params: [string, string][] = []
  if (filters.category !== 'all') params.push(['category', filters.category])
  if (filters.search.trim()) params.push(['search', filters.search.trim()])
  if (filters.crop) params.push(['crop', filters.crop])
  if (filters.region) params.push(['region', filters.region])
  if (filters.sort !== 'newest') params.push(['sort', filters.sort])
  if (filters.includeSold) params.push(['include_sold', '1'])
  if (filters.mine) params.push(['mine', '1'])
  return params.length ? `?${params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}` : ''
}

/** "1.2", "40", "0.5": a decimal from the API without trailing zeros. */
export function plainNumber(value: string | number): string {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n.toLocaleString('en', { maximumFractionDigits: 2, useGrouping: true }) : String(value)
}

/** "RWF 380,000": no decimals for amounts (the currencies here rarely use them). */
export function formatMoney(amount: string | number, currency: string): string {
  const n = typeof amount === 'number' ? amount : Number(amount)
  return `${currency} ${n.toLocaleString('en', { maximumFractionDigits: 0 })}`
}

/** How many columns of cards fit: 1 on phones, 2 on tablets, 3 on laptops, 4 on wide screens. */
export function columnsFor(width: number): number {
  if (width >= 1280) return 4
  if (width >= 960) return 3
  if (width >= 600) return 2
  return 1
}
