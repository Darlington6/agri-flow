import { describe, expect, it } from 'vitest'
import { describeQuantity, formatKg, inPeriod, kgPerUnit, presetPeriod, totalsOf, type HarvestRecord } from './harvests'

const record = (fields: Partial<HarvestRecord>): HarvestRecord => ({
  id: 1,
  crop: 'maize',
  crop_label: 'Maize',
  quantity: '1',
  unit: 'kg',
  kg_per_unit: '1',
  quantity_kg: '1',
  grade: '',
  harvested_on: '2026-11-01',
  note: '',
  recorded_by_farmer: true,
  created_at: '',
  ...fields,
})

describe('harvest units', () => {
  it('knows kg and tonnes, and asks bags and crates for theirs', () => {
    expect(kgPerUnit('kg')).toBe(1)
    expect(kgPerUnit('tonne')).toBe(1000)
    expect(kgPerUnit('bag', '50')).toBe(50)
    expect(kgPerUnit('crate', '')).toBeNull()
  })

  it('writes quantities as recorded, and totals in kg or tonnes', () => {
    expect(describeQuantity({ quantity: '30', unit: 'bag', kg_per_unit: '50' })).toBe('30 bags of 50 kg')
    expect(describeQuantity({ quantity: '1', unit: 'tonne', kg_per_unit: '1000' })).toBe('1 tonne')
    expect(formatKg('850')).toBe('850 kg')
    expect(formatKg(2500)).toBe('2.5 t')
  })
})

describe('periods', () => {
  const today = new Date(2026, 10, 27)

  it('starts this month, three months back, or this year', () => {
    expect(presetPeriod('month', today)).toEqual({ from: '2026-11-01', to: '2026-11-27' })
    expect(presetPeriod('year', today)).toEqual({ from: '2026-01-01', to: '2026-11-27' })
    expect(presetPeriod('quarter', today).from).toBe('2026-08-28')
  })

  it('keeps the records inside a period, both ends included', () => {
    const records = [record({ id: 1, harvested_on: '2026-10-31' }), record({ id: 2, harvested_on: '2026-11-01' })]
    expect(inPeriod(records, { from: '2026-11-01', to: '2026-11-27' }).map((r) => r.id)).toEqual([2])
  })
})

describe('totalsOf', () => {
  it('adds up kg per crop and grade, largest crop first, as the API does', () => {
    expect(
      totalsOf([
        record({ crop: 'beans', crop_label: 'Beans', quantity_kg: '300', grade: 'B' }),
        record({ quantity_kg: '2000', grade: 'A' }),
        record({ quantity_kg: '500' }),
      ]),
    ).toEqual([
      { crop: 'maize', crop_label: 'Maize', kg: '2500.00', by_grade: { A: '2000.00', not_graded: '500.00' } },
      { crop: 'beans', crop_label: 'Beans', kg: '300.00', by_grade: { B: '300.00' } },
    ])
  })
})
