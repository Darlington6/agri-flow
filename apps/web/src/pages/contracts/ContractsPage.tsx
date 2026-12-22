import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, FileSignature, Plus } from 'lucide-react'
import { Badge, buttonClasses, EmptyState, inputClass, PageHeader, ProgressBar } from '@/components/ui'
import { useSession } from '@/context/SessionContext'
import { usePlatformData } from '@/context/PlatformDataContext'
import { formatDate } from '@/lib/date'
import { formatMoneyFull } from '@/lib/format'
import { MARKET_OPTIONS } from '@/lib/marketplaceDemo'
import {
  canSeeAllContracts,
  contractBuyerOf,
  contractSupplierOf,
  contractValue,
  describeAmount,
  describeCrop,
  describePrice,
  isMyPost,
  nextStep,
  POST_SIDE_LABEL,
  sideOf,
  STATUS_LABEL,
  STATUS_TONE,
  taken,
  turnOf,
  type Viewer,
} from '@/lib/contracts'
import type { ContractPost, PostSide, SupplyContract } from '@/types'

type Tab = 'mine' | PostSide

export function ContractsPage() {
  const { session } = useSession()
  const { contractPosts, supplyContracts } = usePlatformData()
  const buyer = contractBuyerOf(session)
  const supplier = contractSupplierOf(session)
  const staff = canSeeAllContracts(session)

  const mine = useMemo(
    () => (staff ? supplyContracts : supplyContracts.filter((c) => sideOf(c, session) !== null)),
    [staff, supplyContracts, session],
  )
  const myPosts = contractPosts.filter((p) => p.status === 'open' && isMyPost(p, session))
  const yourTurn = (c: SupplyContract) => {
    const side = sideOf(c, session)
    return (side === 'buyer' || side === 'supplier') && turnOf(c) === side
  }
  const waiting = mine.filter(yourTurn).length

  const [tab, setTab] = useState<Tab>(() => (mine.length || staff ? 'mine' : supplier ? 'buy' : 'sell'))
  const [crop, setCrop] = useState('')

  const board = (side: PostSide) =>
    contractPosts.filter((p) => p.side === side && p.status === 'open' && (!crop || p.cropId === crop))

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'mine', label: staff ? 'All contracts' : 'My contracts', count: mine.length },
    { key: 'buy', label: POST_SIDE_LABEL.buy, count: board('buy').length },
    { key: 'sell', label: POST_SIDE_LABEL.sell, count: board('sell').length },
  ]

  // Waiting on you first, then the most recently changed.
  const shownContracts = [...mine].sort(
    (a, b) => Number(yourTurn(b)) - Number(yourTurn(a)) || b.updatedAt.localeCompare(a.updatedAt),
  )

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Contracts"
        subtitle="Commitments for later: agree the terms now, both sign, and deliver over time. For produce that’s ready now, use the marketplace."
        actions={
          <div className="flex flex-wrap gap-2">
            {buyer && (
              <Link to="/contracts/posts/new?side=buy" className={buttonClasses('primary', 'sm')}>
                <Plus className="h-4 w-4" aria-hidden />
                Post what you want to buy
              </Link>
            )}
            {supplier && (
              <Link to="/contracts/posts/new?side=sell" className={buttonClasses('primary', 'sm')}>
                <Plus className="h-4 w-4" aria-hidden />
                Post a harvest to sell
              </Link>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap gap-2" role="group" aria-label="Contracts">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors ${
              tab === t.key
                ? 'border-primary-300 bg-primary-50 text-primary-800'
                : 'border-ink-200 text-ink-600 hover:bg-ink-50'
            }`}
          >
            {t.label}
            <span className="text-xs text-ink-500">{t.count}</span>
            {t.key === 'mine' && waiting > 0 && (
              <span className="rounded-full bg-status-warn-bg px-2 py-0.5 text-xs text-status-warn-text">
                {waiting} to answer
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === 'mine' ? (
        <div className="flex flex-col gap-6">
          {myPosts.length > 0 && (
            <section className="flex flex-col gap-3" aria-labelledby="your-posts">
              <h2 id="your-posts" className="font-display text-sm font-semibold text-ink-700">
                Your posts
              </h2>
              <ul className="flex flex-col gap-3">
                {myPosts.map((p) => (
                  <li key={p.id}>
                    <PostRow post={p} contracts={supplyContracts} mine />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {shownContracts.length ? (
            <section className="flex flex-col gap-3" aria-labelledby="your-contracts">
              <h2 id="your-contracts" className="font-display text-sm font-semibold text-ink-700">
                {staff ? 'Every contract and offer' : 'Your contracts and offers'}
              </h2>
              <ul className="flex flex-col gap-3">
                {shownContracts.map((c) => (
                  <li key={c.id}>
                    <ContractRow contract={c} viewer={staff ? null : sideOf(c, session)} yourTurn={yourTurn(c)} />
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <EmptyState
              icon={FileSignature}
              title="No contracts yet"
              description={
                supplier
                  ? 'Offer to supply what a buyer is looking for, or post a coming harvest for buyers to commit to.'
                  : buyer
                    ? 'Post what you want to buy, or commit to a harvest a farmer or cooperative is selling.'
                    : 'Contracts are between buyers and farmers or cooperatives.'
              }
              action={
                <button
                  type="button"
                  className={buttonClasses('outline', 'sm')}
                  onClick={() => setTab(supplier ? 'buy' : 'sell')}
                >
                  {supplier ? 'See what buyers are looking for' : 'See harvests for sale'}
                </button>
              }
            />
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <p className="max-w-prose text-sm text-ink-600">
              {tab === 'buy'
                ? 'What buyers want to buy under contract. Farmers and cooperatives offer to supply part or all of it.'
                : 'Coming harvests farmers and cooperatives want to sell under contract. Buyers offer to take part or all of it.'}
            </p>
            <label className="flex items-center gap-2 text-sm text-ink-600">
              Crop
              <select className={`${inputClass} w-auto`} value={crop} onChange={(e) => setCrop(e.target.value)}>
                <option value="">All crops</option>
                {MARKET_OPTIONS.crops.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {board(tab).length ? (
            <ul className="flex flex-col gap-3">
              {board(tab).map((p) => (
                <li key={p.id}>
                  <PostRow post={p} contracts={supplyContracts} mine={isMyPost(p, session)} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={FileSignature}
              title={tab === 'buy' ? 'Nobody is looking to buy this right now' : 'No harvests for sale right now'}
              description="New posts show up here as soon as they’re made."
            />
          )}
        </div>
      )}
    </div>
  )
}

function PostRow({ post, contracts, mine }: { post: ContractPost; contracts: SupplyContract[]; mine: boolean }) {
  const done = taken(post, contracts)
  const waiting = contracts.filter((c) => c.postId === post.id && c.status === 'offered').length
  return (
    <Link
      to={`/contracts/posts/${post.id}`}
      className="flex items-center gap-4 rounded-2xl border border-ink-200 bg-surface p-4 transition-colors hover:border-primary-300"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={post.side === 'buy' ? 'info' : 'good'}>{POST_SIDE_LABEL[post.side]}</Badge>
          {mine && <Badge tone="neutral">Yours</Badge>}
          {mine && waiting > 0 && (
            <Badge tone="warn">
              {waiting} offer{waiting === 1 ? '' : 's'} to answer
            </Badge>
          )}
          <span className="text-xs text-ink-500">
            {post.side === 'buy' ? 'Deliver by' : 'Ready by'} {formatDate(post.deliverBy)}
          </span>
        </div>
        <p className="font-medium text-ink-900">
          {describeAmount(post.quantity, post.unit)} of {describeCrop(post).toLowerCase()}
        </p>
        <p className="text-sm text-ink-600">
          {post.ownerName} · {post.place}
        </p>
        <p className="text-sm text-ink-700">{describePrice(post)}</p>
        {done > 0 && (
          <div className="flex items-center gap-2 text-xs text-ink-500">
            <ProgressBar value={(done / post.quantity) * 100} className="max-w-40" />
            {describeAmount(done, post.unit)} agreed
          </div>
        )}
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-ink-400" aria-hidden />
    </Link>
  )
}

function ContractRow({
  contract: c,
  viewer,
  yourTurn,
}: {
  contract: SupplyContract
  viewer: Viewer | null
  yourTurn: boolean
}) {
  const other =
    viewer === 'buyer'
      ? `With ${c.supplierName}`
      : viewer === 'supplier'
        ? `With ${c.buyerName}`
        : `${c.supplierName} to ${c.buyerName}`
  const { session } = useSession()
  const share = viewer === 'member' ? c.shares.find((s) => s.farmerId === session?.farmerId) : undefined
  return (
    <Link
      to={`/contracts/${c.id}`}
      className="flex items-center gap-4 rounded-2xl border border-ink-200 bg-surface p-4 transition-colors hover:border-primary-300"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</Badge>
          {yourTurn && <Badge tone="warn">Your turn: {nextStep(c)?.toLowerCase()}</Badge>}
          {viewer === 'member' && <Badge tone="neutral">Your cooperative’s</Badge>}
          <span className="text-xs text-ink-500">
            {c.id} · {formatDate(c.updatedAt.slice(0, 10))}
          </span>
        </div>
        <p className="font-medium text-ink-900">
          {describeAmount(c.quantity, c.unit)} of {describeCrop(c).toLowerCase()}
        </p>
        <p className="text-sm text-ink-600">{other}</p>
        <p className="text-sm text-ink-700">
          {describePrice(c)} · <span className="font-medium">{formatMoneyFull(contractValue(c), c.currency)}</span>
          {share ? ` · your share ${describeAmount(share.quantity, c.unit)}` : ''}
        </p>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-ink-400" aria-hidden />
    </Link>
  )
}
