import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { LayoutGrid, Plus, Search, SlidersHorizontal, Store } from 'lucide-react'
import { buttonClasses, EmptyState, inputClass, PageHeader } from '@/components/ui'
import { ListingCard } from '@/components/marketplace/ListingCard'
import { useSession } from '@/context/SessionContext'
import { usePlatformData } from '@/context/PlatformDataContext'
import {
  canSell,
  CATEGORIES,
  filterListings,
  matchesExceptCategory,
  NO_FILTERS,
  SORTS,
  type ListingFilters,
  type SortKey,
} from '@/lib/marketplace'
import { cropLabel, MARKET_OPTIONS as OPTIONS, sellerOf } from '@/lib/marketplaceDemo'
import type { DemoRegion, ListingCategory } from '@/types'

export function MarketplacePage() {
  const { session } = useSession()
  const { listings } = usePlatformData()
  const [filters, setFilters] = useState<ListingFilters>(NO_FILTERS)
  const [mine, setMine] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const seller = sellerOf(session)
  const selling = canSell(session?.role) && seller !== null

  const sellerId = mine && seller ? seller.id : undefined
  const scoped = useMemo<ListingFilters>(() => ({ ...filters, sellerId }), [filters, sellerId])
  const shown = useMemo(() => filterListings(listings, scoped, cropLabel), [listings, scoped])
  const countFor = (key: ListingCategory | 'all') =>
    listings.filter((l) => (key === 'all' || l.category === key) && matchesExceptCategory(l, scoped, cropLabel)).length

  const set = <K extends keyof ListingFilters>(key: K, value: ListingFilters[K]) =>
    setFilters((prev) => ({ ...prev, [key]: value }))
  const filtered = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS) || mine
  // Shown on the Filters button, so folded-away filters aren't forgotten.
  const activeFilters = [
    filters.crop,
    filters.region,
    filters.sort !== NO_FILTERS.sort,
    filters.includeSold,
    mine,
  ].filter(Boolean).length
  // Clears what the Filters panel sets; the search and category stay.
  const clearPanel = () => {
    setFilters((prev) => ({ ...NO_FILTERS, search: prev.search, category: prev.category }))
    setMine(false)
  }
  const active = CATEGORIES.find((c) => c.key === filters.category)
  const tabs: { key: ListingCategory | 'all'; label: string; icon: typeof Store }[] = [
    { key: 'all', label: 'All', icon: LayoutGrid },
    ...CATEGORIES,
  ]

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Marketplace"
        subtitle="Produce, farm inputs, equipment and farm residue that’s ready now, for sale across the network."
        actions={
          selling ? (
            <Link to="/marketplace/new" className={buttonClasses('primary')}>
              <Plus className="h-4 w-4" aria-hidden />
              New listing
            </Link>
          ) : undefined
        }
      />
      {seller && seller.kind !== 'staff' && (
        <p className="-mt-3 text-sm text-ink-600">
          Selling a future harvest?{' '}
          <Link to="/contracts/posts/new?side=sell" className="font-medium text-primary-700 hover:underline">
            Post it as a contract
          </Link>
          , and let buyers commit before it’s ready.
        </p>
      )}

      {/* Search, categories and filters stay at the top while the list scrolls;
          the filters fold away so the bar stays short on a phone. */}
      <div className="sticky top-0 z-20 -mx-4 -mt-3 flex flex-col gap-3 border-b border-ink-200 bg-ink-50/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-400"
              aria-hidden
            />
            <input
              type="search"
              className={`${inputClass} pl-9`}
              placeholder="Search potatoes, fertiliser, Kayonza…"
              aria-label="Search the marketplace"
              value={filters.search}
              onChange={(e) => set('search', e.target.value)}
            />
          </div>
          <button
            type="button"
            aria-expanded={showFilters}
            aria-controls="market-filters"
            aria-label={activeFilters ? `Filters, ${activeFilters} on` : 'Filters'}
            onClick={() => setShowFilters((v) => !v)}
            className={`${buttonClasses('outline')} shrink-0`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden />
            Filters
            {activeFilters > 0 && (
              <span aria-hidden className="rounded-full bg-primary-600 px-1.5 text-xs text-white">
                {activeFilters}
              </span>
            )}
          </button>
        </div>

        {/* Scrolls sideways on a phone instead of wrapping into a tall block. */}
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div className="flex w-max gap-2 sm:w-auto sm:flex-wrap" role="group" aria-label="Category">
            {tabs.map((c) => (
              <button
                key={c.key}
                type="button"
                aria-pressed={filters.category === c.key}
                onClick={() => set('category', c.key)}
                className={`flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors ${
                  filters.category === c.key
                    ? 'border-primary-300 bg-primary-50 text-primary-800'
                    : 'border-ink-200 text-ink-600 hover:bg-ink-50'
                }`}
              >
                <c.icon className="h-4 w-4" aria-hidden />
                {c.label}
                <span className="text-xs text-ink-500">{countFor(c.key)}</span>
              </button>
            ))}
          </div>
        </div>

        {showFilters && (
          <div id="market-filters" className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">
            <select
              className={`${inputClass} sm:w-44`}
              aria-label="Crop"
              value={filters.crop}
              onChange={(e) => set('crop', e.target.value)}
            >
              <option value="">All crops</option>
              {OPTIONS.crops.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <select
              className={`${inputClass} sm:w-48`}
              aria-label="Province"
              value={filters.region}
              onChange={(e) => set('region', e.target.value as DemoRegion | '')}
            >
              <option value="">All provinces</option>
              {OPTIONS.regions?.map((r) => (
                <option key={r.name} value={r.name}>
                  {r.name}
                </option>
              ))}
            </select>
            <select
              className={`${inputClass} col-span-2 sm:w-48`}
              aria-label="Sort"
              value={filters.sort}
              onChange={(e) => set('sort', e.target.value as SortKey)}
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <label className="flex min-h-11 items-center gap-2 text-sm text-ink-700">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary-600"
                checked={filters.includeSold}
                onChange={(e) => set('includeSold', e.target.checked)}
              />
              Show sold
            </label>
            {selling && (
              <label className="flex min-h-11 items-center gap-2 text-sm text-ink-700">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary-600"
                  checked={mine}
                  onChange={(e) => setMine(e.target.checked)}
                />
                My listings
              </label>
            )}
            {activeFilters > 0 && (
              <button
                type="button"
                className={`${buttonClasses('ghost', 'sm')} col-span-2 justify-self-start sm:ml-auto`}
                onClick={clearPanel}
              >
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>
      {active && <p className="-mt-3 text-xs text-ink-600">{active.blurb}</p>}

      <p className="-mt-2 text-sm text-ink-600" aria-live="polite">
        {shown.length === 1 ? '1 listing' : `${shown.length} listings`}
      </p>

      {shown.length ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((l) => (
            <ListingCard key={l.id} listing={l} cropLabel={cropLabel} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Store}
          title={filtered ? 'Nothing matches' : 'No listings yet'}
          description={
            filtered
              ? 'Try another category, crop or province, or clear the search.'
              : 'Listings from farmers and cooperatives show up here.'
          }
          action={
            filtered ? (
              <button
                type="button"
                className={buttonClasses('outline', 'sm')}
                onClick={() => {
                  setFilters(NO_FILTERS)
                  setMine(false)
                }}
              >
                Clear filters
              </button>
            ) : undefined
          }
        />
      )}
    </div>
  )
}
