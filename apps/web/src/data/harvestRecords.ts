import { isoDate, type HarvestRecord } from '@/lib/harvests'

/** A demo harvest record: whose farm it came from. */
export interface DemoHarvestRecord extends HarvestRecord {
  farmerId: string
}

// Dated from today, so they fall inside the period choices whenever the demo is opened.
function daysAgo(days: number): string {
  const day = new Date()
  day.setDate(day.getDate() - days)
  return isoDate(day)
}

type Seed = Omit<DemoHarvestRecord, 'id' | 'crop_label' | 'quantity_kg' | 'created_at' | 'harvested_on'> & {
  daysAgo: number
}

const LABELS: Record<string, string> = {
  irish_potato: 'Irish potatoes',
  beans: 'Beans',
  avocado: 'Avocados',
  maize: 'Maize',
}

const SEEDS: Seed[] = [
  // Kayonza Growers' Cooperative members (G001).
  {
    farmerId: 'F001',
    crop: 'irish_potato',
    quantity: '24',
    unit: 'bag',
    kg_per_unit: '100',
    grade: 'A',
    daysAgo: 6,
    note: 'First lifting from the lower plot.',
    recorded_by_farmer: true,
  },
  {
    farmerId: 'F001',
    crop: 'irish_potato',
    quantity: '1.2',
    unit: 'tonne',
    kg_per_unit: '1000',
    grade: 'B',
    daysAgo: 41,
    note: '',
    recorded_by_farmer: true,
  },
  {
    farmerId: 'F002',
    crop: 'irish_potato',
    quantity: '3',
    unit: 'tonne',
    kg_per_unit: '1000',
    grade: 'A',
    daysAgo: 12,
    note: '',
    recorded_by_farmer: true,
  },
  {
    farmerId: 'F002',
    crop: 'avocado',
    quantity: '18',
    unit: 'crate',
    kg_per_unit: '20',
    grade: '',
    daysAgo: 30,
    note: 'Mixed sizes, not sorted yet.',
    recorded_by_farmer: false,
  },
  {
    farmerId: 'F004',
    crop: 'irish_potato',
    quantity: '1800',
    unit: 'kg',
    kg_per_unit: '1',
    grade: 'B',
    daysAgo: 20,
    note: '',
    recorded_by_farmer: false,
  },
  {
    farmerId: 'F009',
    crop: 'irish_potato',
    quantity: '30',
    unit: 'bag',
    kg_per_unit: '100',
    grade: 'A',
    daysAgo: 3,
    note: '',
    recorded_by_farmer: true,
  },
  {
    farmerId: 'F010',
    crop: 'irish_potato',
    quantity: '0.9',
    unit: 'tonne',
    kg_per_unit: '1000',
    grade: 'C',
    daysAgo: 55,
    note: 'Some blight damage.',
    recorded_by_farmer: false,
  },
  {
    farmerId: 'F019',
    crop: 'avocado',
    quantity: '42',
    unit: 'crate',
    kg_per_unit: '20',
    grade: 'A',
    daysAgo: 9,
    note: 'Export sizing.',
    recorded_by_farmer: true,
  },
  {
    farmerId: 'F022',
    crop: 'avocado',
    quantity: '650',
    unit: 'kg',
    kg_per_unit: '1',
    grade: 'B',
    daysAgo: 70,
    note: '',
    recorded_by_farmer: true,
  },
  // Earlier in the year, outside the last three months.
  {
    farmerId: 'F001',
    crop: 'beans',
    quantity: '8',
    unit: 'bag',
    kg_per_unit: '50',
    grade: 'A',
    daysAgo: 160,
    note: '',
    recorded_by_farmer: true,
  },
  {
    farmerId: 'F009',
    crop: 'maize',
    quantity: '1.5',
    unit: 'tonne',
    kg_per_unit: '1000',
    grade: '',
    daysAgo: 200,
    note: '',
    recorded_by_farmer: true,
  },
]

/** Sample harvests recorded by the demo's farmers and their cooperative (made up). */
export function seedHarvestRecords(): DemoHarvestRecord[] {
  return SEEDS.map(({ daysAgo: days, ...seed }, i) => ({
    ...seed,
    id: i + 1,
    crop_label: LABELS[seed.crop] ?? seed.crop,
    quantity_kg: (Number(seed.quantity) * Number(seed.kg_per_unit)).toFixed(2),
    harvested_on: daysAgo(days),
    created_at: daysAgo(days),
  }))
}
