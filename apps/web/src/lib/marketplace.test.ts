import { describe, expect, it } from 'vitest'
import { marketplaceListings } from '@/data/marketplace'
import {
  canSell,
  describePrice,
  describeQuantity,
  filterListings,
  matchesExceptCategory,
  NO_FILTERS,
} from './marketplace'
import { cropLabel } from './marketplaceDemo'

const run = (changes: Partial<typeof NO_FILTERS>) =>
  filterListings(marketplaceListings, { ...NO_FILTERS, ...changes }, cropLabel).map((l) => l.id)

describe('marketplace listings', () => {
  it('hides sold ones unless asked, newest first', () => {
    const ids = run({})
    expect(ids).not.toContain('ML-009')
    expect(run({ includeSold: true })).toContain('ML-009')
    const dates = filterListings(marketplaceListings, NO_FILTERS, cropLabel).map((l) => l.postedAt)
    expect(dates).toEqual([...dates].sort().reverse())
  })

  it('filters by category, crop, province and seller', () => {
    expect(run({ category: 'equipment' })).toEqual(['ML-012', 'ML-013'])
    expect(run({ crop: 'maize' }).sort()).toEqual(['ML-003', 'ML-008'])
    expect(run({ region: 'Northern Province' })).toEqual(['ML-002', 'ML-014'])
    expect(run({ category: 'other' })).toEqual(['ML-014'])
    expect(run({ sellerId: 'G001', category: 'inputs' })).toEqual(['ML-011', 'ML-004'])
  })

  it('searches every word across title, crop, seller and place', () => {
    expect(run({ search: 'potatoes kayonza' })).toEqual(['ML-001'])
    expect(run({ search: 'Rubavu' })).toEqual(['ML-008'])
    expect(run({ search: 'honey' })).toEqual(['ML-014'])
    expect(run({ search: 'nothing like this' })).toEqual([])
  })

  it('sorts by price', () => {
    const low = filterListings(marketplaceListings, { ...NO_FILTERS, sort: 'price-low' }, cropLabel)
    expect(low[0].pricePerUnit).toBeLessThanOrEqual(low[1].pricePerUnit)
    const high = filterListings(marketplaceListings, { ...NO_FILTERS, sort: 'price-high' }, cropLabel)
    expect(high[0].pricePerUnit).toBeGreaterThanOrEqual(high.at(-1)!.pricePerUnit)
  })

  it('counts a tab with every filter but its own', () => {
    const potatoes = { ...NO_FILTERS, crop: 'irish_potato' }
    expect(marketplaceListings.filter((l) => matchesExceptCategory(l, potatoes, cropLabel)).length).toBe(2)
  })

  it('says quantities and prices in words', () => {
    expect(describeQuantity(1.2, 'tonne')).toBe('1.2 tonnes')
    expect(describeQuantity(1, 'bag')).toBe('1 bag')
    expect(describeQuantity(800, 'kg')).toBe('800 kg')
    expect(describePrice({ pricePerUnit: 380000, unit: 'tonne', currency: 'RWF' })).toBe('RWF 380,000 / tonne')
  })

  it('lets farmers and cooperatives sell; everyone else browses', () => {
    expect(canSell('Farmer')).toBe(true)
    expect(canSell('Cooperative')).toBe(true)
    expect(canSell('Platform Admin')).toBe(false)
    expect(canSell('Buyer')).toBe(false)
    expect(canSell('Delivery Partner')).toBe(false)
    expect(canSell(undefined)).toBe(false)
  })
})
