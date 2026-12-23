import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, FileSignature } from 'lucide-react'
import { Badge, Button, buttonClasses, Card, EmptyState, Field, inputClass, ProgressBar } from '@/components/ui'
import { useSession } from '@/context/SessionContext'
import { usePlatformData } from '@/context/PlatformDataContext'
import { formatDate } from '@/lib/date'
import { formatMoneyFull } from '@/lib/format'
import {
  acceptOffer,
  canOffer,
  canSeeAllContracts,
  ContractError,
  contractBuyerOf,
  contractSupplierOf,
  contractValue,
  declineOffer,
  describeAmount,
  describeCrop,
  describePrice,
  gradeLabel,
  isMyPost,
  isOpen,
  left,
  makeOffer,
  POST_SIDE_LABEL,
  STATUS_LABEL,
  STATUS_TONE,
  taken,
  UNITS,
} from '@/lib/contracts'
import type { ContractPost, SupplyContract } from '@/types'

const now = () => new Date().toISOString()

export function PostDetailPage() {
  const { id } = useParams()
  const { contractPosts } = usePlatformData()
  const { session } = useSession()
  const post = contractPosts.find((p) => p.id === id)
  const visible = post && (post.status === 'open' || isMyPost(post, session) || canSeeAllContracts(session))

  return (
    <div className="flex flex-col gap-6">
      <Link to="/contracts" className={`${buttonClasses('ghost', 'md')} self-start`}>
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Contracts
      </Link>
      {post && visible ? (
        <Post post={post} />
      ) : (
        <EmptyState
          icon={FileSignature}
          title="This post isn’t here"
          description="It may have been closed. Have a look at the other posts."
        />
      )}
    </div>
  )
}

function Post({ post }: { post: ContractPost }) {
  const { session } = useSession()
  const { supplyContracts } = usePlatformData()
  const mine = isMyPost(post, session)
  const done = taken(post, supplyContracts)
  const offers = supplyContracts.filter((c) => c.postId === post.id)
  const me = [contractBuyerOf(session)?.id, contractSupplierOf(session)?.id].filter(Boolean)
  const myContract = mine
    ? undefined
    : offers.find((c) => isOpen(c) && (me.includes(c.buyerId) || me.includes(c.supplierId)))

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={post.side === 'buy' ? 'info' : 'good'}>{POST_SIDE_LABEL[post.side]}</Badge>
            {post.status === 'closed' && <Badge tone="neutral">Closed</Badge>}
            {mine && <Badge tone="neutral">Yours</Badge>}
          </div>
          <h1 className="font-display text-xl font-semibold text-ink-900 sm:text-2xl">
            {describeAmount(post.quantity, post.unit)} of {describeCrop(post).toLowerCase()}
          </h1>
          <p className="text-sm text-ink-600">
            {post.ownerName} · {post.region}
          </p>
        </div>

        <Card>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-ink-500">Grade</dt>
            <dd className="text-ink-800">{gradeLabel(post.grade)}</dd>
            <dt className="text-ink-500">Price in mind</dt>
            <dd className="text-ink-800">{describePrice(post)}</dd>
            <dt className="text-ink-500">{post.side === 'buy' ? 'Delivered by' : 'Ready by'}</dt>
            <dd className="text-ink-800">{formatDate(post.deliverBy)}</dd>
            <dt className="text-ink-500">{post.side === 'buy' ? 'Deliver to' : 'The produce is at'}</dt>
            <dd className="text-ink-800">{post.place}</dd>
            <dt className="text-ink-500">Agreed so far</dt>
            <dd className="text-ink-800">
              {describeAmount(done, post.unit)} of {describeAmount(post.quantity, post.unit)}
              <ProgressBar value={(done / post.quantity) * 100} className="mt-1 max-w-48" />
            </dd>
          </dl>
          {post.note && <p className="mt-3 text-sm whitespace-pre-line text-ink-700">{post.note}</p>}
        </Card>

        {myContract ? (
          <Card>
            <p className="text-sm text-ink-700">You already have an offer or contract on this post.</p>
            <Link to={`/contracts/${myContract.id}`} className={`${buttonClasses('outline', 'sm')} mt-3`}>
              Open {myContract.id}
            </Link>
          </Card>
        ) : canOffer(post, session) ? (
          <OfferForm post={post} contracts={supplyContracts} />
        ) : null}
      </div>

      {(mine || canSeeAllContracts(session)) && <Offers post={post} offers={offers} mine={mine} />}
    </div>
  )
}

