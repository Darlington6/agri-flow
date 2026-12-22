import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type {
  Contract,
  DemandRequest,
  ProductionCycle,
  HarvestForecast,
  MarketplaceListing,
  ListingInterest,
  MarketOrder,
  ListingStatus,
  DeliveryJob,
  KycStatus,
  ContractPost,
  SupplyContract,
  TransportJob,
} from '@/types'
import {
  contracts as seedContracts,
  demandRequests as seedDemandRequests,
  productionCycles as seedProductionCycles,
  harvestForecasts as seedHarvestForecasts,
  marketplaceListings as seedListings,
  deliveryJobs as seedDeliveryJobs,
  cropById,
} from '@/data'
import { seedHarvestRecords, type DemoHarvestRecord } from '@/data/harvestRecords'
import { marketOrders as seedOrders } from '@/data/orders'
import { cancelOrder, listingAfter } from '@/lib/orders'
import { kgPerUnit, type NewHarvest } from '@/lib/harvests'
import { contractPosts as seedPosts, supplyContracts as seedSupplyContracts } from '@/data/supplyContracts'
import { closePost } from '@/lib/contracts'
import { seedTransportJobs } from '@/data/transportJobs'

// Everything a real backend would own once it exists: contract posts and
// contracts (lib/contracts.ts), demand requests, marketplace listings and
// orders, delivery jobs and harvest records. The earlier demo's contracts,
// production cycles and forecasts stay as sample history behind the charts.
// Kept in memory only (resets on reload) — matches how the rest of this
// prototype behaves (see NewDemandRequestModal's pre-existing pattern).

function today() {
  return new Date().toISOString().slice(0, 10)
}

interface PlatformDataValue {
  /** The earlier demo's contracts, behind the dashboard's charts. */
  contracts: Contract[]
  /** Posts to buy and to sell under contract (lib/contracts.ts). */
  contractPosts: ContractPost[]
  /** One-to-one contracts and the offers that lead to them. */
  supplyContracts: SupplyContract[]
  /** The job board: transport for contracts and orders (lib/transport.ts). */
  transportJobs: TransportJob[]
  demandRequests: DemandRequest[]
  productionCycles: ProductionCycle[]
  harvestForecasts: HarvestForecast[]
  listings: MarketplaceListing[]
  /** People who said they'd like a listing, newest first. */
  interests: ListingInterest[]
  orders: MarketOrder[]
  /** The earlier demo's delivery jobs, behind the finance and executive figures. */
  deliveryJobs: DeliveryJob[]
  kycOverrides: Record<string, KycStatus>
  harvestRecords: DemoHarvestRecord[]

  setKycStatus: (entityId: string, status: KycStatus) => void
  createListing: (listing: MarketplaceListing) => void
  setListingStatus: (listingId: string, status: ListingStatus) => void
  expressInterest: (interest: ListingInterest) => void
  updateListing: (listing: MarketplaceListing) => void
  removeListing: (listingId: string) => void
  /** A new order (see lib/orders.ts placeOrder). */
  addOrder: (order: MarketOrder) => void
  /** An order after a step (accept, counter…); the listing's quantity follows. */
  updateOrder: (order: MarketOrder) => void
  /** Records a harvest for a farmer, as them or as their cooperative. */
  recordHarvest: (farmerId: string, harvest: NewHarvest, recordedByFarmer: boolean) => void
  removeHarvest: (id: number) => void
  addContractPost: (post: ContractPost) => void
  /** Closes a post; offers still waiting on it are declined. */
  closeContractPost: (postId: string) => void
  /** A new offer (see lib/contracts.ts makeOffer). */
  addSupplyContract: (contract: SupplyContract) => void
  /** A contract after a step (accept, sign, deliver…). */
  updateSupplyContract: (contract: SupplyContract) => void
  addTransportJob: (job: TransportJob) => void
  /** A job after a step (book, give back, picked up…). */
  updateTransportJob: (job: TransportJob) => void
}

const PlatformDataContext = createContext<PlatformDataValue | null>(null)

