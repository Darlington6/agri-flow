// The marketplace, as the API returns it (/api/v1/market/listings/).

export type ListingCategory = 'produce' | 'inputs' | 'equipment' | 'residue' | 'other'
export type ListingStatus = 'available' | 'reserved' | 'sold'
export type ListingUnit = 'kg' | 'tonne' | 'bag' | 'crate' | 'litre' | 'piece' | 'day'

export interface ListingMedia {
  id: number
  kind: 'image' | 'video'
  url: string
}

export interface ListingInterest {
  id: number
  name: string
  quantity: string | null
  message: string
  created_at: string
  updated_at: string
}

export interface Listing {
  id: number
  category: ListingCategory
  other_kind: string
  title: string
  description: string
  crop: string
  crop_label: string
  grade: '' | 'A' | 'B' | 'C'
  /** Decimals come as strings, e.g. "1.20". */
  quantity: string
  unit: ListingUnit
  price_per_unit: string
  currency: string
  negotiable: boolean
  for_hire: boolean
  region: string
  district: string
  available_from: string | null
  status: ListingStatus
  media: ListingMedia[]
  seller_kind: 'farmer' | 'cooperative'
  seller_name: string
  is_mine: boolean
  interest_count: number
  my_interest: ListingInterest | null
  created_at: string
  updated_at: string
}

/** What a seller sends; the API adds the currency, seller and place defaults. */
export interface ListingInput {
  category: ListingCategory
  other_kind: string
  title: string
  description: string
  crop: string
  grade: '' | 'A' | 'B' | 'C'
  quantity: string
  unit: ListingUnit
  price_per_unit: string
  negotiable: boolean
  for_hire: boolean
  region: string
  district: string
  available_from: string | null
}

export type SortKey = 'newest' | 'price-low' | 'price-high'

export interface ListingFilters {
  category: ListingCategory | 'all'
  search: string
  crop: string
  region: string
  sort: SortKey
  includeSold: boolean
  mine: boolean
}
