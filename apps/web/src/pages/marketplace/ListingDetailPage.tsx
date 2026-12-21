import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  MapPin,
  Pencil,
  PlayCircle,
  ShoppingBasket,
  Store,
  Trash2,
  UsersRound,
} from 'lucide-react'
import { Badge, Button, buttonClasses, Card, EmptyState, Field, inputClass } from '@/components/ui'
import { MediaFrame } from '@/components/marketplace/ListingCard'
import { useSession } from '@/context/SessionContext'
import { usePlatformData } from '@/context/PlatformDataContext'
import { formatDate } from '@/lib/date'
import { categoryOf, describePrice, describeQuantity, STATUS_TONE, UNITS } from '@/lib/marketplace'
import { formatMoneyFull } from '@/lib/format'
import {
  buyerOf,
  describeTerms,
  HANDOVERS,
  isOpen,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_TONE,
  orderTotal,
  placeOrder,
  turnOf,
} from '@/lib/orders'
import { cropLabel, sellerOf } from '@/lib/marketplaceDemo'
import type { ListingStatus, MarketplaceListing, OrderHandover } from '@/types'

const SELLER_KIND = { farmer: 'Farmer', cooperative: 'Cooperative', staff: 'AgriFlow' } as const

export function ListingDetailPage() {
  const { id } = useParams()
  const { listings } = usePlatformData()
  const listing = listings.find((l) => l.id === id)

  return (
    <div className="flex flex-col gap-6">
      <Link to="/marketplace" className={`${buttonClasses('ghost', 'md')} self-start`}>
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Marketplace
      </Link>
      {listing ? (
        <Listing listing={listing} />
      ) : (
        <EmptyState
          icon={Store}
          title="This listing isn’t here"
          description="It may have been taken down. Have a look at what else is for sale."
        />
      )}
    </div>
  )
}

