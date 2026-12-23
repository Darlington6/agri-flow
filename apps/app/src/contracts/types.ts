// Contracts (/api/v1/contracts/) and transport jobs (/api/v1/deliveries/jobs/),
// as the API returns them. Decimals come as strings, e.g. "4.00".

/** Posts go both ways: a buyer looking to buy, a farmer or cooperative looking to sell. */
export type PostSide = 'buy' | 'sell'
export type ContractUnit = 'kg' | 'tonne' | 'bag' | 'crate'
export type ContractGrade = '' | 'A' | 'B' | 'C'
export type SupplierKind = 'farmer' | 'cooperative'
export type ContractSide = 'buyer' | 'supplier'
export type ContractStatus = 'offered' | 'signing' | 'active' | 'completed' | 'declined' | 'withdrawn' | 'cancelled'
export type ContractPayment = 'cash' | 'mobile-money' | 'bank'
export type ContractAction =
  | 'accept'
  | 'decline'
  | 'withdraw'
  | 'sign'
  | 'cancel'
  | 'shares'
  | 'deliver'
  | 'receive'
  | 'paid'
  | 'confirm-payment'
  | 'message'

export interface Post {
  id: number
  side: PostSide
  owner_name: string
  owner_kind: 'buyer' | SupplierKind
  crop: string
  crop_label: string
  quantity: string
  unit: ContractUnit
  grade: ContractGrade
  price_per_unit: string
  currency: string
  deliver_by: string
  /** Where to deliver (buying), or where the produce is (selling). */
  place: string
  region: string
  note: string
  status: 'open' | 'closed'
  /** How much agreed contracts take up. */
  taken: string
  is_mine: boolean
  /** The viewer's open offer or contract on someone else's post. */
  my_contract: number | null
  /** For its owner: offers waiting for an answer. */
  offers_waiting: number | null
  created_at: string
  /** On one post's page, for its owner: the offers and contracts on it. */
  contracts?: Contract[]
}

export interface PostInput {
  side: PostSide
  supplier_kind?: SupplierKind
  crop: string
  quantity: string
  unit: ContractUnit
  grade: ContractGrade
  price_per_unit: string
  deliver_by: string
  place: string
  region?: string
  note?: string
}

export interface OfferInput {
  post: number
  quantity: string
  price_per_unit?: string
  deliver_by?: string
  supplier_kind?: SupplierKind
  /** A buyer answering a post to sell says where it goes. */
  delivery_place?: string
  note?: string
}

export interface ContractDelivery {
  id: number
  quantity: string
  delivered_on: string
  note: string
  amount: string
  received_at: string | null
  paid_method: ContractPayment | ''
  paid_on: string | null
  payment_confirmed_at: string | null
}

export interface ContractShare {
  farmer: number
  farmer_name: string
  quantity: string
}

export interface ContractEvent {
  id: number
  by: ContractSide
  kind:
    | 'offered'
    | 'accepted'
    | 'declined'
    | 'withdrawn'
    | 'signed'
    | 'shares'
    | 'delivered'
    | 'received'
    | 'paid'
    | 'payment-confirmed'
    | 'completed'
    | 'cancelled'
    | 'message'
  text: string
  name: string
  created_at: string
}

export interface Contract {
  id: number
  post: number | null
  offered_by: ContractSide
  buyer_name: string
  supplier_name: string
  supplier_kind: SupplierKind
  crop: string
  crop_label: string
  unit: ContractUnit
  grade: ContractGrade
  currency: string
  quantity: string
  price_per_unit: string
  value: string
  deliver_by: string
  delivery_place: string
  delivery_region: string
  buyer_signed_at: string | null
  supplier_signed_at: string | null
  status: ContractStatus
  delivered: string
  received: string
  /** The viewer's side; a cooperative member with a share is `member`; staff null. */
  side: ContractSide | 'member' | null
  turn: ContractSide | null
  shares: ContractShare[]
  /** The other side's number, once agreed. */
  phone: string | null
  deliveries: ContractDelivery[]
  events: ContractEvent[]
  created_at: string
  updated_at: string
  /** For a cooperative supplier, on one contract's page: who it can share it among. */
  members?: { farmer: number; name: string }[]
}

export type JobStatus = 'open' | 'booked' | 'picked-up' | 'delivered' | 'confirmed' | 'cancelled'
export type JobRole = 'requester' | 'receiver' | 'partner'
export type JobAction = 'book' | 'release' | 'picked-up' | 'delivered' | 'confirm' | 'cancel'

export interface Job {
  id: number
  for_what: 'contract' | 'order'
  contract: number | null
  order: number | null
  requester_name: string
  receiver_name: string
  load: string
  from_region: string
  from_place: string
  to_region: string
  to_place: string
  pickup_on: string
  fee: string
  currency: string
  note: string
  status: JobStatus
  partner_name: string
  booked_at: string | null
  picked_up_at: string | null
  delivered_at: string | null
  confirmed_at: string | null
  cancel_reason: string
  /** The viewer's part in it; null for a driver looking at the board. */
  role: JobRole | null
  /** Once booked: the others' numbers, by role. */
  phones: Partial<Record<JobRole, string>>
  /** For its driver while booked: the last day to give it back. */
  release_until: string | null
  can_release: boolean
  created_at: string
}

export interface JobInput {
  contract?: number
  order?: number
  pickup_on: string
  fee: string
  from_place?: string
  to_place?: string
  note?: string
}

export const ACTIVE_JOB: JobStatus[] = ['open', 'booked', 'picked-up', 'delivered']