export function PlatformDataProvider({ children }: { children: ReactNode }) {
  const [contracts] = useState<Contract[]>(seedContracts)
  const [contractPosts, setContractPosts] = useState<ContractPost[]>(seedPosts)
  const [supplyContracts, setSupplyContracts] = useState<SupplyContract[]>(seedSupplyContracts)
  const [transportJobs, setTransportJobs] = useState<TransportJob[]>(seedTransportJobs)
  const [demandRequests] = useState<DemandRequest[]>(seedDemandRequests)
  const [productionCycles] = useState<ProductionCycle[]>(seedProductionCycles)
  const [harvestForecasts] = useState<HarvestForecast[]>(seedHarvestForecasts)
  const [listings, setListings] = useState<MarketplaceListing[]>(seedListings)
  const [interests, setInterests] = useState<ListingInterest[]>([])
  const [orders, setOrders] = useState<MarketOrder[]>(seedOrders)
  const [deliveryJobs] = useState<DeliveryJob[]>(seedDeliveryJobs)
  const [kycOverrides, setKycOverrides] = useState<Record<string, KycStatus>>({})
  const [harvestRecords, setHarvestRecords] = useState<DemoHarvestRecord[]>(seedHarvestRecords)

  const recordHarvest = useCallback((farmerId: string, harvest: NewHarvest, recordedByFarmer: boolean) => {
    setHarvestRecords((prev) => [
      {
        ...harvest,
        id: Math.max(0, ...prev.map((h) => h.id)) + 1,
        farmerId,
        crop_label: cropById(harvest.crop)?.name ?? harvest.crop,
        kg_per_unit: String(kgPerUnit(harvest.unit, harvest.kg_per_unit) ?? 1),
        quantity_kg: (Number(harvest.quantity) * (kgPerUnit(harvest.unit, harvest.kg_per_unit) ?? 1)).toFixed(2),
        recorded_by_farmer: recordedByFarmer,
        created_at: today(),
      },
      ...prev,
    ])
  }, [])

  const removeHarvest = useCallback((id: number) => {
    setHarvestRecords((prev) => prev.filter((h) => h.id !== id))
  }, [])

  const setKycStatus = useCallback((entityId: string, status: KycStatus) => {
    setKycOverrides((prev) => ({ ...prev, [entityId]: status }))
  }, [])

  const createListing = useCallback((listing: MarketplaceListing) => {
    setListings((prev) => [listing, ...prev])
  }, [])

  const setListingStatus = useCallback((listingId: string, status: ListingStatus) => {
    setListings((prev) => prev.map((l) => (l.id === listingId ? { ...l, status } : l)))
  }, [])

  const expressInterest = useCallback((interest: ListingInterest) => {
    setInterests((prev) => [interest, ...prev])
  }, [])

  const updateListing = useCallback((listing: MarketplaceListing) => {
    setListings((prev) => prev.map((l) => (l.id === listing.id ? listing : l)))
  }, [])

  const removeListing = useCallback((listingId: string) => {
    setListings((prev) => prev.filter((l) => l.id !== listingId))
    setInterests((prev) => prev.filter((i) => i.listingId !== listingId))
    // Orders not yet accepted end with it; accepted ones keep their copy of it.
    const now = new Date().toISOString()
    setOrders((prev) =>
      prev.map((o) =>
        o.listingId === listingId && (o.status === 'Placed' || o.status === 'Countered')
          ? cancelOrder(o, 'seller', now, 'The listing was taken down.')
          : o,
      ),
    )
  }, [])

  const addOrder = useCallback((order: MarketOrder) => {
    setOrders((prev) => [order, ...prev])
  }, [])

  const updateOrder = useCallback(
    (next: MarketOrder) => {
      const before = orders.find((o) => o.id === next.id)
      if (!before) return
      setOrders((prev) => prev.map((o) => (o.id === next.id ? next : o)))
      setListings((prev) => prev.map((l) => listingAfter(l, before, next)))
    },
    [orders],
  )

  const addContractPost = useCallback((post: ContractPost) => {
    setContractPosts((prev) => [post, ...prev])
  }, [])

  const closeContractPost = useCallback(
    (postId: string) => {
      const post = contractPosts.find((p) => p.id === postId)
      if (!post) return
      const next = closePost(post, supplyContracts, new Date().toISOString())
      setContractPosts((prev) => prev.map((p) => (p.id === postId ? next.post : p)))
      setSupplyContracts(next.contracts)
    },
    [contractPosts, supplyContracts],
  )

  const addSupplyContract = useCallback((contract: SupplyContract) => {
    setSupplyContracts((prev) => [contract, ...prev])
  }, [])

  const updateSupplyContract = useCallback((contract: SupplyContract) => {
    setSupplyContracts((prev) => prev.map((c) => (c.id === contract.id ? contract : c)))
  }, [])

  const addTransportJob = useCallback((job: TransportJob) => {
    setTransportJobs((prev) => [job, ...prev])
  }, [])

  const updateTransportJob = useCallback((job: TransportJob) => {
    setTransportJobs((prev) => prev.map((j) => (j.id === job.id ? job : j)))
  }, [])

  const value = useMemo<PlatformDataValue>(
    () => ({
      contracts,
      contractPosts,
      supplyContracts,
      transportJobs,
      demandRequests,
      productionCycles,
      harvestForecasts,
      listings,
      interests,
      orders,
      deliveryJobs,
      kycOverrides,
      harvestRecords,
      setKycStatus,
      createListing,
      setListingStatus,
      expressInterest,
      updateListing,
      removeListing,
      addOrder,
      updateOrder,
      recordHarvest,
      removeHarvest,
      addContractPost,
      closeContractPost,
      addSupplyContract,
      updateSupplyContract,
      addTransportJob,
      updateTransportJob,
    }),
    [
      contracts,
      contractPosts,
      supplyContracts,
      transportJobs,
      demandRequests,
      productionCycles,
      harvestForecasts,
      listings,
      interests,
      orders,
      deliveryJobs,
      kycOverrides,
      harvestRecords,
      setKycStatus,
      createListing,
      setListingStatus,
      expressInterest,
      updateListing,
      removeListing,
      addOrder,
      updateOrder,
      recordHarvest,
      removeHarvest,
      addContractPost,
      closeContractPost,
      addSupplyContract,
      updateSupplyContract,
      addTransportJob,
      updateTransportJob,
    ],
  )

  return <PlatformDataContext.Provider value={value}>{children}</PlatformDataContext.Provider>
}

export function usePlatformData() {
  const ctx = useContext(PlatformDataContext)
  if (!ctx) throw new Error('usePlatformData must be used within PlatformDataProvider')
  return ctx
}

export function resolveKycStatus(
  baseStatus: KycStatus,
  entityId: string,
  overrides: Record<string, KycStatus>,
): KycStatus {
  return overrides[entityId] ?? baseStatus
}
