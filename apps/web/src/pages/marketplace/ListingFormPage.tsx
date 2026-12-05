import { useMemo, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Button, buttonClasses, Card, Field, inputClass, PageHeader } from '@/components/ui'
import { MediaPicker, type PickedMedia } from '@/components/marketplace/MediaPicker'
import { useSession } from '@/context/SessionContext'
import { usePlatformData } from '@/context/PlatformDataContext'
import { farmerGroupById } from '@/data/cooperatives'
import { describeQuantity as describeHarvest, gradeLabel } from '@/lib/harvests'
import { DEMO_MARKET } from '@/lib/market'
import { canSell, CATEGORIES, UNITS } from '@/lib/marketplace'
import { districtsOf, MARKET_OPTIONS, sellerOf } from '@/lib/marketplaceDemo'
import { formatDate } from '@/lib/date'
import type { DemoRegion, ListingCategory, ListingUnit, MarketplaceListing } from '@/types'

// Which units make sense for each kind of listing.
const UNITS_FOR: Record<ListingCategory, ListingUnit[]> = {
  produce: ['kg', 'tonne', 'bag', 'crate'],
  inputs: ['kg', 'bag', 'litre', 'piece'],
  equipment: ['piece'],
  residue: ['kg', 'tonne', 'bag'],
  other: ['kg', 'tonne', 'bag', 'crate', 'litre', 'piece'],
}

export function NewListingPage() {
  return <ListingForm />
}

/** Editing a listing: only its seller (or staff) can. */
export function EditListingPage() {
  const { id } = useParams()
  const { session } = useSession()
  const { listings } = usePlatformData()
  const listing = listings.find((l) => l.id === id)
  const seller = sellerOf(session)
  if (!listing || !seller || (seller.id !== listing.sellerId && seller.kind !== 'staff')) {
    return <Navigate to={listing ? `/marketplace/${listing.id}` : '/marketplace'} replace />
  }
  return <ListingForm existing={listing} />
}