function OfferForm({ post, contracts }: { post: ContractPost; contracts: SupplyContract[] }) {
  const { session } = useSession()
  const { addSupplyContract } = usePlatformData()
  const navigate = useNavigate()
  const remaining = left(post, contracts)
  const [quantity, setQuantity] = useState(String(remaining))
  const [price, setPrice] = useState(String(post.pricePerUnit))
  const [deliverBy, setDeliverBy] = useState(post.deliverBy)
  const [deliveryPlace, setDeliveryPlace] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const per = UNITS.find((u) => u.value === post.unit)!.one
  const unitLabel = UNITS.find((u) => u.value === post.unit)!.label.toLowerCase()

  if (remaining <= 0) {
    return (
      <Card>
        <p className="text-sm text-ink-700">All of this is already taken.</p>
      </Card>
    )
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    try {
      const contract = makeOffer(session, post, contracts, {
        id: `AG-${Date.now().toString().slice(-4)}`,
        quantity: Number(quantity),
        pricePerUnit: Number(price),
        deliverBy,
        deliveryPlace,
        note,
        now: now(),
      })
      addSupplyContract(contract)
      navigate(`/contracts/${contract.id}`)
    } catch (err) {
      if (err instanceof ContractError) setError(err.message)
      else throw err
    }
  }

  return (
    <Card>
      <h2 className="font-display text-sm font-semibold text-ink-900">
        {post.side === 'buy' ? 'Offer to supply this' : 'Offer to buy this'}
      </h2>
      <p className="mt-1 text-sm text-ink-600">
        For part or all of it. If {post.ownerName} accepts, you both sign and it becomes a contract.
      </p>
      <form onSubmit={submit} className="mt-4 flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={`How much (${unitLabel}, up to ${describeAmount(remaining, post.unit)})`}>
            <input
              type="number"
              inputMode="decimal"
              required
              min="0.01"
              step="any"
              className={inputClass}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </Field>
          <Field label={`Your price per ${per} (${post.currency})`}>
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
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Delivered by">
            <input
              type="date"
              required
              className={inputClass}
              value={deliverBy}
              onChange={(e) => setDeliverBy(e.target.value)}
            />
          </Field>
          {post.side === 'sell' && (
            <Field label="Where to deliver">
              <input
                required
                maxLength={150}
                className={inputClass}
                placeholder="Kigali, Nyabugogo"
                value={deliveryPlace}
                onChange={(e) => setDeliveryPlace(e.target.value)}
              />
            </Field>
          )}
        </div>
        <Field label={`Message for ${post.ownerName} (optional)`}>
          <textarea
            rows={2}
            maxLength={500}
            className={inputClass}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        {Number(quantity) > 0 && Number(price) > 0 && (
          <p className="text-sm text-ink-700">
            Worth{' '}
            <span className="font-semibold">
              {formatMoneyFull(
                contractValue({ quantity: Number(quantity), pricePerUnit: Number(price) }),
                post.currency,
              )}
            </span>
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-status-risk-text">
            {error}
          </p>
        )}
        <Button type="submit" className="self-start">
          Send offer
        </Button>
      </form>
    </Card>
  )
}

function Offers({ post, offers, mine }: { post: ContractPost; offers: SupplyContract[]; mine: boolean }) {
  const { supplyContracts, updateSupplyContract, closeContractPost } = usePlatformData()
  const [error, setError] = useState<string | null>(null)
  const [closing, setClosing] = useState(false)
  const sorted = [...offers].sort(
    (a, b) => Number(b.status === 'offered') - Number(a.status === 'offered') || b.updatedAt.localeCompare(a.updatedAt),
  )

  function run(fn: () => SupplyContract) {
    try {
      updateSupplyContract(fn())
      setError(null)
    } catch (err) {
      if (err instanceof ContractError) setError(err.message)
      else throw err
    }
  }

  return (
    <Card className="flex h-fit flex-col gap-4">
      <h2 className="font-display text-sm font-semibold text-ink-900">Offers</h2>
      {error && (
        <p role="alert" className="text-sm text-status-risk-text">
          {error}
        </p>
      )}
      {sorted.length === 0 ? (
        <p className="text-sm text-ink-600">No offers yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-ink-100">
          {sorted.map((c) => (
            <li key={c.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</Badge>
                <Link to={`/contracts/${c.id}`} className="text-sm font-medium text-primary-700 hover:underline">
                  {post.side === 'buy' ? c.supplierName : c.buyerName}
                </Link>
              </div>
              <p className="text-sm text-ink-700">
                {describeAmount(c.quantity, c.unit)} at {describePrice(c)}, by {formatDate(c.deliverBy)}
              </p>
              {c.events[0]?.text && <p className="text-sm text-ink-600">“{c.events[0].text}”</p>}
              {mine && c.status === 'offered' && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => run(() => acceptOffer(c, post, supplyContracts, now()))}
                    aria-label={`Accept and sign ${c.id}`}
                  >
                    Accept and sign
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => run(() => declineOffer(c, now()))}>
                    Decline
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {mine && post.status === 'open' && (
        <div className="border-t border-ink-100 pt-4">
          {closing ? (
            <div className="flex flex-col gap-2 rounded-xl bg-status-risk-bg p-3" role="alert">
              <p className="text-sm text-ink-800">
                Close this post? No more offers can be made, and offers still waiting are declined. Contracts already
                agreed carry on.
              </p>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => closeContractPost(post.id)}>
                  Close it
                </Button>
                <Button size="sm" variant="outline" onClick={() => setClosing(false)}>
                  Keep it open
                </Button>
              </div>
            </div>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setClosing(true)}>
              Close this post
            </Button>
          )}
        </div>
      )}
    </Card>
  )
}
