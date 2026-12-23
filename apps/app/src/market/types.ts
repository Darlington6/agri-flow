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
  /** On one listing's page: the viewer's open order on it. */
  my_order?: number | null
  /** On one listing's page, for its seller: how many orders are open. */
  open_orders?: number | null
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

// Orders (/api/v1/market/orders/): a buyer's order for (some of) a listing.
export type OrderStatus = 'placed' | 'countered' | 'accepted' | 'completed' | 'declined' | 'cancelled'
export type OrderSide = 'buyer' | 'seller'
export type OrderHandover = 'collect' | 'deliver'
export type OrderPayment = 'cash' | 'mobile-money'
export type OrderAction = 'accept' | 'counter' | 'decline' | 'cancel' | 'hand-over' | 'paid' | 'message'

export interface OrderEvent {
  id: number
  by: OrderSide
  kind:
    'placed' | 'countered' | 'accepted' | 'declined' | 'cancelled' | 'handed-over' | 'paid' | 'completed' | 'message'
  text: string
  name: string
  created_at: string
}

export interface Order {
  id: number
  /** Null once the listing is taken down; the order keeps its own copy. */
  listing: number | null
  listing_title: string
  unit: ListingUnit
  currency: string
  for_hire: boolean
  seller_name: string
  buyer_name: string
  quantity: string
  price_per_unit: string
  days: number | null
  total: string
  counter: { quantity: string; price_per_unit: string; total: string } | null
  handover: OrderHandover
  handover_on: string | null
  handed_over: boolean
  paid: { method: OrderPayment; on: string } | null
  status: OrderStatus
  /** The viewer's side (null for staff). */
  side: OrderSide | null
  /** Whose move it is, if anyone's. */
  turn: OrderSide | null
  events: OrderEvent[]
  created_at: string
  updated_at: string
}

export interface OrderInput {
  listing: number
  quantity: string
  price_per_unit?: string
  days?: number
  handover: OrderHandover
  handover_on?: string | null
  note?: string
}
