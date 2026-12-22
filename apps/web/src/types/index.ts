// Core domain types for AgriFlow.
// This models the demand -> contract -> production -> climate -> harvest ->
// post-harvest -> delivery -> payment -> performance loop described in the
// product spec. All data conforming to these types currently comes from
// src/data (mock fixtures); a real backend can implement the same shapes.

// The demo market's first-level areas (Rwanda's provinces; lib/market.ts).
export type DemoRegion =
  'City of Kigali' | 'Eastern Province' | 'Northern Province' | 'Southern Province' | 'Western Province'

export type RiskLevel = 'low' | 'medium' | 'high'

// --- Places (country-agnostic) ---
// ISO 3166-1 alpha-2 country code, e.g. 'GH' (Ghana), 'RW' (Rwanda), 'KE' (Kenya).
export type CountryCode = string

// A named place inside a country's first-level administrative area: a region
// in Ghana, a province in Rwanda, a county in Kenya. Matching uses the area
// and country, never the free-text name.
export interface Place {
  name: string
  area: string
  countryCode: CountryCode
}

// Where a partner operates: a whole country (no `areas`), or listed areas in it.
export interface ServiceArea {
  countryCode: CountryCode
  areas?: string[]
}

export type CropId = 'irish_potato' | 'beans' | 'avocado' | 'maize'

export interface Crop {
  id: CropId
  name: string
  unit: 'tonnes'
  varietyNotes?: string
  // Spoils quickly without cooling in transit (e.g. Irish potatoes, avocados).
  perishable: boolean
}

export type BuyerType = 'Food Processor' | 'Hotel' | 'Restaurant' | 'Supermarket' | 'Aggregator' | 'Exporter'

export type KycStatus = 'Unverified' | 'Pending' | 'Verified'

export interface Buyer {
  id: string
  name: string
  type: BuyerType
  location: string
  contactPerson: string
  contactEmail: string
  contactPhone: string
  since: string // ISO date
  activeContractIds: string[]
  demandRequestIds: string[]
  notes?: string
  kycStatus: KycStatus
}

export type DemandFrequency = 'One-time' | 'Weekly' | 'Bi-weekly' | 'Monthly'
export type DemandStatus = 'Open' | 'Partially Contracted' | 'Fully Contracted' | 'Closed'
export type QualityGrade = 'Grade A' | 'Grade B' | 'Export Grade'

export interface DemandRequest {
  id: string
  buyerId: string
  cropId: CropId
  quantityTonnes: number
  contractedTonnes: number
  qualityGrade: QualityGrade
  requiredDeliveryDate: string
  deliveryLocation: string
  targetPricePerTonne: number
  frequency: DemandFrequency
  specialRequirements?: string
  status: DemandStatus
  createdAt: string
}

export type ClimateSmartPractice =
  | 'Mulching'
  | 'Efficient irrigation'
  | 'Integrated pest management'
  | 'Soil-health management'
  | 'Appropriate fertilizer use'
  | 'Water conservation'

export type CropStage = 'Planned' | 'Planted' | 'Growing' | 'Flowering' | 'Maturing' | 'Harvest Ready' | 'Harvested'

export interface FarmerRisk {
  rainfallExposure: RiskLevel
  droughtExposure: RiskLevel
  pestRisk: RiskLevel
  yieldRisk: RiskLevel
}

export interface Farmer {
  id: string
  name: string
  region: DemoRegion
  community: string
  phone: string
  primaryCropId: CropId
  secondaryCropIds: CropId[]
  farmSizeHectares: number
  contractedQuantityTonnes: number
  expectedYieldTonnes: number
  latestYieldEstimateTonnes: number
  currentCropStage: CropStage
  climateSmartPractices: ClimateSmartPractice[]
  climateSmartScore: number // 0-100, DEMO metric
  reliabilityScore: number // 0-100, DEMO metric
  riskStatus: RiskLevel
  risk: FarmerRisk
  contractIds: string[]
  groupId?: string
  joinedAt: string
  lastUpdateAt: string
  hasSubmittedLatestUpdate: boolean
  kycStatus: KycStatus
}