function Listing({ listing }: { listing: MarketplaceListing }) {
  const { session } = useSession()
  const { interests, orders, setListingStatus, removeListing } = usePlatformData()
  const navigate = useNavigate()
  const seller = sellerOf(session)
  const own = seller !== null && (seller.id === listing.sellerId || seller.kind === 'staff')
  const theirs = interests.filter((i) => i.listingId === listing.id)
  const listingOrders = orders.filter((o) => o.listingId === listing.id)

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Gallery listing={listing} />

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONE[listing.status]}>{listing.status}</Badge>
            <Badge tone="neutral">{categoryOf(listing.category).label}</Badge>
            {listing.otherKind && <Badge tone="neutral">{listing.otherKind}</Badge>}
            {listing.forHire && <Badge tone="info">For hire</Badge>}
          </div>
          <h1 className="font-display text-xl font-semibold text-ink-900 sm:text-2xl">{listing.title}</h1>
          <p className="text-2xl font-semibold text-ink-900">
            {describePrice(listing)}
            {listing.negotiable && <span className="ml-2 text-sm font-normal text-ink-500">Negotiable</span>}
          </p>
        </div>

        <Card>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {listing.cropId && (
              <>
                <dt className="text-ink-500">Crop</dt>
                <dd className="text-ink-800">{cropLabel(listing.cropId)}</dd>
              </>
            )}
            {listing.grade && (
              <>
                <dt className="text-ink-500">Grade</dt>
                <dd className="text-ink-800">Grade {listing.grade}</dd>
              </>
            )}
            <dt className="text-ink-500">{listing.forHire ? 'To hire' : 'Available'}</dt>
            <dd className="text-ink-800">
              {describeQuantity(listing.quantity, listing.forHire ? 'piece' : listing.unit)}
              {listing.availableFrom && ` from ${formatDate(listing.availableFrom)}`}
            </dd>
            <dt className="text-ink-500">Where</dt>
            <dd className="flex items-center gap-1 text-ink-800">
              <MapPin className="h-3.5 w-3.5 text-ink-500" aria-hidden />
              {listing.district}, {listing.region}
            </dd>
            <dt className="text-ink-500">Posted</dt>
            <dd className="text-ink-800">{formatDate(listing.postedAt)}</dd>
          </dl>
          <p className="mt-4 text-sm whitespace-pre-line text-ink-700">{listing.description}</p>
        </Card>

        <Card>
          <p className="text-xs font-medium text-ink-500">{SELLER_KIND[listing.sellerKind]}</p>
          <p className="font-medium text-ink-900">{listing.sellerName}</p>
        </Card>

        {own ? (
          <SellerControls
            listing={listing}
            interests={theirs.length}
            orders={listingOrders.filter(isOpen).length}
            onStatus={(status) => setListingStatus(listing.id, status)}
            onDelete={() => {
              removeListing(listing.id)
              navigate('/marketplace', { replace: true })
            }}
          />
        ) : listing.status === 'Sold' ? (
          <p className="text-sm text-ink-600">This has been sold.</p>
        ) : (
          <BuyPanel listing={listing} />
        )}

        {own && <ListingOrders orders={listingOrders} />}

        {own && (
          <Card>
            <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink-900">
              <UsersRound className="h-4 w-4" aria-hidden />
              Interested ({theirs.length})
            </h2>
            {theirs.length ? (
              <ul className="mt-3 flex flex-col divide-y divide-ink-100">
                {theirs.map((i) => (
                  <li key={i.id} className="py-3 text-sm">
                    <p className="font-medium text-ink-900">
                      {i.name} <span className="font-normal text-ink-500">· {i.role}</span>
                    </p>
                    {i.quantity !== undefined && (
                      <p className="text-ink-700">
                        Would like {describeQuantity(i.quantity, listing.forHire ? 'piece' : listing.unit)}
                      </p>
                    )}
                    {i.message && <p className="mt-1 text-ink-600">“{i.message}”</p>}
                    <p className="mt-1 text-xs text-ink-500">{formatDate(i.createdAt)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-600">Nobody yet. You’ll see them here, with their message.</p>
            )}
          </Card>
        )}
      </div>
    </div>
  )
}

function Gallery({ listing }: { listing: MarketplaceListing }) {
  const [shown, setShown] = useState(0)
  const media = listing.media
  const current = media[Math.min(shown, Math.max(media.length - 1, 0))]

  return (
    <div className="flex flex-col gap-3">
      <div className="aspect-[4/3] overflow-hidden rounded-2xl border border-ink-200">
        <MediaFrame
          key={current?.src ?? 'none'}
          item={current}
          category={listing.category}
          sizes="(min-width: 1024px) 60vw, 100vw"
          eager
          controls
        />
      </div>
      {media.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Photos and video">
          {media.map((m, index) => (
            <button
              key={m.src}
              type="button"
              onClick={() => setShown(index)}
              aria-label={`${m.kind === 'video' ? 'Video' : 'Photo'} ${index + 1} of ${media.length}`}
              aria-pressed={index === shown}
              className={`relative h-16 w-20 shrink-0 overflow-hidden rounded-lg border-2 ${
                index === shown ? 'border-primary-500' : 'border-transparent opacity-80 hover:opacity-100'
              }`}
            >
              <MediaFrame item={m} category={listing.category} sizes="80px" />
              {m.kind === 'video' && (
                <PlayCircle className="absolute inset-0 m-auto h-6 w-6 text-white drop-shadow" aria-hidden />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function SellerControls({
  listing,
  interests,
  orders,
  onStatus,
  onDelete,
}: {
  listing: MarketplaceListing
  interests: number
  orders: number
  onStatus: (status: ListingStatus) => void
  onDelete: () => void
}) {
  const [deleting, setDeleting] = useState(false)
  const next: { status: ListingStatus; label: string }[] = (
    [
      { status: 'Available', label: 'Mark available' },
      { status: 'Reserved', label: 'Mark reserved' },
      { status: 'Sold', label: 'Mark sold' },
    ] as const
  ).filter((s) => s.status !== listing.status)
  return (
    <Card>
      <p className="text-sm text-ink-700">
        Your listing: {orders === 1 ? '1 open order' : `${orders} open orders`}, and{' '}
        {interests === 1 ? '1 person' : `${interests} people`} interested.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link to={`/marketplace/${listing.id}/edit`} className={buttonClasses('primary', 'sm')}>
          <Pencil className="h-3.5 w-3.5" aria-hidden />
          Edit
        </Link>
        {next.map((s) => (
          <Button key={s.status} size="sm" variant="outline" onClick={() => onStatus(s.status)}>
            {s.label}
          </Button>
        ))}
        {!deleting && (
          <Button size="sm" variant="ghost" onClick={() => setDeleting(true)}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden />
            Delete
          </Button>
        )}
      </div>
      {deleting && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-status-risk-bg p-3" role="alert">
          <p className="text-sm text-status-risk-text">
            Delete this listing? Everyone interested loses it too. This can’t be undone.
          </p>
          <div className="flex gap-2">
            <Button size="sm" onClick={onDelete}>
              Delete it
            </Button>
            <Button size="sm" variant="outline" onClick={() => setDeleting(false)}>
              Keep it
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}

function InterestForm({ listing }: { listing: MarketplaceListing }) {
  const { session } = useSession()
  const { interests, expressInterest } = usePlatformData()
  const [quantity, setQuantity] = useState('')
  const [message, setMessage] = useState('')
  const sent = interests.some((i) => i.listingId === listing.id && i.name === session?.name)

  if (sent) {
    return (
      <p className="flex items-center gap-2 rounded-xl bg-status-good-bg p-3 text-sm text-status-good-text">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
        Sent. {listing.sellerName} will see your message and get back to you.
      </p>
    )
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const amount = Number(quantity)
    expressInterest({
      id: `MI-${Date.now()}`,
      listingId: listing.id,
      name: session?.name ?? 'Someone',
      role: session?.role ?? 'Buyer',
      quantity: quantity && amount > 0 ? amount : undefined,
      message: message.trim(),
      createdAt: new Date().toISOString().slice(0, 10),
    })
  }

  const unit = listing.forHire ? 'piece' : listing.unit
  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <h2 className="font-display text-sm font-semibold text-ink-900">Interested?</h2>
        <Field label={`How much would you like? (${describeQuantity(2, unit).replace(/^2 /, '')}, optional)`}>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            max={listing.quantity}
            step="any"
            className={inputClass}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </Field>
        <Field label="Message to the seller (optional)">
          <textarea
            className={inputClass}
            rows={3}
            maxLength={500}
            placeholder="When you’d collect, or a question about quality…"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </Field>
        <Button type="submit">I’m interested</Button>
      </form>
    </Card>
  )
}

function ListingOrders({ orders }: { orders: ReturnType<typeof usePlatformData>['orders'] }) {
  return (
    <Card>
      <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink-900">
        <ShoppingBasket className="h-4 w-4" aria-hidden />
        Orders ({orders.length})
      </h2>
      {orders.length ? (
        <ul className="mt-3 flex flex-col divide-y divide-ink-100">
          {orders.map((o) => (
            <li key={o.id} className="py-3 text-sm">
              <Link to={`/orders/${o.id}`} className="flex flex-col gap-1 hover:underline">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-ink-900">{o.buyerName}</span>
                  <Badge tone={ORDER_STATUS_TONE[o.status]}>{ORDER_STATUS_LABEL[o.status]}</Badge>
                  {turnOf(o) === 'seller' && <Badge tone="warn">Your turn</Badge>}
                </span>
                <span className="text-ink-700">{describeTerms(o, o.counter ?? o)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-ink-600">No orders yet. You’ll answer them here.</p>
      )}
    </Card>
  )
}

/** What a buyer sees: their order on this listing, or the form to place one (or just ask a question). */
function BuyPanel({ listing }: { listing: MarketplaceListing }) {
  const { session } = useSession()
  const { orders } = usePlatformData()
  const [asking, setAsking] = useState(false)
  const buyer = buyerOf(session)
  const open = orders.find((o) => o.listingId === listing.id && o.buyerId === buyer?.id && isOpen(o))

  if (open) {
    return (
      <Card>
        <p className="flex items-center gap-2 text-sm text-ink-700">
          <ShoppingBasket className="h-4 w-4 shrink-0" aria-hidden />
          You have an order for this ({ORDER_STATUS_LABEL[open.status].toLowerCase()}).
        </p>
        <Link to={`/orders/${open.id}`} className={`${buttonClasses('primary', 'sm')} mt-3`}>
          See your order
        </Link>
      </Card>
    )
  }
  if (listing.status === 'Reserved') {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-ink-600">The seller has set this aside for someone. You can still ask about it.</p>
        <InterestForm listing={listing} />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <OrderForm listing={listing} />
      {asking ? (
        <InterestForm listing={listing} />
      ) : (
        <button type="button" className="self-start text-sm text-primary-700 underline" onClick={() => setAsking(true)}>
          Just a question? Send the seller a message instead
        </button>
      )}
    </div>
  )
}

function OrderForm({ listing }: { listing: MarketplaceListing }) {
  const { session } = useSession()
  const { addOrder } = usePlatformData()
  const navigate = useNavigate()
  const [quantity, setQuantity] = useState('')
  const [days, setDays] = useState('1')
  const [price, setPrice] = useState(String(listing.pricePerUnit))
  const [handover, setHandover] = useState<OrderHandover>('collect')
  const [handoverOn, setHandoverOn] = useState('')
  const [note, setNote] = useState('')
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const unit = listing.forHire ? 'piece' : listing.unit
  const unitWord = listing.forHire ? 'pieces' : UNITS.find((u) => u.value === listing.unit)!.label.toLowerCase()
  const per = UNITS.find((u) => u.value === listing.unit)!.one
  const amount = Number(quantity)
  const tooMuch = amount > listing.quantity
  const pricePerUnit = listing.negotiable ? Number(price) : listing.pricePerUnit
  const total = orderTotal({
    quantity: amount || 0,
    pricePerUnit: pricePerUnit || 0,
    days: listing.forHire ? Number(days) : undefined,
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    const buyer = buyerOf(session)
    if (!buyer || !(amount > 0) || tooMuch || !(pricePerUnit > 0)) return
    const order = placeOrder({
      id: `MO-${Date.now().toString().slice(-6)}`,
      listing,
      buyer,
      quantity: amount,
      pricePerUnit,
      days: listing.forHire ? Math.max(1, Math.round(Number(days))) : undefined,
      handover,
      handoverOn: handoverOn || undefined,
      note,
      now: new Date().toISOString(),
    })
    addOrder(order)
    navigate(`/orders/${order.id}`)
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <h2 className="font-display text-sm font-semibold text-ink-900">Order</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={`How much? (${unitWord}, up to ${describeQuantity(listing.quantity, unit)})`}>
            <input
              type="number"
              inputMode="decimal"
              required
              min="0.01"
              step="any"
              aria-invalid={tooMuch}
              className={inputClass}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </Field>
          {listing.forHire && (
            <Field label="For how many days?">
              <input
                type="number"
                inputMode="numeric"
                required
                min="1"
                step="1"
                className={inputClass}
                value={days}
                onChange={(e) => setDays(e.target.value)}
              />
            </Field>
          )}
          {listing.negotiable && (
            <Field label={`Your offer per ${per} (${listing.currency})`}>
              <input
                type="number"
                inputMode="numeric"
                required
                min="1"
                step="any"
                className={inputClass}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </Field>
          )}
        </div>
        {tooMuch && (
          <p className="text-sm text-status-risk-text" role="alert">
            Only {describeQuantity(listing.quantity, unit)} available.
          </p>
        )}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-xs font-medium text-ink-600">Handover</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {HANDOVERS.map((h) => (
              <label
                key={h.value}
                className={`flex cursor-pointer gap-2 rounded-xl border p-3 text-sm ${
                  handover === h.value ? 'border-primary-300 bg-primary-50' : 'border-ink-200'
                }`}
              >
                <input
                  type="radio"
                  name="handover"
                  className="mt-0.5 accent-primary-600"
                  checked={handover === h.value}
                  onChange={() => setHandover(h.value)}
                />
                <span>
                  <span className="font-medium text-ink-900">{h.label}</span>
                  <span className="block text-xs text-ink-600">{h.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="When? (optional)">
          <input
            type="date"
            className={inputClass}
            min={today}
            value={handoverOn}
            onChange={(e) => setHandoverOn(e.target.value)}
          />
        </Field>
        <Field label="Note to the seller (optional)">
          <textarea
            className={inputClass}
            rows={2}
            maxLength={500}
            placeholder="Where to deliver, a question about quality…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-ink-50 p-3 text-sm">
          <span className="text-ink-600">{listing.negotiable ? 'Total you’re offering' : 'Total'}</span>
          <span className="text-lg font-semibold text-ink-900">{formatMoneyFull(total, listing.currency)}</span>
        </div>
        <p className="text-xs text-ink-500">
          The seller accepts, counters or declines. You pay them directly, in cash or by mobile money; AgriFlow doesn’t
          take payments yet.
        </p>
        <Button type="submit" disabled={tooMuch}>
          Place order
        </Button>
      </form>
    </Card>
  )
}