function ListingForm({ existing }: { existing?: MarketplaceListing }) {
  const { session } = useSession()
  const { createListing, updateListing, harvestRecords } = usePlatformData()
  const navigate = useNavigate()
  const seller = sellerOf(session)

  const [category, setCategory] = useState<ListingCategory>(existing?.category ?? 'produce')
  const [otherKind, setOtherKind] = useState(existing?.otherKind ?? '')
  const [harvestId, setHarvestId] = useState('')
  const [cropId, setCropId] = useState(existing?.cropId ?? '')
  const [grade, setGrade] = useState<'' | 'A' | 'B' | 'C'>(existing?.grade ?? '')
  const [title, setTitle] = useState(existing?.title ?? '')
  const [description, setDescription] = useState(existing?.description ?? '')
  const [quantity, setQuantity] = useState(existing ? String(existing.quantity) : '')
  const [unit, setUnit] = useState<ListingUnit>(() =>
    !existing ? 'kg' : existing.unit === 'day' ? 'piece' : existing.unit,
  )
  const [price, setPrice] = useState(existing ? String(existing.pricePerUnit) : '')
  const [negotiable, setNegotiable] = useState(existing?.negotiable ?? false)
  const [forHire, setForHire] = useState(existing?.forHire ?? false)
  const [region, setRegion] = useState<DemoRegion | ''>(existing?.region ?? seller?.region ?? '')
  const [district, setDistrict] = useState(existing?.district ?? seller?.district ?? '')
  const [availableFrom, setAvailableFrom] = useState(existing?.availableFrom ?? '')
  const [media, setMedia] = useState<PickedMedia[]>(() => existing?.media.map((m) => ({ ...m, id: m.src })) ?? [])
  const [tried, setTried] = useState(false)

  // A farmer's own recorded harvests; a cooperative's members' harvests.
  const sellerId = seller?.id
  const sellerKind = seller?.kind
  const harvests = useMemo(() => {
    if (!sellerId) return []
    const whose =
      sellerKind === 'cooperative' ? new Set(farmerGroupById(sellerId)?.farmerIds ?? []) : new Set([sellerId])
    return harvestRecords.filter((h) => whose.has(h.farmerId)).slice(0, 12)
  }, [harvestRecords, sellerId, sellerKind])

  if (!seller || !canSell(session?.role)) return <Navigate to="/marketplace" replace />

  const units = UNITS_FOR[category]
  const priceUnit: ListingUnit = category === 'equipment' && forHire ? 'day' : unit
  const missing = {
    title: !title.trim(),
    otherKind: category === 'other' && !otherKind.trim(),
    quantity: !(Number(quantity) > 0),
    price: !(Number(price) > 0),
    place: !region || !district,
  }
  const invalid = Object.values(missing).some(Boolean)

  function chooseCategory(next: ListingCategory) {
    setCategory(next)
    if (!UNITS_FOR[next].includes(unit)) setUnit(UNITS_FOR[next][0])
    if (next !== 'produce') {
      setHarvestId('')
      setGrade('')
    }
    if (next !== 'equipment') setForHire(false)
  }

  function fromHarvest(id: string) {
    setHarvestId(id)
    const h = harvests.find((x) => String(x.id) === id)
    if (!h) return
    setCropId(h.crop)
    setGrade(h.grade)
    setQuantity(h.quantity)
    setUnit(h.unit === 'tonne' || h.unit === 'bag' || h.unit === 'crate' ? h.unit : 'kg')
    if (!title.trim()) setTitle(`${h.crop_label}${h.grade ? `, grade ${h.grade}` : ''}: ${describeHarvest(h)}`)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    setTried(true)
    if (invalid || !seller) return
    const listing: MarketplaceListing = {
      id: existing?.id ?? `ML-${Date.now()}`,
      category,
      otherKind: category === 'other' ? otherKind.trim() : undefined,
      title: title.trim(),
      description: description.trim(),
      // Staff editing someone's listing don't take it over.
      sellerId: existing?.sellerId ?? seller.id,
      sellerName: existing?.sellerName ?? seller.name,
      sellerKind: existing?.sellerKind ?? seller.kind,
      cropId: cropId || undefined,
      grade: category === 'produce' && grade ? grade : undefined,
      quantity: Number(quantity),
      unit: priceUnit,
      pricePerUnit: Number(price),
      currency: DEMO_MARKET.currency,
      negotiable,
      forHire: category === 'equipment' ? forHire : undefined,
      region: region as DemoRegion,
      district,
      availableFrom: availableFrom || undefined,
      media: media.map(({ id: _id, ...m }) => ({ ...m, alt: m.alt || title.trim() })),
      status: existing?.status ?? 'Available',
      postedAt: existing?.postedAt ?? new Date().toISOString().slice(0, 10),
    }
    if (existing) updateListing(listing)
    else createListing(listing)
    navigate(`/marketplace/${listing.id}`)
  }

  const one = UNITS.find((u) => u.value === priceUnit)!.one

  return (
    <div className="flex flex-col gap-6">
      <Link
        to={existing ? `/marketplace/${existing.id}` : '/marketplace'}
        className={`${buttonClasses('ghost', 'md')} self-start`}
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {existing ? 'Back to the listing' : 'Marketplace'}
      </Link>
      <PageHeader
        title={existing ? 'Edit listing' : 'New listing'}
        subtitle={
          existing
            ? 'Changes show straight away, to everyone.'
            : `Selling as ${seller.name}. Everyone on AgriFlow can see it.`
        }
      />

      <form onSubmit={submit} noValidate className="grid max-w-3xl gap-6">
        <Card>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-3 font-display text-sm font-semibold text-ink-900">What are you selling?</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {CATEGORIES.map((c) => (
                <label
                  key={c.key}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-ink-200 px-3 py-2.5 text-sm text-ink-800 has-[:checked]:border-primary-500 has-[:checked]:bg-primary-50"
                >
                  <input
                    type="radio"
                    name="category"
                    className="sr-only"
                    checked={category === c.key}
                    onChange={() => chooseCategory(c.key)}
                  />
                  <c.icon className="h-4 w-4 shrink-0 text-primary-700" aria-hidden />
                  {c.label}
                </label>
              ))}
            </div>
            <p className="text-xs text-ink-600">{CATEGORIES.find((c) => c.key === category)!.blurb}</p>

            {category === 'other' && (
              <>
                <Field label="What is it?">
                  <input
                    className={inputClass}
                    maxLength={60}
                    value={otherKind}
                    aria-invalid={tried && missing.otherKind}
                    onChange={(e) => setOtherKind(e.target.value)}
                    placeholder="e.g. Honey, animal feed, sacks"
                  />
                </Field>
                {tried && missing.otherKind && (
                  <p className="-mt-2 text-xs text-status-risk-text">Say what you’re selling.</p>
                )}
              </>
            )}

            {category === 'produce' && harvests.length > 0 && (
              <Field label="Start from a harvest you recorded (optional)">
                <select className={inputClass} value={harvestId} onChange={(e) => fromHarvest(e.target.value)}>
                  <option value="">Choose a harvest…</option>
                  {harvests.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.crop_label}, {describeHarvest(h)}
                      {h.grade ? `, ${gradeLabel(h.grade)}` : ''} ({formatDate(h.harvested_on)})
                    </option>
                  ))}
                </select>
              </Field>
            )}

            {category === 'equipment' && (
              <div className="flex gap-2" role="radiogroup" aria-label="Sell or hire out">
                {[
                  { hire: false, label: 'For sale' },
                  { hire: true, label: 'For hire, by the day' },
                ].map((o) => (
                  <label
                    key={o.label}
                    className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl border border-ink-200 px-3 text-sm text-ink-800 has-[:checked]:border-primary-500 has-[:checked]:bg-primary-50"
                  >
                    <input
                      type="radio"
                      name="hire"
                      className="sr-only"
                      checked={forHire === o.hire}
                      onChange={() => setForHire(o.hire)}
                    />
                    {o.label}
                  </label>
                ))}
              </div>
            )}
          </fieldset>
        </Card>

        <Card>
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-sm font-semibold text-ink-900">Photos and video</h2>
            <MediaPicker value={media} onChange={setMedia} describe={title.trim()} />
          </div>
        </Card>

        <Card>
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-sm font-semibold text-ink-900">Details</h2>
            <Field label="Title">
              <input
                className={inputClass}
                maxLength={120}
                value={title}
                aria-invalid={tried && missing.title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Irish potatoes, grade A: 1.2 tonnes"
              />
            </Field>
            {tried && missing.title && <p className="-mt-3 text-xs text-status-risk-text">Give it a title.</p>}
            {category !== 'equipment' && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={category === 'produce' || category === 'residue' ? 'Crop' : 'For which crop (optional)'}>
                  <select className={inputClass} value={cropId} onChange={(e) => setCropId(e.target.value)}>
                    <option value="">{category === 'produce' ? 'Choose…' : 'Any or none'}</option>
                    {MARKET_OPTIONS.crops.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </Field>
                {category === 'produce' && (
                  <Field label="Grade (optional)">
                    <select
                      className={inputClass}
                      value={grade}
                      onChange={(e) => setGrade(e.target.value as '' | 'A' | 'B' | 'C')}
                    >
                      <option value="">Not graded</option>
                      <option value="A">Grade A</option>
                      <option value="B">Grade B</option>
                      <option value="C">Grade C</option>
                    </select>
                  </Field>
                )}
              </div>
            )}
            <Field label="Description">
              <textarea
                className={inputClass}
                rows={4}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Quality, how it’s packed, collection or delivery, anything a buyer should know."
              />
            </Field>
          </div>
        </Card>

        <Card>
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-sm font-semibold text-ink-900">Quantity and price</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={category === 'equipment' ? (forHire ? 'How many to hire out' : 'How many') : 'Quantity'}>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  className={inputClass}
                  value={quantity}
                  aria-invalid={tried && missing.quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </Field>
              {category !== 'equipment' && (
                <Field label="Unit">
                  <select className={inputClass} value={unit} onChange={(e) => setUnit(e.target.value as ListingUnit)}>
                    {units.map((u) => (
                      <option key={u} value={u}>
                        {UNITS.find((x) => x.value === u)!.label}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label={`Price per ${one} (${DEMO_MARKET.currency})`}>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  className={inputClass}
                  value={price}
                  aria-invalid={tried && missing.price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </Field>
            </div>
            {tried && (missing.quantity || missing.price) && (
              <p className="-mt-2 text-xs text-status-risk-text">Enter how much there is and the price.</p>
            )}
            <label className="flex min-h-11 items-center gap-2 text-sm text-ink-700">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary-600"
                checked={negotiable}
                onChange={(e) => setNegotiable(e.target.checked)}
              />
              The price is negotiable
            </label>
          </div>
        </Card>

        <Card>
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-sm font-semibold text-ink-900">Where and when</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Province">
                <select
                  className={inputClass}
                  value={region}
                  onChange={(e) => {
                    setRegion(e.target.value as DemoRegion)
                    setDistrict('')
                  }}
                >
                  <option value="">Choose…</option>
                  {MARKET_OPTIONS.regions?.map((r) => (
                    <option key={r.name} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="District">
                <select
                  className={inputClass}
                  value={district}
                  disabled={!region}
                  aria-invalid={tried && missing.place}
                  onChange={(e) => setDistrict(e.target.value)}
                >
                  <option value="">Choose…</option>
                  {districtsOf(region).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Available from (optional)">
                <input
                  type="date"
                  className={inputClass}
                  value={availableFrom}
                  onChange={(e) => setAvailableFrom(e.target.value)}
                />
              </Field>
            </div>
            {tried && missing.place && (
              <p className="-mt-2 text-xs text-status-risk-text">Choose the province and district.</p>
            )}
          </div>
        </Card>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Link to={existing ? `/marketplace/${existing.id}` : '/marketplace'} className={buttonClasses('outline')}>
            Cancel
          </Link>
          <Button type="submit">{existing ? 'Save changes' : 'Post listing'}</Button>
        </div>
      </form>
    </div>
  )
}