export interface FarmerGroup {
  id: string
  name: string
  region: DemoRegion
  leadFarmerId: string
  farmerIds: string[]
}

export type ContractStage =
  | 'Demand Created'
  | 'Seeking Farmers'
  | 'Partially Contracted'
  | 'Fully Contracted'
  | 'In Production'
  | 'Harvest Ready'
  | 'Delivered'
  | 'Paid'

export interface ContractTimelineEvent {
  date: string
  label: string
  done: boolean
}

export interface Contract {
  id: string // e.g. AG-204
  buyerId: string
  demandRequestId: string
  cropId: CropId
  contractedQuantityTonnes: number
  suppliedQuantityTonnes: number
  expectedDeliveryDate: string
  farmerIds: string[]
  value: number
  stage: ContractStage
  riskLevel: RiskLevel
  timeline: ContractTimelineEvent[]
  aiAssessment?: string
  deliveryLocation: string
  createdAt: string
}

export interface ProductionCycle {
  id: string
  farmerId: string
  contractId?: string
  cropId: CropId
  region: DemoRegion
  plantingDate: string
  expectedHarvestDate: string
  expectedYieldTonnes: number
  latestYieldEstimateTonnes: number
  stage: CropStage
  riskLevel: RiskLevel
}

export interface HarvestForecast {
  id: string
  farmerId: string
  contractId?: string
  buyerId?: string
  cropId: CropId
  region: DemoRegion
  expectedQuantityTonnes: number
  expectedHarvestDate: string
  riskLevel: RiskLevel
}

export interface RegionClimateRisk {
  region: DemoRegion
  rainfallRisk: RiskLevel
  heatStress: RiskLevel
  waterStress: RiskLevel
  overallRisk: RiskLevel
  farmsAtRisk: number
  notes: string
}

export interface ClimateTrendPoint {
  week: string
  rainfallMm: number
  avgTempC: number
  cropStressIndex: number // 0-100
}

export interface PostHarvestRiskBreakdown {
  highRiskTonnes: number
  mediumRiskTonnes: number
  lowRiskTonnes: number
}

export interface PostHarvestCapacity {
  weekLabel: string
  upcomingHarvestTonnes: number
  storageRequiredTonnes: number
  storageAvailableTonnes: number
  riskBreakdown: PostHarvestRiskBreakdown
  recommendedActions: string[]
}

export type PaymentDirection = 'Farmer Payment' | 'Buyer Payment'
export type PaymentStatus = 'Pending' | 'Processing' | 'Paid'
export type PaymentMethod = 'MTN Mobile Money' | 'Telecel Cash' | 'AirtelTigo Money' | 'Bank Transfer'

export interface Payment {
  id: string
  direction: PaymentDirection
  contractId: string
  counterpartyId: string // farmerId or buyerId
  counterpartyName: string
  amount: number
  status: PaymentStatus
  method: PaymentMethod
  date: string
}

export type InsightKind = 'prediction' | 'detection' | 'recommendation' | 'explanation'

export interface AIInsight {
  id: string
  kind: InsightKind
  title: string
  body: string
  relatedContractId?: string
  createdAt: string
}

export type NotificationSeverity = 'info' | 'warning' | 'risk'

export interface Notification {
  id: string
  title: string
  message: string
  severity: NotificationSeverity
  createdAt: string
  read: boolean
  // Which contract/region this alert relates to, used to scope it to the
  // relevant buyer or field agent. Alerts with neither are platform-ops-level
  // and only shown to Platform Admin.
  relatedContractId?: string
  relatedRegions?: DemoRegion[]
}

export type DemoRole =
  'Platform Admin' | 'Buyer' | 'Field Agent' | 'Farmer' | 'Cooperative' | 'Delivery Partner' | 'Super Admin'

