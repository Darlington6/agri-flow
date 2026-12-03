// Harvest records: units, periods and totals: a copy of the web app's
// apps/web/src/lib/harvests.ts (the same rules as the API,
// apps/api/apps/production). Real accounts get totals from the API; these
// are for showing and checking what was typed.

export type HarvestUnit = 'kg' | 'tonne' | 'bag' | 'crate'
export type HarvestGrade = 'A' | 'B' | 'C' | ''

export interface HarvestRecord {
  id: number
  crop: string
  crop_label: string
  quantity: string
  unit: HarvestUnit
  kg_per_unit: string
  quantity_kg: string
  grade: HarvestGrade
  /** YYYY-MM-DD */
  harvested_on: string
  note: string
  /** False when the cooperative's manager recorded it for the farmer. */
  recorded_by_farmer: boolean
  created_at: string
}

export interface CropTotal {
  crop: string
  crop_label: string
  kg: string
  /** kg per grade: 'A', 'B', 'C' or 'not_graded'. */
  by_grade: Partial<Record<'A' | 'B' | 'C' | 'not_graded', string>>
}

export interface NewHarvest {
  crop: string
  quantity: string
  unit: HarvestUnit
  kg_per_unit?: string | null
  grade: HarvestGrade
  harvested_on: string
  note: string
}

export const UNITS: { value: HarvestUnit; label: string; one: string }[] = [
  { value: 'kg', label: 'kg', one: 'kg' },
  { value: 'tonne', label: 'Tonnes', one: 'tonne' },
  { value: 'bag', label: 'Bags', one: 'bag' },
  { value: 'crate', label: 'Crates', one: 'crate' },
]

export const GRADES: { value: HarvestGrade; label: string }[] = [
  { value: 'A', label: 'Grade A' },
  { value: 'B', label: 'Grade B' },
  { value: 'C', label: 'Grade C' },
  { value: '', label: 'Not graded' },
]

/** kg in one of each unit; bags and crates say their own. */
export function kgPerUnit(unit: HarvestUnit, perBagOrCrate?: string | null): number | null {
  if (unit === 'kg') return 1
  if (unit === 'tonne') return 1000
  const kg = Number(perBagOrCrate)
  return kg > 0 ? kg : null
}

/** "850 kg", "2.5 t": tonnes from 1,000 kg. */
export function formatKg(kg: number | string): string {
  const value = Number(kg)
  if (Math.abs(value) >= 1000) return `${(value / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} t`
  return `${value.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg`
}

/** How it was recorded: "30 bags of 50 kg", "2 tonnes", "150 kg". */
export function describeQuantity(h: Pick<HarvestRecord, 'quantity' | 'unit' | 'kg_per_unit'>): string {
  const quantity = Number(h.quantity).toLocaleString(undefined, { maximumFractionDigits: 2 })
  if (h.unit === 'kg') return `${quantity} kg`
  if (h.unit === 'tonne') return `${quantity} ${Number(h.quantity) === 1 ? 'tonne' : 'tonnes'}`
  const each = Number(h.kg_per_unit).toLocaleString(undefined, { maximumFractionDigits: 2 })
  return `${quantity} ${h.unit}${Number(h.quantity) === 1 ? '' : 's'} of ${each} kg`
}

export function gradeLabel(grade: string): string {
  return GRADES.find((g) => g.value === grade)?.label ?? 'Not graded'
}

// --- Periods: any country's seasons, or growing out of season, fit. ---

export type PeriodPreset = 'month' | 'quarter' | 'year' | 'custom'

export interface Period {
  from: string
  to: string
}

export const PERIOD_PRESETS: { value: PeriodPreset; label: string }[] = [
  { value: 'month', label: 'This month' },
  { value: 'quarter', label: 'Last 3 months' },
  { value: 'year', label: 'This year' },
  { value: 'custom', label: 'Choose dates' },
]

/** YYYY-MM-DD in the person's own time zone. */
export function isoDate(date: Date): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

export function presetPeriod(preset: Exclude<PeriodPreset, 'custom'>, today: Date = new Date()): Period {
  const to = isoDate(today)
  if (preset === 'month') return { from: isoDate(new Date(today.getFullYear(), today.getMonth(), 1)), to }
  if (preset === 'year') return { from: isoDate(new Date(today.getFullYear(), 0, 1)), to }
  const start = new Date(today)
  start.setDate(start.getDate() - 91)
  return { from: isoDate(start), to }
}

/** Totals per crop and grade, largest first, as the API works them out. */
export function totalsOf(records: HarvestRecord[]): CropTotal[] {
  const byCrop = new Map<string, { label: string; grades: Map<string, number> }>()
  for (const r of records) {
    const crop = byCrop.get(r.crop) ?? { label: r.crop_label, grades: new Map() }
    const grade = r.grade || 'not_graded'
    crop.grades.set(grade, (crop.grades.get(grade) ?? 0) + Number(r.quantity_kg))
    byCrop.set(r.crop, crop)
  }
  const kg = (n: number) => n.toFixed(2)
  return [...byCrop.entries()]
    .map(([crop, { label, grades }]) => ({
      crop,
      crop_label: label,
      total: [...grades.values()].reduce((a, b) => a + b, 0),
      by_grade: Object.fromEntries([...grades.entries()].map(([g, n]) => [g, kg(n)])),
    }))
    .sort((a, b) => b.total - a.total)
    .map(({ total, ...rest }) => ({ ...rest, kg: kg(total) }))
}

export function inPeriod<T extends Pick<HarvestRecord, 'harvested_on'>>(records: T[], { from, to }: Period): T[] {
  return records.filter((r) => r.harvested_on >= from && r.harvested_on <= to)
}
