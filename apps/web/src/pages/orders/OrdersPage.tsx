import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, ShoppingBasket } from 'lucide-react'
import { Badge, buttonClasses, EmptyState, PageHeader } from '@/components/ui'
import { useSession } from '@/context/SessionContext'
import { usePlatformData } from '@/context/PlatformDataContext'
import { formatDate } from '@/lib/date'
import { sellerOf } from '@/lib/marketplaceDemo'
import {
  buyerOf,
  canSeeAllOrders,
  describeTerms,
  describeTotal,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_TONE,
  turnOf,
} from '@/lib/orders'
import type { MarketOrder, OrderSide } from '@/types'

type Tab = 'buying' | 'selling' | 'all'

export function OrdersPage() {
  const { session } = useSession()
  const { orders } = usePlatformData()
  const seller = sellerOf(session)
  const sells = seller !== null && seller.kind !== 'staff'
  const staff = canSeeAllOrders(session?.role)
  const buyer = buyerOf(session)
  const [tab, setTab] = useState<Tab>(staff ? 'all' : sells ? 'selling' : 'buying')

  const lists: Record<Tab, MarketOrder[]> = {
    buying: orders.filter((o) => o.buyerId === buyer?.id),
    selling: sells ? orders.filter((o) => o.sellerId === seller.id) : [],
    all: staff ? orders : [],
  }
  const tabs: { key: Tab; label: string }[] = staff
    ? [{ key: 'all', label: 'All orders' }]
    : [{ key: 'buying', label: 'Buying' }, ...(sells ? [{ key: 'selling' as const, label: 'Selling' }] : [])]
  const side: OrderSide | null = tab === 'all' ? null : tab === 'buying' ? 'buyer' : 'seller'
  const yourTurn = (o: MarketOrder) => side !== null && turnOf(o) === side
  // Orders waiting on you first, then the most recently changed.
  const shown = [...lists[tab]].sort(
    (a, b) => Number(yourTurn(b)) - Number(yourTurn(a)) || b.updatedAt.localeCompare(a.updatedAt),
  )

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Orders"
        subtitle={
          staff
            ? 'Every order on the marketplace, as buyers and sellers see them.'
            : 'What you’ve ordered on the marketplace, and orders on your listings. Payment is between you and the other side, in cash or mobile money.'
        }
      />

      {tabs.length > 1 && (
        <div className="flex gap-2" role="group" aria-label="Orders">
          {tabs.map((t) => {
            const waiting = lists[t.key].filter((o) => turnOf(o) === (t.key === 'buying' ? 'buyer' : 'seller')).length
            return (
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
                <span className="text-xs text-ink-500">{lists[t.key].length}</span>
                {waiting > 0 && (
                  <span className="rounded-full bg-status-warn-bg px-2 py-0.5 text-xs text-status-warn-text">
                    {waiting} to answer
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}

      {shown.length ? (
        <ul className="flex flex-col gap-3">
          {shown.map((o) => (
            <li key={o.id}>
              <OrderRow order={o} tab={tab} yourTurn={yourTurn(o)} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={ShoppingBasket}
          title={tab === 'selling' ? 'No orders on your listings yet' : 'No orders yet'}
          description={
            tab === 'selling'
              ? 'When someone orders from one of your listings, it shows up here for you to accept, counter or decline.'
              : 'Order produce, farm inputs or equipment from a listing on the marketplace.'
          }
          action={
            <Link to="/marketplace" className={buttonClasses('outline', 'sm')}>
              Go to the marketplace
            </Link>
          }
        />
      )}
    </div>
  )
}

function OrderRow({ order, tab, yourTurn }: { order: MarketOrder; tab: Tab; yourTurn: boolean }) {
  const other =
    tab === 'buying'
      ? `From ${order.sellerName}`
      : tab === 'selling'
        ? `For ${order.buyerName}`
        : `${order.buyerName} from ${order.sellerName}`
  return (
    <Link
      to={`/orders/${order.id}`}
      className="flex items-center gap-4 rounded-2xl border border-ink-200 bg-surface p-4 transition-colors hover:border-primary-300"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={ORDER_STATUS_TONE[order.status]}>{ORDER_STATUS_LABEL[order.status]}</Badge>
          {yourTurn && <Badge tone="warn">Your turn</Badge>}
          <span className="text-xs text-ink-500">
            {order.id} · {formatDate(order.updatedAt.slice(0, 10))}
          </span>
        </div>
        <p className="truncate font-medium text-ink-900">{order.listingTitle}</p>
        <p className="text-sm text-ink-600">{other}</p>
        <p className="text-sm text-ink-700">
          {describeTerms(order, order.counter ?? order)} ·{' '}
          <span className="font-medium">{describeTotal({ ...order, ...(order.counter ?? {}) })}</span>
        </p>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-ink-400" aria-hidden />
    </Link>
  )
}