// --- Contracts ---
// Commitments for later, apart from the marketplace (what's ready now). A
// buyer posts what they're looking to buy, or a farmer or cooperative what
// they're looking to sell from a coming harvest; the other side offers for
// part or all of it, and each accepted offer is its own contract between one
// buyer and one supplier (apps/api apps/contracts mirrors this).
export type PostSide = 'buy' | 'sell'
export type ContractSide = 'buyer' | 'supplier'
export type ContractUnit = 'kg' | 'tonne' | 'bag' | 'crate'
/** '' is any grade. */
export type ContractGrade = 'A' | 'B' | 'C' | ''
export type SupplierKind = 'farmer' | 'cooperative'
export type ContractPayment = 'cash' | 'mobile-money' | 'bank'
export type SupplyStatus = 'offered' | 'signing' | 'active' | 'completed' | 'declined' | 'withdrawn' | 'cancelled'

export interface ContractPost {
  id: string
  side: PostSide
  ownerId: string
  ownerName: string
  ownerKind: 'buyer' | SupplierKind
  /** A crop code from the setup options (any crop the API knows). */
  cropId: string
  quantity: number
  unit: ContractUnit
  grade: ContractGrade
  /** What the poster has in mind; each offer names its own. */
  pricePerUnit: number
  currency: string
  /** Buying: delivered by then. Selling: ready to deliver by then. YYYY-MM-DD. */
  deliverBy: string
  /** Buying: where to deliver. Selling: where the produce is. */
  place: string
  region: DemoRegion
  note?: string
  status: 'open' | 'closed'
  createdAt: string
}

export interface ContractShare {
  farmerId: string
  farmerName: string
  quantity: number
}

export interface ContractDelivery {
  id: string
  quantity: number
  /** YYYY-MM-DD */
  deliveredOn: string
  note?: string
  receivedAt?: string
  paid?: { method: ContractPayment; on: string }
  paymentConfirmedAt?: string
}

export interface SupplyEvent {
  id: string
  at: string
  by: ContractSide
  name: string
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
  text?: string
}

export interface SupplyContract {
  id: string
  postId?: string
  /** The side that answered the post; the other side posted it. */
  offeredBy: ContractSide
  buyerId: string
  buyerName: string
  supplierId: string
  supplierKind: SupplierKind
  supplierName: string
  // Its own copy of the terms, so it still reads right if the post changes.
  /** A crop code from the setup options (any crop the API knows). */
  cropId: string
  unit: ContractUnit
  grade: ContractGrade
  currency: string
  quantity: number
  pricePerUnit: number
  deliverBy: string
  deliveryPlace: string
  deliveryRegion: DemoRegion | ''
  buyerSignedAt?: string
  supplierSignedAt?: string
  status: SupplyStatus
  shares: ContractShare[]
  deliveries: ContractDelivery[]
  events: SupplyEvent[]
  createdAt: string
  updatedAt: string
}

// --- Transport jobs (the job board) ---
// Whoever hands something over on an active contract, or an accepted order to
// be delivered, posts a job with a fee; a delivery partner serving the pickup
// region books it, picks it up and delivers it, and the receiver confirms.
// The fee is paid outside AgriFlow (apps/api apps/logistics mirrors this).
export type TransportStatus = 'open' | 'booked' | 'picked-up' | 'delivered' | 'confirmed' | 'cancelled'

export interface TransportJob {
  id: string
  contractId?: string
  orderId?: string
  requesterId: string
  requesterName: string
  receiverId: string
  receiverName: string
  /** "Irish potatoes, 3 tonnes" */
  load: string
  fromRegion: DemoRegion | ''
  fromPlace: string
  toRegion: DemoRegion | ''
  toPlace: string
  /** YYYY-MM-DD */
  pickupOn: string
  fee: number
  currency: string
  note?: string
  status: TransportStatus
  partnerId?: string
  partnerName?: string
  bookedAt?: string
  pickedUpAt?: string
  deliveredAt?: string
  confirmedAt?: string
  cancelReason?: string
  createdAt: string
}

// --- Marketplace ---
// Anything sold outside a contract: produce, farm inputs, equipment (for sale
// or hire) and farm residue. Everyone can browse; farmers and cooperatives
// sell (staff too, for moderation); anyone else can say they're interested.
export type ListingCategory = 'produce' | 'inputs' | 'equipment' | 'residue' | 'other'
export type ListingStatus = 'Available' | 'Reserved' | 'Sold'
export type ListingUnit = 'kg' | 'tonne' | 'bag' | 'crate' | 'litre' | 'piece' | 'day'
export type ListingSellerKind = 'farmer' | 'cooperative' | 'staff'

/** A photo or short video of what's for sale. The first is the cover. */
export interface ListingMedia {
  kind: 'image' | 'video'
  src: string
  /** Sized copies for <img srcSet>, for the demo's own photos. */
  srcSet?: string
  focus?: string
  alt: string
}

export interface MarketplaceListing {
  id: string
  category: ListingCategory
  /** For 'other': what it is, in the seller's words (honey, animal feed…). */
  otherKind?: string
  title: string
  description: string
  sellerId: string
  sellerName: string
  sellerKind: ListingSellerKind
  /** A crop code from the setup options (crops list), when it's about a crop. */
  cropId?: string
  grade?: 'A' | 'B' | 'C'
  quantity: number
  unit: ListingUnit
  /** In `currency`'s main unit (e.g. RWF). */
  pricePerUnit: number
  currency: string
  negotiable: boolean
  /** Equipment: hired by the day instead of sold. */
  forHire?: boolean
  region: DemoRegion
  district: string
  /** YYYY-MM-DD; empty for now. */
  availableFrom?: string
  media: ListingMedia[]
  status: ListingStatus
  postedAt: string
}

/** Someone telling a seller they'd like (some of) a listing. */
export interface ListingInterest {
  id: string
  listingId: string
  name: string
  role: DemoRole
  quantity?: number
  message: string
  createdAt: string
}

// --- Marketplace orders ---
// A buyer's order for (some of) a listing. The seller accepts, counters or
// declines; accepting sets the quantity aside. Payment happens outside the
// app for now (cash or mobile money), and the seller marks it received.
export type OrderStatus = 'Placed' | 'Countered' | 'Accepted' | 'Completed' | 'Declined' | 'Cancelled'
export type OrderHandover = 'collect' | 'deliver'
export type OrderPayment = 'cash' | 'mobile-money'
export type OrderSide = 'buyer' | 'seller'

export interface OrderTerms {
  quantity: number
  pricePerUnit: number
}

/** A line in the order's timeline: something that happened, or a message. */
export interface OrderEvent {
  id: string
  /** ISO date and time. */
  at: string
  by: OrderSide
  name: string
  kind:
    'placed' | 'countered' | 'accepted' | 'declined' | 'cancelled' | 'handed-over' | 'paid' | 'completed' | 'message'
  text?: string
}

export interface MarketOrder {
  id: string
  listingId: string
  // A copy of the listing's details, so the order still reads right if the
  // listing changes or is taken down.
  listingTitle: string
  unit: ListingUnit
  currency: string
  forHire: boolean
  sellerId: string
  sellerName: string
  buyerId: string
  buyerName: string
  buyerRole: DemoRole
  /** The terms asked for, then agreed. */
  quantity: number
  pricePerUnit: number
  /** Equipment for hire: for how many days. */
  days?: number
  /** The seller's counter-offer, while the order is Countered. */
  counter?: OrderTerms
  handover: OrderHandover
  /** YYYY-MM-DD, when the buyer would like it. */
  handoverOn?: string
  handedOver: boolean
  paid?: { method: OrderPayment; on: string }
  status: OrderStatus
  createdAt: string
  updatedAt: string
  events: OrderEvent[]
}

// --- Delivery coordination ---
export type DeliveryPartnerType = 'Company' | 'Individual'
export type DeliveryJobStatus = 'Unassigned' | 'Assigned' | 'In Transit' | 'Delivered'

export interface Vehicle {
  label: string
  capacityTonnes: number
  refrigerated: boolean
}

export interface DeliveryPartner {
  id: string
  name: string
  type: DeliveryPartnerType
  vehicle: Vehicle
  serviceAreas: ServiceArea[]
  rating: number // 0-5, DEMO metric
  contactPhone: string
}

export interface DeliveryJob {
  id: string
  contractId?: string
  listingId?: string
  cropId: CropId
  quantityTonnes: number
  from: Place
  to: Place
  scheduledDate: string
  status: DeliveryJobStatus
  partnerId?: string
  fee: number
  commission: number
}
